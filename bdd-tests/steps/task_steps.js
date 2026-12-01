const { Given, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

async function resolveResidentId(world, residentAlias) {
  if (!residentAlias) {
    return null;
  }
  const account = world.getAccount(residentAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM resident WHERE auth_user_id = ?",
    [account.sub]
  );
  expect(rows, `Resident "${residentAlias}" must exist`).toHaveLength(1);
  return rows[0].id;
}

async function resolveHouseholdId(world, householdAlias) {
  const cachedId = world.householdIds.get(householdAlias);
  if (cachedId) {
    return cachedId;
  }
  const household = world.getHousehold(householdAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1",
    [household.name]
  );
  expect(rows, `Household "${householdAlias}" must exist`).toHaveLength(1);
  world.householdIds.set(householdAlias, rows[0].id);
  return rows[0].id;
}

Given("the following tasks:", function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const rawCookies = (row.cookies || "").trim();

    this.tasks.set(alias, {
      alias,
      householdAlias: (row.household || "").trim(),
      name: (row.name || "").trim(),
      description: (row.description || "").trim(),
      managerAlias: (row.manager || "").trim() || null,
      assigneeAlias: (row.assignee || "").trim() || null,
      cookies: rawCookies ? Number(rawCookies) : 1,
      dueRaw: (row.due_date || row.due || "").trim() || null,
      status: (row.status || "todo").trim()
    });
  }
});

Given("a task {string} exists", async function (taskAlias) {
  const task = this.getTask(taskAlias);
  const householdId = await resolveHouseholdId(this, task.householdAlias);
  const managerId = await resolveResidentId(this, task.managerAlias);
  const assigneeId = await resolveResidentId(this, task.assigneeAlias);

  const [result] = await this.db.execute(
    `INSERT INTO task (household_id, name, description, cookies, status, manager_id, assignee_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      householdId,
      task.name,
      task.description || null,
      task.cookies,
      task.status,
      managerId,
      assigneeId
    ]
  );

  this.taskIds.set(taskAlias, result.insertId);
});

Then(
  "task {string} is managed by {string} and assigned to {string}",
  async function (taskAlias, managerAlias, assigneeAlias) {
    const task = this.getTask(taskAlias);
    const expectedManagerId = await resolveResidentId(this, managerAlias);
    const expectedAssigneeId = await resolveResidentId(this, assigneeAlias);

    let rows;
    const taskId = this.taskIds.get(taskAlias);
    if (taskId) {
      [rows] = await this.db.execute(
        "SELECT id, manager_id, assignee_id FROM task WHERE id = ?",
        [taskId]
      );
    } else {
      const householdId = await resolveHouseholdId(this, task.householdAlias);
      [rows] = await this.db.execute(
        "SELECT id, manager_id, assignee_id FROM task WHERE household_id = ? AND name = ? ORDER BY id DESC LIMIT 1",
        [householdId, task.name]
      );
    }

    expect(rows).toHaveLength(1);
    expect(rows[0].manager_id).toBe(expectedManagerId);
    expect(rows[0].assignee_id).toBe(expectedAssigneeId);
  }
);
