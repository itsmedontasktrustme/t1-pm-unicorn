const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

async function resolveHouseholdAndResident(world, hm) {
  let residentId = world.residentIds.get(hm.residentAlias);
  if (!residentId) {
    const account = world.getAccount(hm.residentAlias);
    const [residentRows] = await world.db.execute(
      "SELECT id FROM resident WHERE auth_user_id = ?",
      [account.sub]
    );
    expect(residentRows, `Resident "${hm.residentAlias}" must exist`).toHaveLength(1);
    residentId = residentRows[0].id;
    world.residentIds.set(hm.residentAlias, residentId);
  }

  let householdId = world.householdIds.get(hm.householdAlias);
  if (!householdId) {
    const household = world.getHousehold(hm.householdAlias);
    const [hhRows] = await world.db.execute(
      "SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1",
      [household.name]
    );
    expect(hhRows, `Household "${hm.householdAlias}" must exist`).toHaveLength(1);
    householdId = hhRows[0].id;
    world.householdIds.set(hm.householdAlias, householdId);
  }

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

function parseAliases(csv) {
  return csv
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
}

Given("housemate(s) {string} exist(s)", async function (aliasesCsv) {
  for (const hmAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(hmAlias);

    let householdId = this.householdIds.get(hm.householdAlias);
    if (!householdId) {
      const household = this.getHousehold(hm.householdAlias);
      const [hhResult] = await this.db.execute(
        "INSERT INTO household (name, description) VALUES (?, ?)",
        [household.name, household.description || null]
      );
      householdId = hhResult.insertId;
      this.householdIds.set(hm.householdAlias, householdId);
    }

    let residentId = this.residentIds.get(hm.residentAlias);
    if (!residentId) {
      const account = this.getAccount(hm.residentAlias);
      const [residentRows] = await this.db.execute(
        "SELECT id FROM resident WHERE auth_user_id = ?",
        [account.sub]
      );
      expect(
        residentRows,
        `Resident "${hm.residentAlias}" must exist before adding housemate "${hmAlias}"`
      ).toHaveLength(1);
      residentId = residentRows[0].id;
      this.residentIds.set(hm.residentAlias, residentId);
    }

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
      await this.page.locator("button.brand-household__edit").click();
      const input = this.page.locator("#household-nickname");
      await expect(input).toBeVisible();
      await input.fill(value);
      await this.page.locator(".brand-household__form").getByRole("button", { name: "Save", exact: true }).click();
      await expect(this.page.locator(".brand-household__form")).toHaveCount(0);
      break;
    }
    default:
      throw new Error(`Unknown housemate attribute "${attribute}". Supported: nickname.`);
  }
});

Then("housemate(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  for (const housemateAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(housemateAlias);
    const { householdId, residentId } = await resolveHouseholdAndResident(this, hm);

    const [rows] = await this.db.execute(
      "SELECT id, nickname FROM housemate WHERE household_id = ? AND resident_id = ?",
      [householdId, residentId]
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].nickname || "").toBe(hm.nickname);

    const [roleRows] = await this.db.execute(
      "SELECT role FROM housemate_role WHERE housemate_id = ?",
      [rows[0].id]
    );
    const actualRoles = roleRows.map((row) => row.role).sort();
    expect(actualRoles).toEqual([...hm.roles].sort());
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
