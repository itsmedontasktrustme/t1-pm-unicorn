const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");
const {
  parseAliases,
  escapeRegex,
  resolveHouseholdId,
  resolveResidentId,
  apiRequest
} = require("../support/helpers");

async function resolveHouseholdAndResident(world, hm) {
  const residentId = await resolveResidentId(world, hm.residentAlias);
  const householdId = await resolveHouseholdId(world, hm.householdAlias);
  return { householdId, residentId };
}

Given("the following housemates:", function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const roles = (row.roles || "")
      .split(",")
      .map((role) => role.trim())
      .filter((role) => role === "owner" || role === "manager");

    this.housemates.set(alias, {
      alias,
      householdAlias: row.household.trim(),
      residentAlias: row.resident.trim(),
      nickname: (row.nickname || "").trim(),
      roles
    });
  }
});

Given("housemate(s) {string} exist(s)", async function (aliasesCsv) {
  for (const hmAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(hmAlias);

    let householdId = this.householdIds.get(hm.householdAlias);
    if (!householdId) {
      const household = this.getHousehold(hm.householdAlias);
      const [hhResult] = await this.db.execute(
        "INSERT INTO household (name) VALUES (?)",
        [household.name]
      );
      householdId = hhResult.insertId;
      this.householdIds.set(hm.householdAlias, householdId);
    }

    const residentId = await resolveResidentId(this, hm.residentAlias);

    const [hmResult] = await this.db.execute(
      "INSERT INTO housemate (household_id, resident_id, nickname) VALUES (?, ?, ?)",
      [householdId, residentId, hm.nickname || null]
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

When("{string} sets housemate attribute {string} value to {string}", async function (residentAlias, attribute, rawValue) {
  this.getAccount(residentAlias);
  const value = this.resolvePlaceholders(rawValue);

  switch (attribute.trim().toLowerCase()) {
    case "nickname": {
      const form = this.page.locator(".brand-household__form");
      if ((await form.count()) === 0 || !(await form.isVisible())) {
        await this.page.locator("button.brand-household__edit").click();
      }
      const input = this.page.locator("#household-nickname");
      await expect(input).toBeVisible();
      if (value.length > 20) {
        await input.evaluate((el) => el.removeAttribute("maxlength"));
      }
      await input.fill(value);
      break;
    }
    default:
      throw new Error(`Unknown housemate attribute "${attribute}". Supported: nickname.`);
  }
});

Then("household display name {string} in the menu", async function (rawExpected) {
  const expectedName = this.resolvePlaceholders(rawExpected);
  const switcher = this.page.getByLabel("Switch household");
  const subtitle = this.page.locator(".brand-subtitle");

  await expect(switcher.or(subtitle)).toBeVisible();
  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    await expect(switcher.locator("option:checked")).toHaveText(expectedName);
  } else {
    await expect(subtitle).toHaveText(expectedName);
  }

  await expect(this.page.locator("button.brand-household__edit")).toHaveAttribute(
    "aria-label",
    `Set nickname for ${expectedName}`
  );

  const cookieCounter = this.page.locator("a.points-pill");
  if ((await cookieCounter.count()) > 0 && (await cookieCounter.isVisible())) {
    await expect(cookieCounter).toHaveAttribute(
      "aria-label",
      new RegExp(`^Your cookies in ${escapeRegex(expectedName)}:`)
    );
  }
});

Then("household display name {string} on the {string} page", async function (rawExpected, pageName) {
  const expectedName = this.resolvePlaceholders(rawExpected);
  const exactPattern = new RegExp(`^${escapeRegex(expectedName)}$`);

  switch (pageName.trim().toLowerCase()) {
    case "home":
      await expect(this.page.locator(".hk-household__head h2")).toHaveText(expectedName);
      break;
    case "people":
      await expect(this.page.locator(".hk-people__lead")).toHaveText(
        `Housemates of ${expectedName} and their roles.`
      );
      break;
    case "settings":
      await expect(this.page.locator("#settings-household")).toHaveText(expectedName);
      break;
    case "profile":
      await expect(this.page.locator(".hk-hh-row__name").filter({ hasText: exactPattern }).first()).toBeVisible();
      break;
    case "history":
      await expect(this.page.locator(".hk-history__lead strong")).toHaveText(expectedName);
      break;
    case "my-history":
      await expect(
        this.page.locator(".hk-mine-total__split > span").filter({ hasText: new RegExp(`· ${escapeRegex(expectedName)}$`) }).first()
      ).toBeVisible();
      await expect(this.page.locator(".hk-hh-tag").filter({ hasText: exactPattern }).first()).toBeVisible();
      break;
    default:
      throw new Error(`Unknown page "${pageName}" for household display name check.`);
  }
});

Then("housemate(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  for (const housemateAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(housemateAlias);
    const { householdId, residentId } = await resolveHouseholdAndResident(this, hm);
    const expectedRoles = [...hm.roles].sort();

    await expect
      .poll(async () => {
        const [rows] = await this.db.execute(
          "SELECT id, nickname FROM housemate WHERE household_id = ? AND resident_id = ?",
          [householdId, residentId]
        );
        if (rows.length !== 1) return null;
        const [roleRows] = await this.db.execute(
          "SELECT role FROM housemate_role WHERE housemate_id = ?",
          [rows[0].id]
        );
        return {
          nickname: rows[0].nickname || "",
          roles: roleRows.map((row) => row.role).sort()
        };
      })
      .toEqual({ nickname: hm.nickname, roles: expectedRoles });
  }
});

Then("housemate(s) {string} do(es) not exist in Homekeeper", async function (aliasesCsv) {
  for (const housemateAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(housemateAlias);
    const { householdId, residentId } = await resolveHouseholdAndResident(this, hm);

    const [rows] = await this.db.execute(
      "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
      [householdId, residentId]
    );

    expect(rows).toHaveLength(0);
  }
});

When("{string} navigates to profile of resident {string}", async function (actorAlias, targetAlias) {
  this.getAccount(actorAlias);
  const targetResidentId = await resolveResidentId(this, targetAlias);
  await this.page.goto(`${this.baseUrl}/people/${targetResidentId}`);
});

When("{string} sends role change {string} for resident {string} in {string} via API", async function (actorAlias, action, targetAlias, householdAlias) {
  this.getAccount(actorAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  const targetResidentId = await resolveResidentId(this, targetAlias);

  await apiRequest(this, {
    method: "POST",
    path: `/api/households/${encodeURIComponent(householdId)}/members/${encodeURIComponent(targetResidentId)}/role`,
    body: { action: action.trim() }
  });
});

When("{string} concurrently loses the manager role in {string}", async function (residentAlias, householdAlias) {
  const householdId = await resolveHouseholdId(this, householdAlias);
  const residentId = await resolveResidentId(this, residentAlias);

  const [hmRows] = await this.db.execute(
    "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
    [householdId, residentId]
  );
  expect(hmRows, `Housemate "${residentAlias}" in "${householdAlias}" must exist`).toHaveLength(1);
  await this.db.execute(
    "DELETE FROM housemate_role WHERE housemate_id = ? AND role = 'manager'",
    [hmRows[0].id]
  );
});
