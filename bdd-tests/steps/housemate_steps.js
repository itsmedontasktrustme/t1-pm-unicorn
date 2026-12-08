const { Given, Then } = require("@cucumber/cucumber");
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
    const status = (row.status || "member").trim();
    if (status !== "member") {
      throw new Error(`Invalid housemate status "${status}" for "${alias}". Expected "member".`);
    }
    const roles = (row.roles || "")
      .split(",")
      .map((role) => role.trim())
      .filter((role) => role === "owner" || role === "manager");

    this.housemates.set(alias, {
      alias,
      householdAlias: row.household.trim(),
      residentAlias: row.resident.trim(),
      status,
      roles
    });
  }
});

Then("housemate {string} exists in Homekeeper", async function (housemateAlias) {
  const hm = this.getHousemate(housemateAlias);
  const { householdId, residentId } = await resolveHouseholdAndResident(this, hm);

  const [rows] = await this.db.execute(
    "SELECT id, status FROM housemate WHERE household_id = ? AND resident_id = ?",
    [householdId, residentId]
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].status).toBe(hm.status);

  const [roleRows] = await this.db.execute(
    "SELECT role FROM housemate_role WHERE housemate_id = ?",
    [rows[0].id]
  );
  const actualRoles = roleRows.map((row) => row.role).sort();
  expect(actualRoles).toEqual([...hm.roles].sort());
});

Then("housemate {string} does not exist in Homekeeper", async function (housemateAlias) {
  const hm = this.getHousemate(housemateAlias);
  const { householdId, residentId } = await resolveHouseholdAndResident(this, hm);

  const [rows] = await this.db.execute(
    "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
    [householdId, residentId]
  );

  expect(rows).toHaveLength(0);
});
