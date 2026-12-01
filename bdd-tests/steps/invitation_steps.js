const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

const DAY_MS = 24 * 60 * 60 * 1000;
const CODE_PATTERN = /^HK-[A-Z0-9]{4}-[A-Z0-9]{2}$/;

/**
 * Parses relative day offsets ("+7", "-1", "0", "+7d") or ISO date strings into a Date.
 */
function parseValidUntil(raw) {
  const value = String(raw || "").trim();
  const relMatch = /^([+-]?\d+)d?$/i.exec(value);
  if (relMatch) {
    const days = Number(relMatch[1]);
    return new Date(Date.now() + days * DAY_MS);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid valid_until value "${raw}". Use relative days (e.g. +7, -1) or an ISO date.`);
  }
  return parsed;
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

// --- Setup ---

Given("the following invitations:", function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const code = row.code.trim();
    this.invitations.set(alias, {
      alias,
      householdAlias: row.household.trim(),
      code,
      alternative_code: (row.alternative_code || "").trim(),
      validUntilRaw: (row.valid_until || "").trim()
    });
  }
});

Given("invitation {string} exists", async function (invitationAlias) {
  const invitation = this.getInvitation(invitationAlias);
  const householdId = await resolveHouseholdId(this, invitation.householdAlias);
  const expiration = parseValidUntil(invitation.validUntilRaw);

  await this.db.execute("DELETE FROM invitation WHERE household_id = ? OR code = ?", [
    householdId,
    invitation.code
  ]);
  await this.db.execute(
    "INSERT INTO invitation (household_id, code, expiration_dt) VALUES (?, ?, ?)",
    [householdId, invitation.code, expiration]
  );

  this.previousInvitationCodes.set(invitation.householdAlias, invitation.code);
});

// --- Actions ---

When("{string} sets invitation validity to {string} days", async function (residentAlias, days) {
  this.getAccount(residentAlias);
  const daysInput = this.page.locator("#invite-days");
  await expect(daysInput).toBeVisible();
  await daysInput.fill(days);
});

When("{string} enters (the )invitation code {string}", async function (residentAlias, code) {
  this.getAccount(residentAlias);
  const resolvedCode = this.resolvePlaceholders(code);
  const codeInput = this.page.locator("#invitation-code");
  await expect(codeInput).toBeVisible();
  await codeInput.fill(resolvedCode);
});

// --- Assertions ---

Then("an invitation exists for {string} valid for {int} days", async function (householdAlias, expectedDays) {
  const householdId = await resolveHouseholdId(this, householdAlias);

  const [rows] = await this.db.execute(
    "SELECT id, code, expiration_dt FROM invitation WHERE household_id = ?",
    [householdId]
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].code).toMatch(CODE_PATTERN);

  const actualDays = (new Date(rows[0].expiration_dt).getTime() - Date.now()) / DAY_MS;
  expect(Math.abs(actualDays - expectedDays)).toBeLessThan(0.05);

  await expect(this.page.locator(".hk-share__value")).toHaveText(rows[0].code);
});

Then("the previous invitation code for {string} is replaced by a new valid code", async function (householdAlias) {
  const householdId = await resolveHouseholdId(this, householdAlias);
  const previousCode = this.previousInvitationCodes.get(householdAlias);
  expect(previousCode, `No previous invitation code stored for "${householdAlias}"`).toBeTruthy();

  const [oldRows] = await this.db.execute(
    "SELECT id FROM invitation WHERE code = ?",
    [previousCode]
  );
  expect(oldRows).toHaveLength(0);

  const [rows] = await this.db.execute(
    "SELECT id, code, expiration_dt FROM invitation WHERE household_id = ?",
    [householdId]
  );
  expect(rows).toHaveLength(1);
  expect(rows[0].code).not.toBe(previousCode);
  expect(rows[0].code).toMatch(CODE_PATTERN);
  expect(new Date(rows[0].expiration_dt).getTime()).toBeGreaterThan(Date.now());

  await expect(this.page.locator(".hk-share__value")).toHaveText(rows[0].code);
});

Then("no invitation exists for {string}", async function (householdAlias) {
  const householdId = await resolveHouseholdId(this, householdAlias);

  const [rows] = await this.db.execute(
    "SELECT id FROM invitation WHERE household_id = ?",
    [householdId]
  );

  expect(rows).toHaveLength(0);
});
