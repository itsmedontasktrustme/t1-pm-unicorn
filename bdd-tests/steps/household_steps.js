const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");
const {
  parseAliases,
  resolveHouseholdId,
  resolveResidentId,
  apiRequest
} = require("../support/helpers");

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
  await world.page.getByRole("button", { name: "Create household" }).click();
}

// --- Background & Setup ---

Given("the following households:", async function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const rawName = this.resolvePlaceholders(parseTableValue(row.name));
    const trimmedName = rawName.trim();

    this.households.set(alias, {
      alias,
      name: trimmedName,
      rawName
    });

    if (trimmedName) {
      await this.db.execute("DELETE FROM household WHERE name = ?", [trimmedName]);
    }
  }
});

Given("household(s) {string} exist(s)", async function (aliasesCsv) {
  for (const householdAlias of parseAliases(aliasesCsv)) {
    const household = this.getHousehold(householdAlias);
    const [hhResult] = await this.db.execute(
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

    let matchedRow = null;
    await expect
      .poll(async () => {
        const [rows] = storedId
          ? await this.db.execute(
              "SELECT id, name FROM household WHERE id = ?",
              [storedId]
            )
          : await this.db.execute(
              "SELECT id, name FROM household WHERE name = ? ORDER BY id DESC",
              [household.name]
            );
        matchedRow = storedId ? rows[0] : rows.find((row) => !knownIds.has(row.id));
        return Boolean(matchedRow && matchedRow.name === household.name);
      })
      .toBe(true);

    expect(matchedRow.name).toBe(household.name);
    this.householdIds.set(householdAlias, matchedRow.id);
  }
});

Then("household(s) {string} do(es) not exist in Homekeeper", async function (aliasesCsv) {
  for (const householdAlias of parseAliases(aliasesCsv)) {
    const household = this.getHousehold(householdAlias);
    const storedId = this.householdIds.get(householdAlias);

    if (storedId) {
      const [rows] = await this.db.execute("SELECT id FROM household WHERE id = ?", [storedId]);
      expect(rows).toHaveLength(0);
      continue;
    }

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
    default:
      throw new Error(`Unknown household attribute "${attribute}". Supported: name.`);
  }
});

// --- API Actions & Assertions ---

When("{string} requests household {string} via API", async function (residentAlias, householdAlias) {
  this.getAccount(residentAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  await apiRequest(this, { method: "GET", path: `/api/households/${encodeURIComponent(householdId)}` });
});

When("{string} requests non-existent household via API", async function (residentAlias) {
  this.getAccount(residentAlias);
  await apiRequest(this, { method: "GET", path: "/api/households/999999999" });
});

When("unauthenticated user requests household {string} via API", async function (householdAlias) {
  const householdId = await resolveHouseholdId(this, householdAlias);
  await apiRequest(this, { method: "GET", path: `/api/households/${encodeURIComponent(householdId)}`, auth: false });
});

When("{string} creates task {string} in {string} via API", async function (residentAlias, taskAlias, householdAlias) {
  this.getAccount(residentAlias);
  const task = this.getTask(taskAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  await apiRequest(this, {
    method: "POST",
    path: `/api/households/${encodeURIComponent(householdId)}/tasks`,
    body: {
      title: task.name,
      description: task.description || undefined,
      cookies: task.cookies
    }
  });
});

When("{string} renames household {string} to {string} via API", async function (residentAlias, householdAlias, rawName) {
  this.getAccount(residentAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  const name = this.resolvePlaceholders(rawName);
  await apiRequest(this, {
    method: "PATCH",
    path: `/api/households/${encodeURIComponent(householdId)}`,
    body: { name }
  });
});

When("{string} deletes household {string} via API", async function (residentAlias, householdAlias) {
  this.getAccount(residentAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  const household = this.getHousehold(householdAlias);
  await apiRequest(this, {
    method: "DELETE",
    path: `/api/households/${encodeURIComponent(householdId)}`,
    body: { name: household.name }
  });
});

When("{string} leaves household {string} via API", async function (residentAlias, householdAlias) {
  this.getAccount(residentAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  await apiRequest(this, {
    method: "POST",
    path: `/api/households/${encodeURIComponent(householdId)}/leave`
  });
});

When("{string} removes resident {string} from {string} via API", async function (actorAlias, targetAlias, householdAlias) {
  this.getAccount(actorAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  const targetResidentId = await resolveResidentId(this, targetAlias);
  await apiRequest(this, {
    method: "DELETE",
    path: `/api/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(targetResidentId)}`
  });
});

When("{string} requests audit history of {string} via API", async function (actorAlias, targetAlias) {
  this.getAccount(actorAlias);
  const target = this.getAccount(targetAlias);
  await apiRequest(this, {
    method: "GET",
    path: `/api/history/action/${encodeURIComponent(target.sub)}`
  });
});

When("{string} deletes account via API", async function (residentAlias) {
  this.getAccount(residentAlias);
  await apiRequest(this, { method: "DELETE", path: "/api/me" });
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
  const householdId = await resolveHouseholdId(this, householdAlias);
  const oldOwnerId = await resolveResidentId(this, oldOwnerAlias);
  const newOwnerId = await resolveResidentId(this, newOwnerAlias);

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
