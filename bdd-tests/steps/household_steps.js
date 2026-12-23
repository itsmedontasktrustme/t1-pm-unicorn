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
  await world.page.getByRole("button", { name: "Create household" }).click();
}

// --- Background & Setup ---

Given("the following households:", async function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const rawName = parseTableValue(row.name);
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

function parseAliases(csv) {
  return csv
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
}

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

When("{string} submits household {string}", async function (residentAlias, householdAlias) {
  await submitHouseholdForm(this, residentAlias, householdAlias);
});

// --- Assertions ---

Then("household(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  for (const householdAlias of parseAliases(aliasesCsv)) {
    const household = this.getHousehold(householdAlias);
    const storedId = this.householdIds.get(householdAlias);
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
        return Boolean(matchedRow);
      })
      .toBe(true);

    expect(matchedRow.name).toBe(household.name);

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
