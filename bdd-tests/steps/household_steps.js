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
  const descriptionInput = world.page.locator("#household-description");

  await expect(nameInput).toBeVisible();

  if (household.rawName.length > 20) {
    await nameInput.evaluate((el) => el.removeAttribute("maxlength"));
  }
  if (household.rawDescription.length > 255) {
    await descriptionInput.evaluate((el) => el.removeAttribute("maxlength"));
  }

  await nameInput.fill(household.rawName);
  await descriptionInput.fill(household.rawDescription);
  await world.page.getByRole("button", { name: "Create household" }).click();
}

// --- Background & Setup ---

Given("the following households:", async function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const rawName = parseTableValue(row.name);
    const rawDescription = parseTableValue(row.description);
    const trimmedName = rawName.trim();
    const trimmedDescription = rawDescription.trim();

    this.households.set(alias, {
      alias,
      name: trimmedName,
      description: trimmedDescription,
      rawName,
      rawDescription
    });

    if (trimmedName) {
      await this.db.execute("DELETE FROM household WHERE name = ?", [trimmedName]);
    }
  }
});

Given("household {string} exists with housemates {string}", async function (householdAlias, housematesCsv) {
  const household = this.getHousehold(householdAlias);
  const housemateAliases = housematesCsv
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);

  const [hhResult] = await this.db.execute(
    "INSERT INTO household (name, description) VALUES (?, ?)",
    [household.name, household.description || null]
  );
  const householdId = hhResult.insertId;
  this.householdIds.set(householdAlias, householdId);

  for (const hmAlias of housemateAliases) {
    const hm = this.getHousemate(hmAlias);
    expect(
      hm.householdAlias,
      `Housemate "${hmAlias}" belongs to "${hm.householdAlias}", not "${householdAlias}"`
    ).toBe(householdAlias);

    const account = this.getAccount(hm.residentAlias);
    const [residentRows] = await this.db.execute(
      "SELECT id FROM resident WHERE auth_user_id = ?",
      [account.sub]
    );
    expect(
      residentRows,
      `Resident "${hm.residentAlias}" must exist before adding housemate "${hmAlias}"`
    ).toHaveLength(1);

    const [hmResult] = await this.db.execute(
      "INSERT INTO housemate (household_id, resident_id, status) VALUES (?, ?, ?)",
      [householdId, residentRows[0].id, hm.status || "member"]
    );
    const housemateId = hmResult.insertId;

    for (const role of hm.roles) {
      await this.db.execute(
        "INSERT INTO housemate_role (housemate_id, role) VALUES (?, ?)",
        [housemateId, role]
      );
    }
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

When("{string} creates household {string}", async function (residentAlias, householdAlias) {
  await submitHouseholdForm(this, residentAlias, householdAlias);
});

When("{string} submits household {string}", async function (residentAlias, householdAlias) {
  await submitHouseholdForm(this, residentAlias, householdAlias);
});

// --- Assertions ---

Then("household {string} exists in Homekeeper", async function (householdAlias) {
  const household = this.getHousehold(householdAlias);

  const [rows] = await this.db.execute(
    "SELECT id, name, description FROM household WHERE name = ? ORDER BY id DESC",
    [household.name]
  );

  expect(rows.length, `Expected household "${household.name}" to exist`).toBeGreaterThanOrEqual(1);
  expect(rows[0].name).toBe(household.name);
  expect(rows[0].description || "").toBe(household.description);

  this.householdIds.set(householdAlias, rows[0].id);
});

Then("household {string} does not exist in Homekeeper", async function (householdAlias) {
  const household = this.getHousehold(householdAlias);

  if (household.name) {
    const [rows] = await this.db.execute(
      "SELECT id FROM household WHERE name = ? OR name = ?",
      [household.name, household.rawName]
    );
    expect(rows).toHaveLength(0);
    return;
  }

  // Empty or whitespace-only name: verify no blank-named household was created
  const [rows] = await this.db.execute(
    "SELECT id FROM household WHERE TRIM(name) = ''"
  );
  expect(rows).toHaveLength(0);
});

Then(
  "resident {string} is a member of {string} with roles {string}",
  async function (residentAlias, householdAlias, expectedRolesCsv) {
    const account = this.getAccount(residentAlias);
    const household = this.getHousehold(householdAlias);
    const expectedRoles = expectedRolesCsv
      .split(",")
      .map((role) => role.trim())
      .filter(Boolean)
      .sort();

    const [residentRows] = await this.db.execute(
      "SELECT id FROM resident WHERE auth_user_id = ?",
      [account.sub]
    );
    expect(residentRows).toHaveLength(1);
    const residentId = residentRows[0].id;

    let householdId = this.householdIds.get(householdAlias);
    if (!householdId) {
      const [hhRows] = await this.db.execute(
        "SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1",
        [household.name]
      );
      expect(hhRows).toHaveLength(1);
      householdId = hhRows[0].id;
    }

    const [housemateRows] = await this.db.execute(
      "SELECT id, status FROM housemate WHERE household_id = ? AND resident_id = ?",
      [householdId, residentId]
    );
    expect(housemateRows).toHaveLength(1);
    expect(housemateRows[0].status).toBe("member");

    const [roleRows] = await this.db.execute(
      "SELECT role FROM housemate_role WHERE housemate_id = ?",
      [housemateRows[0].id]
    );
    const actualRoles = roleRows.map((row) => row.role).sort();
    expect(actualRoles).toEqual(expectedRoles);
  }
);

Then("household switcher lists {string} and {string}", async function (firstAlias, secondAlias) {
  const first = this.getHousehold(firstAlias);
  const second = this.getHousehold(secondAlias);

  const switcher = this.page.getByLabel("Switch household");
  await expect(switcher).toBeVisible();

  const optionTexts = await switcher.locator("option").allTextContents();
  expect(optionTexts).toContain(first.name);
  expect(optionTexts).toContain(second.name);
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
