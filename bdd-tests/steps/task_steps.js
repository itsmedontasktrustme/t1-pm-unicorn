const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");
const {
  parseAliases,
  escapeRegex,
  formatLocalYmd,
  resolveHouseholdId,
  resolveResidentId
} = require("../support/helpers");

const DAY_MS = 24 * 60 * 60 * 1000;

function toDbStatus(rawStatus) {
  const normalized = String(rawStatus || "todo").trim().toLowerCase();
  return normalized === "done" ? "done" : "todo";
}

function parseDueDateInput(raw) {
  const value = String(raw || "").trim();
  if (!value) {
    return null;
  }
  const relMatch = /^([+-]?\d+)d?$/i.exec(value);
  if (relMatch) {
    const date = new Date(Date.now() + Number(relMatch[1]) * DAY_MS);
    return formatLocalYmd(date);
  }
  const ymdMatch = /^\d{4}-\d{2}-\d{2}$/.exec(value);
  if (ymdMatch) {
    return value;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid due date "${raw}". Use relative days (e.g. +1d) or YYYY-MM-DD.`);
  }
  return formatLocalYmd(date);
}

function buildDueDate(dueRaw, dueTimeRaw, referenceNow = new Date()) {
  if (!dueRaw) {
    return null;
  }
  const relTimeMatch = dueTimeRaw ? /^([+-]?\d+)([smh])$/i.exec(dueTimeRaw.trim()) : null;
  if (relTimeMatch) {
    const dayMatch = /^([+-]?\d+)d?$/i.exec(String(dueRaw).trim());
    const dayOffsetMs = dayMatch ? Number(dayMatch[1]) * DAY_MS : 0;
    const amount = Number(relTimeMatch[1]);
    const unit = relTimeMatch[2].toLowerCase();
    const unitMs = unit === "h" ? 3600 * 1000 : unit === "m" ? 60 * 1000 : 1000;
    const due = new Date(referenceNow.getTime() + dayOffsetMs + amount * unitMs);
    due.setMilliseconds(0);
    return due;
  }

  const ymd = parseDueDateInput(dueRaw);
  const [year, month, day] = ymd.split("-").map(Number);
  const [hours, minutes] = (dueTimeRaw || "20:00").split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

function expectedCardDueText(due) {
  if (!due) {
    return "No due date";
  }
  const today = new Date();
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((startOfDay(due) - startOfDay(today)) / DAY_MS);

  if (due < today) {
    if (days === 0) return `Overdue · was due ${due.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
    if (days === -1) return "Overdue · was due yesterday";
    return `Overdue · was due ${due.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
  }
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${due.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`;
}

function expectedDetailDueText(due) {
  if (!due) {
    return "No due date";
  }
  const today = new Date();
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((startOfDay(due) - startOfDay(today)) / DAY_MS);
  const timeText = due.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const dayMonth = due.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const weekdayDayMonth = due.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const at = `${weekdayDayMonth}, ${timeText}`;

  if (due < today) return `Overdue · ${dayMonth}, ${timeText}`;
  if (days === 0) return `Today, ${at}`;
  if (days === 1) return `Tomorrow, ${at}`;
  return at;
}

function exactTextRegex(text) {
  return new RegExp(`^${escapeRegex(text)}$`);
}

function taskCardLocator(page, taskName) {
  return page.locator("article.hk-task", {
    has: page.locator(".hk-task__title", { hasText: exactTextRegex(taskName) })
  });
}

function personLabelLocator(scope, displayName) {
  const root = typeof scope.page === "function" ? scope.page() : scope;
  const namePattern = new RegExp(
    `^\\s*${escapeRegex(displayName)}(?:\\s*(?:you|assigned now))*\\s*$`
  );
  return scope.locator("label.hk-person", {
    has: root.locator("span:not(.hk-avatar):not(.hk-nobody)", { hasText: namePattern })
  });
}

async function resolveDefaultManagerId(world, householdId, explicitManagerAlias) {
  if (explicitManagerAlias) {
    return resolveResidentId(world, explicitManagerAlias);
  }
  const [ownerRows] = await world.db.execute(
    `SELECT hm.resident_id
       FROM housemate hm
       JOIN housemate_role hr ON hr.housemate_id = hm.id
      WHERE hm.household_id = ? AND hr.role = 'owner'
      LIMIT 1`,
    [householdId]
  );
  return ownerRows[0]?.resident_id ?? null;
}

async function resolveTaskId(world, taskAlias) {
  const task = world.getTask(taskAlias);
  let taskId = world.taskIds.get(taskAlias);
  if (!taskId) {
    const householdId = await resolveHouseholdId(world, task.householdAlias);
    const [rows] = await world.db.execute(
      "SELECT id FROM task WHERE household_id = ? AND name = ? ORDER BY id DESC LIMIT 1",
      [householdId, task.name]
    );
    expect(rows, `Task "${taskAlias}" must exist`).toHaveLength(1);
    taskId = rows[0].id;
    world.taskIds.set(taskAlias, taskId);
  }
  return taskId;
}

Given("the following tasks:", function (dataTable) {
  const tableNow = new Date();
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const rawCookies = (row.cookies || "").trim();
    const rawCredited = (row["credited cookies"] || row.credited_cookies || "").trim();
    const uiStatus = (row.status || "").trim() || null;
    const dueRaw = (row["due date"] || row.due_date || row.due || "").trim() || null;
    const dueTimeRaw = (row["due time"] || row.due_time || "").trim() || null;
    const completedRaw = (row["completed date"] || row.completed_date || "").trim() || null;

    this.tasks.set(alias, {
      alias,
      householdAlias: (row.household || "").trim() || null,
      name: this.resolvePlaceholders((row.name || "").trim()),
      description: this.resolvePlaceholders((row.description || "").trim()),
      managerAlias: (row.manager || "").trim() || null,
      assigneeAlias: (row.assignee || "").trim() || null,
      cookies: rawCookies ? Number(rawCookies) : 1,
      creditedCookies: rawCredited !== "" ? Number(rawCredited) : null,
      dueRaw,
      dueTimeRaw,
      resolvedDue: buildDueDate(dueRaw, dueTimeRaw, tableNow),
      completedRaw,
      resolvedCompletedAt: completedRaw ? buildDueDate(completedRaw, "12:00", tableNow) : null,
      status: toDbStatus(uiStatus),
      uiStatus
    });
  }
});

Given("(a )task(s) {string} exist(s)", async function (aliasesCsv) {
  for (const taskAlias of parseAliases(aliasesCsv)) {
    const task = this.getTask(taskAlias);
    const householdId = await resolveHouseholdId(this, task.householdAlias);
    const managerId = await resolveDefaultManagerId(this, householdId, task.managerAlias);
    const assigneeId = await resolveResidentId(this, task.assigneeAlias);
    const dueDate = task.resolvedDue || buildDueDate(task.dueRaw, task.dueTimeRaw);
    const isDone = task.status === "done";

    const [result] = await this.db.execute(
      `INSERT INTO task (household_id, name, description, due_dt, cookies, status, manager_id, assignee_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        householdId,
        task.name,
        task.description || null,
        dueDate,
        task.cookies,
        task.status,
        managerId,
        assigneeId
      ]
    );

    const taskId = result.insertId;
    if (isDone) {
      const creditedCookies = task.creditedCookies ?? task.cookies;
      const completedAt = task.resolvedCompletedAt || (task.completedRaw ? buildDueDate(task.completedRaw, "12:00") : new Date());
      const [completionResult] = await this.db.execute(
        `INSERT INTO task_completion (task_id, household_id, resident_id, cookies, due_dt, credited_cookies, completed_dt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          taskId,
          householdId,
          assigneeId || managerId,
          task.cookies,
          dueDate,
          creditedCookies,
          completedAt
        ]
      );
      await this.db.execute("UPDATE task SET completion_id = ? WHERE id = ?", [
        completionResult.insertId,
        taskId
      ]);
    }

    this.taskIds.set(taskAlias, taskId);
  }
});

When("{string} creates task {string}", async function (residentAlias, taskAlias) {
  this.getAccount(residentAlias);
  const task = this.getTask(taskAlias);

  const titleInput = this.page.locator("#task-title");
  await expect(titleInput).toBeVisible();
  await titleInput.fill(task.name);

  if (task.description) {
    await this.page.locator("#task-description").fill(task.description);
  }

  const dueDate = parseDueDateInput(task.dueRaw);
  if (dueDate) {
    await this.page.getByLabel("Due date").fill(dueDate);
    if (task.dueTimeRaw) {
      await this.page.getByLabel("Due time").fill(task.dueTimeRaw);
    }
  }

  if (task.cookies !== 1) {
    await this.page.locator("#task-cookies").fill(String(task.cookies));
  }

  if (task.assigneeAlias) {
    const assignee = this.getAccount(task.assigneeAlias);
    const assigneeDisplay = assignee.nickname || assignee.name || assignee.alternativeName;
    await personLabelLocator(this.page, assigneeDisplay).first().click();
  }

  const createResponsePromise = this.page.waitForResponse(
    (res) => /\/api\/households\/\d+\/tasks$/.test(res.url()) && res.request().method() === "POST"
  );

  await this.page.getByRole("button", { name: "Create task" }).click();

  const createResponse = await createResponsePromise;
  if (createResponse.ok()) {
    const payload = await createResponse.json();
    if (payload?.task?.id) {
      this.taskIds.set(taskAlias, Number(payload.task.id));
    }
  }
});

Then("task(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  for (const taskAlias of parseAliases(aliasesCsv)) {
    const task = this.getTask(taskAlias);
    const expectedAssigneeId = await resolveResidentId(this, task.assigneeAlias);
    const expectedManagerId = task.managerAlias ? await resolveResidentId(this, task.managerAlias) : null;
    const householdId = task.householdAlias ? await resolveHouseholdId(this, task.householdAlias) : null;
    const taskId = this.taskIds.get(taskAlias);

    let row = null;
    await expect
      .poll(async () => {
        let rows;
        if (taskId) {
          [rows] = await this.db.execute(
            `SELECT t.id, t.name, t.description, t.due_dt, t.cookies, t.completion_id,
                    tc.credited_cookies AS credited_cookies,
                    t.status, t.manager_id, t.assignee_id
               FROM task t
               LEFT JOIN task_completion tc ON tc.id = t.completion_id
              WHERE t.id = ?`,
            [taskId]
          );
        } else if (householdId) {
          [rows] = await this.db.execute(
            `SELECT t.id, t.name, t.description, t.due_dt, t.cookies, t.completion_id,
                    tc.credited_cookies AS credited_cookies,
                    t.status, t.manager_id, t.assignee_id
               FROM task t
               LEFT JOIN task_completion tc ON tc.id = t.completion_id
              WHERE t.household_id = ? AND t.name = ?
              ORDER BY t.id DESC
              LIMIT 1`,
            [householdId, task.name]
          );
        } else {
          [rows] = await this.db.execute(
            `SELECT t.id, t.name, t.description, t.due_dt, t.cookies, t.completion_id,
                    tc.credited_cookies AS credited_cookies,
                    t.status, t.manager_id, t.assignee_id
               FROM task t
               LEFT JOIN task_completion tc ON tc.id = t.completion_id
              WHERE t.name = ?
              ORDER BY t.id DESC
              LIMIT 1`,
            [task.name]
          );
        }
        if (rows.length !== 1) return false;
        row = rows[0];
        if (row.name !== task.name || row.status !== task.status || row.assignee_id !== expectedAssigneeId) {
          return false;
        }
        if (row.cookies !== task.cookies || (row.description || "") !== task.description) {
          return false;
        }
        if (task.status === "done" && row.completion_id === null) {
          return false;
        }
        if (task.creditedCookies !== null) {
          const actualCredited = row.completion_id !== null ? row.credited_cookies : 0;
          if (actualCredited !== task.creditedCookies) {
            return false;
          }
        }
        return true;
      })
      .toBe(true);

    expect(row.name).toBe(task.name);
    expect(row.description || "").toBe(task.description);
    expect(row.cookies).toBe(task.cookies);
    if (task.status === "done") {
      expect(row.completion_id).not.toBeNull();
    }
    if (task.creditedCookies !== null) {
      const actualCredited = row.completion_id !== null ? row.credited_cookies : 0;
      expect(actualCredited).toBe(task.creditedCookies);
    }
    expect(row.status).toBe(task.status);
    expect(row.assignee_id).toBe(expectedAssigneeId);

    if (expectedManagerId !== null) {
      expect(row.manager_id).toBe(expectedManagerId);
    }

    const expectedDue = task.resolvedDue || buildDueDate(task.dueRaw, task.dueTimeRaw);
    if (expectedDue) {
      expect(row.due_dt).not.toBeNull();
      const actualDue = new Date(row.due_dt);
      expect(actualDue.getFullYear()).toBe(expectedDue.getFullYear());
      expect(actualDue.getMonth()).toBe(expectedDue.getMonth());
      expect(actualDue.getDate()).toBe(expectedDue.getDate());
      expect(actualDue.getHours()).toBe(expectedDue.getHours());
      expect(actualDue.getMinutes()).toBe(expectedDue.getMinutes());
    } else {
      expect(row.due_dt).toBeNull();
    }
  }
});

Then("task {string} is displayed in the task list for {string}", async function (taskAlias, householdAlias) {
  const task = this.getTask(taskAlias);
  const household = this.getHousehold(householdAlias);

  const switcher = this.page.getByLabel("Switch household");
  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    const selectedText = await switcher.locator("option:checked").textContent();
    expect(selectedText).toBe(household.name);
  } else {
    await expect(this.page.locator(".brand-subtitle")).toHaveText(household.name);
  }

  const card = taskCardLocator(this.page, task.name);
  await expect(card).toBeVisible();

  // Status
  const expectedStatus = task.uiStatus || (task.status === "done" ? "Done" : task.assigneeAlias ? "Assigned" : "Available");
  await expect(card.locator(".hk-status")).toHaveText(expectedStatus);

  // Assignee
  const isMine = Boolean(task.assigneeAlias && this.currentAccount && this.currentAccount.alias === task.assigneeAlias);
  if (task.assigneeAlias) {
    const assignee = this.getAccount(task.assigneeAlias);
    const assigneeDisplay = assignee.nickname || assignee.name || assignee.alternativeName;
    await expect(card.locator(".hk-task__who")).toContainText(isMine ? "You" : assigneeDisplay);
  } else {
    await expect(card.locator(".hk-task__meta")).toContainText("No assignee");
  }

  // Due date (for non-done tasks)
  if (expectedStatus !== "Done") {
    const expectedDue = task.resolvedDue || buildDueDate(task.dueRaw, task.dueTimeRaw);
    await expect(card.locator(".hk-task__meta")).toContainText(expectedCardDueText(expectedDue));
  }

  // Cookies
  const displayedCookies = expectedStatus === "Done" && task.creditedCookies !== null ? task.creditedCookies : task.cookies;
  await expect(card.locator(".hk-cookies")).toHaveAttribute("aria-label", `${displayedCookies} cookies`);

  // Quick action buttons
  const pickUpButton = card.getByRole("button", { name: "Pick up" });
  const markDoneButton = card.getByRole("button", { name: "Mark as done" });

  if (expectedStatus === "Available") {
    await expect(pickUpButton).toBeVisible();
    await expect(markDoneButton).toHaveCount(0);
  } else if (expectedStatus === "Assigned" && isMine) {
    await expect(markDoneButton).toBeVisible();
    await expect(pickUpButton).toHaveCount(0);
  } else {
    await expect(pickUpButton).toHaveCount(0);
    await expect(markDoneButton).toHaveCount(0);
  }
});

Then("task {string} is not displayed in the task list for {string}", async function (taskAlias, householdAlias) {
  const task = this.getTask(taskAlias);
  const household = this.getHousehold(householdAlias);

  const switcher = this.page.getByLabel("Switch household");
  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    const selectedText = await switcher.locator("option:checked").textContent();
    expect(selectedText).toBe(household.name);
  } else {
    await expect(this.page.locator(".brand-subtitle")).toHaveText(household.name);
  }

  await expect(this.page.locator(".hk-tasks__head")).toBeVisible();

  const card = taskCardLocator(this.page, task.name);
  await expect(card).toHaveCount(0);
});

When("{string} clicks {string} for task {string}", async function (residentAlias, label, taskAlias) {
  this.getAccount(residentAlias);
  const task = this.getTask(taskAlias);
  const card = taskCardLocator(this.page, task.name);
  await card
    .getByRole("button", { name: label })
    .or(card.getByRole("link", { name: label }))
    .click();
});

When("{string} opens task {string}", async function (residentAlias, taskAlias) {
  this.getAccount(residentAlias);
  const task = this.getTask(taskAlias);
  const titleLink = this.page.locator("article.hk-task .hk-task__title", {
    hasText: exactTextRegex(task.name)
  });
  await titleLink.click();
});

When("task {string} is concurrently assigned to {string}", async function (taskAlias, assigneeAlias) {
  const task = this.getTask(taskAlias);
  const assigneeId = await resolveResidentId(this, assigneeAlias);

  // Wait for the task to finish rendering on the page before mutating DB concurrently
  await expect(
    this.page.locator("article.hk-task .hk-task__title", { hasText: exactTextRegex(task.name) }).first()
  ).toBeVisible();

  const taskId = await resolveTaskId(this, taskAlias);
  await this.db.execute("UPDATE task SET assignee_id = ? WHERE id = ?", [assigneeId, taskId]);
});

When("{string} selects {string} as assignee", async function (actorAlias, assigneeAlias) {
  this.getAccount(actorAlias);
  const assignee = this.getAccount(assigneeAlias);
  const assigneeDisplay = assignee.nickname || assignee.name || assignee.alternativeName;
  const dialog = this.page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await personLabelLocator(dialog, assigneeDisplay).first().click();
});

When("{string} is concurrently removed from {string}", async function (residentAlias, householdAlias) {
  const residentId = await resolveResidentId(this, residentAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);

  const [rows] = await this.db.execute(
    "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
    [householdId, residentId]
  );
  for (const row of rows) {
    await this.db.execute("DELETE FROM housemate_role WHERE housemate_id = ?", [row.id]);
    await this.db.execute("DELETE FROM housemate WHERE id = ?", [row.id]);
  }
});

When("task {string} is concurrently marked as done", async function (taskAlias) {
  const taskId = await resolveTaskId(this, taskAlias);
  const [[row]] = await this.db.execute(
    "SELECT household_id, assignee_id, manager_id, cookies, due_dt FROM task WHERE id = ?",
    [taskId]
  );
  const [completion] = await this.db.execute(
    `INSERT INTO task_completion (task_id, household_id, resident_id, cookies, due_dt, credited_cookies, completed_dt)
     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
    [taskId, row.household_id, row.assignee_id || row.manager_id, row.cookies, row.due_dt, row.cookies]
  );
  await this.db.execute("UPDATE task SET status = 'done', completion_id = ? WHERE id = ?", [
    completion.insertId,
    taskId
  ]);
});

Then("task {string} is displayed in the task detail view for {string}", async function (taskAlias, householdAlias) {
  const task = this.getTask(taskAlias);
  const household = this.getHousehold(householdAlias);

  // Household switcher / header
  const switcher = this.page.getByLabel("Switch household");
  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    const selectedText = await switcher.locator("option:checked").textContent();
    expect(selectedText).toBe(household.name);
  } else {
    await expect(this.page.locator(".brand-subtitle")).toHaveText(household.name);
  }

  // Open task from the list if its detail view is not currently showing this task
  const detail = this.page.locator(".hk-tasks__detail");
  const isAlreadyShowingTask =
    (await detail.count()) > 0 &&
    (await detail.isVisible()) &&
    ((await detail.locator(".hk-tasks__detail-head h2").textContent()) || "").trim() === task.name;
  if (!isAlreadyShowingTask) {
    const titleLink = this.page.locator("article.hk-task .hk-task__title", {
      hasText: exactTextRegex(task.name)
    });
    await titleLink.click();
  }
  await expect(detail).toBeVisible();

  // Status
  const expectedStatus = task.uiStatus || (task.status === "done" ? "Done" : task.assigneeAlias ? "Assigned" : "Available");
  await expect(detail.locator(".hk-tasks__detail-head .hk-status")).toHaveText(expectedStatus);

  // Name
  await expect(detail.locator(".hk-tasks__detail-head h2")).toHaveText(task.name);

  // Description
  if (task.description) {
    await expect(detail.locator(".hk-tasks__desc")).toHaveText(task.description);
  } else {
    await expect(detail.locator(".hk-tasks__detail-head .hk-hint")).toHaveText("No description.");
  }

  const factRow = (label) =>
    detail.locator(".hk-fact", { has: this.page.locator("dt", { hasText: new RegExp(`^${label}$`) }) });

  // Assignee
  const isMine = Boolean(task.assigneeAlias && this.currentAccount && this.currentAccount.alias === task.assigneeAlias);
  const assigneeDd = factRow("Assignee").locator("dd");
  let assigneeDisplay = null;
  if (task.assigneeAlias) {
    const assignee = this.getAccount(task.assigneeAlias);
    assigneeDisplay = assignee.nickname || assignee.name || assignee.alternativeName;
    await expect(assigneeDd).toContainText(assigneeDisplay);
    if (isMine) {
      await expect(assigneeDd).toContainText("you");
    }
  } else {
    await expect(assigneeDd).toContainText("Nobody yet");
    await expect(assigneeDd).toContainText("Anyone can pick it up");
  }

  // Determine whether the currently signed-in user is a manager in this household
  let isManager = false;
  if (this.currentAccount) {
    const householdId = await resolveHouseholdId(this, householdAlias);
    const currentResidentId = await resolveResidentId(this, this.currentAccount.alias);
    const [roleRows] = await this.db.execute(
      `SELECT hr.role
         FROM housemate hm
         JOIN housemate_role hr ON hr.housemate_id = hm.id
        WHERE hm.household_id = ? AND hm.resident_id = ? AND hr.role = 'manager'`,
      [householdId, currentResidentId]
    );
    isManager = roleRows.length > 0;
  }

  // Due date & time (for non-done tasks)
  if (expectedStatus !== "Done") {
    const dueDd = factRow("Due").locator("dd");
    const expectedDue = task.resolvedDue || buildDueDate(task.dueRaw, task.dueTimeRaw);
    await expect(dueDd).toContainText(expectedDetailDueText(expectedDue));
  }

  // Cookies
  const displayedCookies = expectedStatus === "Done" && task.creditedCookies !== null ? task.creditedCookies : task.cookies;
  const expectedCookiesText = expectedStatus === "Done" ? `+${displayedCookies}` : String(displayedCookies);
  await expect(factRow("Cookies").locator(".hk-cookies")).toContainText(expectedCookiesText);

  // Action & management buttons
  const pickUpButton = detail.getByRole("button", { name: "Pick up task" });
  const markDoneButton = detail.getByRole("button", { name: "Mark as done" });
  const assignButton = detail.getByRole("button", { name: "Assign", exact: true });
  const reassignButton = detail.getByRole("button", { name: "Reassign", exact: true });
  const editLink = detail.getByRole("link", { name: "Edit task" });
  const deleteButton = detail.getByRole("button", { name: "Delete task" });
  const returnButton = detail.getByRole("button", { name: "Return task" });

  if (expectedStatus === "Available") {
    await expect(pickUpButton).toBeVisible();
    await expect(markDoneButton).toHaveCount(0);
    if (isManager) {
      await expect(assignButton).toBeVisible();
      await expect(editLink).toBeVisible();
      await expect(deleteButton).toBeVisible();
    } else {
      await expect(assignButton).toHaveCount(0);
      await expect(editLink).toHaveCount(0);
      await expect(deleteButton).toHaveCount(0);
    }
  } else if (expectedStatus === "Assigned") {
    await expect(pickUpButton).toHaveCount(0);
    if (isMine) {
      await expect(markDoneButton).toBeVisible();
    } else {
      await expect(markDoneButton).toHaveCount(0);
    }
    const removeAssigneeButton = assigneeDisplay
      ? detail.getByRole("button", { name: `Remove ${assigneeDisplay} from this task` })
      : null;
    if (isManager) {
      await expect(reassignButton).toBeVisible();
      if (removeAssigneeButton) {
        await expect(removeAssigneeButton).toBeVisible();
      }
      await expect(editLink).toBeVisible();
      await expect(deleteButton).toBeVisible();
    } else {
      await expect(reassignButton).toHaveCount(0);
      if (removeAssigneeButton) {
        await expect(removeAssigneeButton).toHaveCount(0);
      }
      await expect(editLink).toHaveCount(0);
      await expect(deleteButton).toHaveCount(0);
    }
  } else {
    await expect(pickUpButton).toHaveCount(0);
    await expect(markDoneButton).toHaveCount(0);
    await expect(assignButton).toHaveCount(0);
    await expect(reassignButton).toHaveCount(0);
    await expect(editLink).toHaveCount(0);
    await expect(deleteButton).toHaveCount(0);
    if (isManager) {
      await expect(returnButton).toBeVisible();
    } else {
      await expect(returnButton).toHaveCount(0);
    }
  }
});

When("{string} sets task attribute {string} value to {string}", async function (residentAlias, attribute, rawValue) {
  this.getAccount(residentAlias);
  const value = this.resolvePlaceholders(rawValue);

  switch (attribute.trim().toLowerCase()) {
    case "name": {
      const input = this.page.locator("#task-title");
      await expect(input).toBeVisible();
      if (value.length > 100) {
        await input.evaluate((el) => el.removeAttribute("maxlength"));
      }
      await input.fill(value);
      break;
    }
    case "description": {
      const input = this.page.locator("#task-description");
      await expect(input).toBeVisible();
      await input.fill(value);
      break;
    }
    case "due date":
      await this.page.getByLabel("Due date").fill(value ? parseDueDateInput(value) : "");
      break;
    case "due time":
      await this.page.getByLabel("Due time").fill(value);
      break;
    case "cookies":
      await this.page.locator("#task-cookies").fill(value);
      break;
    default:
      throw new Error(`Unknown task attribute "${attribute}". Supported: name, description, due date, due time, cookies.`);
  }
});

When("task {string} is concurrently deleted", async function (taskAlias) {
  const taskId = await resolveTaskId(this, taskAlias);
  await this.db.execute("DELETE FROM task WHERE id = ?", [taskId]);
});

When("task {string} is concurrently unassigned", async function (taskAlias) {
  const taskId = await resolveTaskId(this, taskAlias);
  await this.db.execute("UPDATE task SET assignee_id = NULL WHERE id = ?", [taskId]);
});

When("{string} selects {string} as task form assignee", async function (actorAlias, assigneeAlias) {
  this.getAccount(actorAlias);
  const assignee = this.getAccount(assigneeAlias);
  const assigneeDisplay = assignee.nickname || assignee.name || assignee.alternativeName;
  const label = personLabelLocator(this.page, assigneeDisplay).first();
  await expect(label).toBeVisible();
  await label.click();
});

When("{string} navigates to edit page of task {string}", async function (actorAlias, taskAlias) {
  this.getAccount(actorAlias);
  const taskId = await resolveTaskId(this, taskAlias);
  await this.page.goto(`${this.baseUrl}/tasks/${taskId}/edit`);
});

Then("task(s) {string} do(es) not exist in Homekeeper", async function (aliasesCsv) {
  for (const taskAlias of parseAliases(aliasesCsv)) {
    const task = this.getTask(taskAlias);
    const taskId = this.taskIds.get(taskAlias);
    const householdId = !taskId && task.householdAlias ? await resolveHouseholdId(this, task.householdAlias) : null;

    await expect
      .poll(async () => {
        let rows;
        if (taskId) {
          [rows] = await this.db.execute("SELECT id FROM task WHERE id = ?", [taskId]);
        } else if (householdId) {
          [rows] = await this.db.execute(
            "SELECT id FROM task WHERE household_id = ? AND name = ?",
            [householdId, task.name]
          );
        } else {
          [rows] = await this.db.execute("SELECT id FROM task WHERE name = ?", [task.name]);
        }
        return rows.length;
      })
      .toBe(0);
  }
});

Then("the cookie total for {string} is {string}", async function (residentAlias, expectedTotal) {
  this.getAccount(residentAlias);
  const expected = String(expectedTotal).trim();

  await expect(this.page.locator(".hk-stat--cookies .hk-stat__value")).toHaveText(expected);
  await expect(this.page.locator(".points-pill .points-value")).toHaveText(expected);
});

Then("the header cookie total is {string}", async function (expectedTotal) {
  const expected = String(expectedTotal).trim();
  await expect(this.page.locator(".points-pill .points-value")).toHaveText(expected);
});
