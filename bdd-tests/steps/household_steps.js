const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

/**
 * Strips matching outer single quotes used in Gherkin tables to preserve leading/trailing spaces
 * (e.g. "' Dvořákovi '" -> " Dvořákovi ", "'   '" -> "   ").
 */
function parseTableValue(raw) {
  const value = typeof raw === "string" ? raw : "";
  const match = /^'(.*)'$/.exec(value);
  return match ? match[1] : value;
}

async function submitHouseholdForm(world, residentAlias, householdAlias) {
  world.getAccount(residentAlias);
  const household = world.getHousehold(householdAlias);

  const nameInput = world.page.locator("#household-name");

  await expect(nameInput).toBeVisible();

  if (household.rawName.length > 20) {
    await nameInput.evaluate((el) => el.removeAttribute("maxlength"));
  }

  await nameInput.fill(household.rawName);

  if (household.rawDescription) {
    const descriptionInput = world.page.locator("#household-description");
    await expect(descriptionInput).toBeVisible();
    if (household.rawDescription.length > 255) {
      await descriptionInput.evaluate((el) => el.removeAttribute("maxlength"));
    }
    await descriptionInput.fill(household.rawDescription);
  }

  await world.page.getByRole("button", { name: "Create household" }).click();
}

// --- Background & Setup ---

Given("the following households:", async function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const rawName = this.resolvePlaceholders(parseTableValue(row.name));
    const trimmedName = rawName.trim();
    const rawDescription = this.resolvePlaceholders(parseTableValue(row.description));
    const trimmedDescription = rawDescription.trim();

    this.households.set(alias, {
      alias,
      name: trimmedName,
      rawName,
      description: trimmedDescription,
      rawDescription,
      hasDescriptionColumn: Object.prototype.hasOwnProperty.call(row, "description")
    });

    if (trimmedName) {
      await this.db.execute("DELETE FROM household WHERE name = ?", [trimmedName]);
    }
  }
});

function parseAliases(csv) {
  return csv
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
}

Given("household(s) {string} exist(s)", async function (aliasesCsv) {
  for (const householdAlias of parseAliases(aliasesCsv)) {
    const household = this.getHousehold(householdAlias);
    const [hhResult] = this.hasHouseholdDescriptionColumn
      ? await this.db.execute(
          "INSERT INTO household (name, description) VALUES (?, ?)",
          [household.name, household.description || null]
        )
      : await this.db.execute(
          "INSERT INTO household (name) VALUES (?)",
          [household.name]
        );
    this.householdIds.set(householdAlias, hhResult.insertId);
  }
});

// --- Actions ---

Given("{string} selects {string} in the household switcher", async function (residentAlias, householdAlias) {
  this.getAccount(residentAlias);
  const household = this.getHousehold(householdAlias);

  const currentUrl = this.page.url();
  if (!currentUrl || currentUrl.includes("/welcome") || currentUrl.includes("/sign-in") || currentUrl.includes("/household/")) {
    await this.page.goto(`${this.baseUrl}/home`);
  }

  const switcher = this.page.getByLabel("Switch household");
  const subtitle = this.page.locator(".brand-subtitle");

  await expect(switcher.or(subtitle.filter({ hasText: household.name }))).toBeVisible();

  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    await switcher.selectOption({ label: household.name });
  } else {
    await expect(subtitle).toHaveText(household.name);
  }
});

When("{string} selects option {string} in the household switcher", async function (residentAlias, rawLabel) {
  this.getAccount(residentAlias);
  const label = this.resolvePlaceholders(rawLabel);

  const switcher = this.page.getByLabel("Switch household");
  await expect(switcher).toBeVisible();
  await switcher.selectOption({ label });
});

When("{string} creates household {string}", async function (residentAlias, householdAlias) {
  await submitHouseholdForm(this, residentAlias, householdAlias);
});

When("{string} submits household {string}", async function (residentAlias, householdAlias) {
  await submitHouseholdForm(this, residentAlias, householdAlias);
});

// --- Assertions ---

Then("household(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  for (const householdAlias of parseAliases(aliasesCsv)) {
    const household = this.getHousehold(householdAlias);
    const variantMatch = /^(.+\d+)[a-z]$/.exec(householdAlias);
    const storedId =
      this.householdIds.get(householdAlias) ||
      (variantMatch ? this.householdIds.get(variantMatch[1]) : undefined);
    // Different owners can use the same name. A new alias must match a new row.
    const knownIds = new Set(this.householdIds.values());
    const selectColumns = this.hasHouseholdDescriptionColumn ? "id, name, description" : "id, name";
    const baseHousehold = variantMatch ? this.households.get(variantMatch[1]) : null;
    const shouldCheckDescription = Boolean(
      household.description || (baseHousehold?.description && household.hasDescriptionColumn)
    );

    let matchedRow = null;
    await expect
      .poll(async () => {
        const [rows] = storedId
          ? await this.db.execute(
              `SELECT ${selectColumns} FROM household WHERE id = ?`,
              [storedId]
            )
          : await this.db.execute(
              `SELECT ${selectColumns} FROM household WHERE name = ? ORDER BY id DESC`,
              [household.name]
            );
        matchedRow = storedId ? rows[0] : rows.find((row) => !knownIds.has(row.id));
        if (!matchedRow || matchedRow.name !== household.name) {
          return false;
        }
        if (shouldCheckDescription && this.hasHouseholdDescriptionColumn) {
          return (matchedRow.description || "") === household.description;
        }
        return true;
      })
      .toBe(true);

    expect(matchedRow.name).toBe(household.name);
    if (shouldCheckDescription) {
      expect(
        this.hasHouseholdDescriptionColumn,
        `Household "${householdAlias}" expects description "${household.description}", but column household.description does not exist in DB`
      ).toBe(true);
      expect(matchedRow.description || "").toBe(household.description);
    }

    this.householdIds.set(householdAlias, matchedRow.id);
  }
});

Then("household(s) {string} do(es) not exist in Homekeeper", async function (aliasesCsv) {
  for (const householdAlias of parseAliases(aliasesCsv)) {
    const household = this.getHousehold(householdAlias);

    if (household.name) {
      const [rows] = await this.db.execute(
        "SELECT id FROM household WHERE name = ? OR name = ?",
        [household.name, household.rawName]
      );
      expect(rows).toHaveLength(0);
      continue;
    }

    // Empty or whitespace-only name: verify no blank-named household was created
    const [rows] = await this.db.execute(
      "SELECT id FROM household WHERE TRIM(name) = ''"
    );
    expect(rows).toHaveLength(0);
  }
});

Then("household switcher lists {string} and {string}", async function (firstAlias, secondAlias) {
  const first = this.getHousehold(firstAlias);
  const second = this.getHousehold(secondAlias);

  const switcher = this.page.getByLabel("Switch household");
  await expect(switcher).toBeVisible();

  const optionTexts = await switcher.locator("option").allTextContents();
  expect(optionTexts).toContain(first.name);
  expect(optionTexts).toContain(second.name);
});

Then("household switcher displays names {string}", async function (namesCsv) {
  const expectedNames = namesCsv
    .split(",")
    .map((item) => this.resolvePlaceholders(item.trim()))
    .filter(Boolean);

  const switcher = this.page.getByLabel("Switch household");
  await expect(switcher).toBeVisible();
  await expect
    .poll(async () => (await switcher.locator("option").allTextContents()).map((t) => t.trim()))
    .toEqual(expectedNames);
});

Then("details of household {string} are displayed", async function (householdAlias) {
  const household = this.getHousehold(householdAlias);

  await expect(this.page.locator(".hk-household__head h2")).toHaveText(household.name);
  if (household.description) {
    await expect(this.page.locator(".hk-household__description")).toHaveText(household.description);
  }
  await expect(this.page.locator("#housemates-title")).toBeVisible();

  const switcher = this.page.getByLabel("Switch household");
  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    const selectedText = await switcher.locator("option:checked").textContent();
    expect(selectedText).toBe(household.name);
  } else {
    await expect(this.page.locator(".brand-subtitle")).toHaveText(household.name);
  }
});

When("{string} enters confirmation household name {string}", async function (residentAlias, rawName) {
  this.getAccount(residentAlias);
  const name = this.resolvePlaceholders(rawName);
  const input = this.page.locator("#delete-household-name");
  await expect(input).toBeVisible();
  await input.fill(name);
});

When("{string} sets household attribute {string} value to {string}", async function (residentAlias, attribute, rawValue) {
  this.getAccount(residentAlias);
  const value = this.resolvePlaceholders(rawValue);

  switch (attribute.trim().toLowerCase()) {
    case "name": {
      const input = this.page.locator("#shared-household-name");
      await expect(input).toBeVisible();
      if (value.length > 20) {
        await input.evaluate((el) => el.removeAttribute("maxlength"));
      }
      await input.fill(value);
      break;
    }
    case "description": {
      const input = this.page.locator("#shared-household-description");
      await expect(input).toBeVisible();
      if (value.length > 255) {
        await input.evaluate((el) => el.removeAttribute("maxlength"));
      }
      await input.fill(value);
      break;
    }
    default:
      throw new Error(`Unknown household attribute "${attribute}". Supported: name, description.`);
  }
});

Then("household {string} displays description tooltip {string}", async function (householdAlias, rawExpected) {
  const household = this.getHousehold(householdAlias);
  const expected = this.resolvePlaceholders(rawExpected);
  const escaped = expected.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const titledWithText = this.page.locator(`[title="${escaped}"]`, { hasText: household.name });
  const anyTitled = this.page.locator(`[title="${escaped}"]`);
  await expect(titledWithText.or(anyTitled).first()).toBeAttached();
});

async function resolveHouseholdIdForStep(world, householdAlias) {
  const cachedId = world.householdIds.get(householdAlias);
  if (cachedId) return cachedId;
  const household = world.getHousehold(householdAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1",
    [household.name]
  );
  expect(rows, `Household "${householdAlias}" must exist`).toHaveLength(1);
  world.householdIds.set(householdAlias, rows[0].id);
  return rows[0].id;
}

async function resolveResidentIdForStep(world, residentAlias) {
  const cachedId = world.residentIds.get(residentAlias);
  if (cachedId) return cachedId;
  const account = world.getAccount(residentAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM resident WHERE auth_user_id = ?",
    [account.sub]
  );
  expect(rows, `Resident "${residentAlias}" must exist`).toHaveLength(1);
  world.residentIds.set(residentAlias, rows[0].id);
  return rows[0].id;
}

When("{string} requests household {string} via API", async function (residentAlias, householdAlias) {
  this.getAccount(residentAlias);
  const householdId = await resolveHouseholdIdForStep(this, householdAlias);

  this.lastApiResponse = await this.page.evaluate(async (id) => {
    const raw = window.sessionStorage.getItem("homekeeper.e2e.auth");
    const token = raw ? JSON.parse(raw)?.token : null;
    const response = await fetch(`/api/households/${encodeURIComponent(id)}`, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { status: response.status, body };
  }, householdId);
});

When("unauthenticated user requests household {string} via API", async function (householdAlias) {
  const householdId = await resolveHouseholdIdForStep(this, householdAlias);

  this.lastApiResponse = await this.page.evaluate(async (id) => {
    const response = await fetch(`/api/households/${encodeURIComponent(id)}`, {
      method: "GET"
    });
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { status: response.status, body };
  }, householdId);
});

When("{string} creates task {string} in {string} via API", async function (residentAlias, taskAlias, householdAlias) {
  this.getAccount(residentAlias);
  const task = this.getTask(taskAlias);
  const householdId = await resolveHouseholdIdForStep(this, householdAlias);

  this.lastApiResponse = await this.page.evaluate(
    async ({ id, payload }) => {
      const raw = window.sessionStorage.getItem("homekeeper.e2e.auth");
      const token = raw ? JSON.parse(raw)?.token : null;
      const response = await fetch(`/api/households/${encodeURIComponent(id)}/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      let body = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      return { status: response.status, body };
    },
    {
      id: householdId,
      payload: {
        title: task.name,
        name: task.name,
        description: task.description || undefined,
        cookies: task.cookies
      }
    }
  );
});

Then("API response status is {string}", function (expectedStatus) {
  expect(this.lastApiResponse, "Expected a recorded API response").toBeTruthy();
  expect(String(this.lastApiResponse.status)).toBe(String(expectedStatus).trim());
});

Then("API response error message is {string}", function (rawExpected) {
  expect(this.lastApiResponse, "Expected a recorded API response").toBeTruthy();
  const expected = this.resolvePlaceholders(rawExpected);
  const actual = this.lastApiResponse.body?.error || this.lastApiResponse.body?.message || "";
  expect(actual).toBe(expected);
});

When("{string} concurrently loses the owner role in {string} to {string}", async function (oldOwnerAlias, householdAlias, newOwnerAlias) {
  const householdId = await resolveHouseholdIdForStep(this, householdAlias);
  const oldOwnerId = await resolveResidentIdForStep(this, oldOwnerAlias);
  const newOwnerId = await resolveResidentIdForStep(this, newOwnerAlias);

  const [oldHmRows] = await this.db.execute(
    "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
    [householdId, oldOwnerId]
  );
  expect(oldHmRows, `Housemate "${oldOwnerAlias}" in "${householdAlias}" must exist`).toHaveLength(1);
  await this.db.execute(
    "DELETE FROM housemate_role WHERE housemate_id = ? AND role = 'owner'",
    [oldHmRows[0].id]
  );

  const [newHmRows] = await this.db.execute(
    "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
    [householdId, newOwnerId]
  );
  expect(newHmRows, `Housemate "${newOwnerAlias}" in "${householdAlias}" must exist`).toHaveLength(1);
  await this.db.execute(
    "INSERT IGNORE INTO housemate_role (housemate_id, role) VALUES (?, 'owner'), (?, 'manager')",
    [newHmRows[0].id, newHmRows[0].id]
  );
});
