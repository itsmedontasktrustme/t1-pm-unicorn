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

function parseAliases(csv) {
  return csv
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
}

Given("invitation(s) {string} exist(s)", async function (aliasesCsv) {
  for (const invitationAlias of parseAliases(aliasesCsv)) {
    const invitation = this.getInvitation(invitationAlias);
    const householdId = await resolveHouseholdId(this, invitation.householdAlias);
    const expiration = parseValidUntil(invitation.validUntilRaw);

    const [ownerRows] = await this.db.execute(
      `SELECT hm.resident_id
         FROM housemate hm
         JOIN housemate_role hr ON hr.housemate_id = hm.id
        WHERE hm.household_id = ? AND hr.role = 'owner'
        LIMIT 1`,
      [householdId]
    );
    const createdBy = ownerRows[0]?.resident_id ?? null;

    await this.db.execute("DELETE FROM invitation WHERE household_id = ? OR code = ?", [
      householdId,
      invitation.code
    ]);
    await this.db.execute(
      "INSERT INTO invitation (household_id, code, expiration_dt, created_by) VALUES (?, ?, ?, ?)",
      [householdId, invitation.code, expiration, createdBy]
    );

    this.previousInvitationCodes.set(invitation.householdAlias, invitation.code);
  }
});

// --- Actions ---

When("{string} enters (the )invitation code {string}", async function (residentAlias, code) {
  this.getAccount(residentAlias);
  const resolvedCode = this.resolvePlaceholders(code);
  const codeInput = this.page.locator("#invitation-code");
  await expect(codeInput).toBeVisible();
  await codeInput.fill(resolvedCode);
});

// --- Assertions ---

Then("invitation(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  const aliases = parseAliases(aliasesCsv);
  const codes = [];

  for (const invitationAlias of aliases) {
    const invitation = this.getInvitation(invitationAlias);
    const householdId = await resolveHouseholdId(this, invitation.householdAlias);

    const [rows] = await this.db.execute(
      "SELECT id, code, expiration_dt, used_by FROM invitation WHERE household_id = ? AND used_by IS NULL ORDER BY id DESC LIMIT 1",
      [householdId]
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].code).toMatch(CODE_PATTERN);

    if (invitation.validUntilRaw) {
      const expectedDate = parseValidUntil(invitation.validUntilRaw);
      const diffDays = Math.abs(new Date(rows[0].expiration_dt).getTime() - expectedDate.getTime()) / DAY_MS;
      expect(diffDays).toBeLessThan(0.05);
    }

    const prevKey = `verified:${invitationAlias}`;
    const prevCode = this.previousInvitationCodes.get(prevKey);
    if (prevCode) {
      expect(rows[0].code).toBe(prevCode);
    } else {
      this.previousInvitationCodes.set(prevKey, rows[0].code);
    }

    codes.push(rows[0].code);
  }

  if (codes.length > 1) {
    expect(new Set(codes).size).toBe(codes.length);
  }

  await expect(this.page.locator(".hk-share__value")).toContainText(codes[codes.length - 1]);
});

Then("{string} has a new valid invitation code and invitation {string} is still valid", async function (householdAlias, invitationAlias) {
  const householdId = await resolveHouseholdId(this, householdAlias);
  const previousCode = this.getInvitation(invitationAlias).code;

  const [rows] = await this.db.execute(
    "SELECT code, expiration_dt, used_by, superseded FROM invitation WHERE household_id = ? ORDER BY id DESC",
    [householdId]
  );
  expect(rows).toHaveLength(2);
  const [created, previous] = rows;
  expect(created.code).toMatch(CODE_PATTERN);
  expect(created.code).not.toBe(previousCode);
  expect(previous.code).toBe(previousCode);
  for (const row of rows) {
    expect(row.used_by).toBeNull();
    expect(Boolean(row.superseded)).toBe(false);
    expect(new Date(row.expiration_dt).getTime()).toBeGreaterThan(Date.now());
  }

  await expect(this.page.locator(".hk-share__value")).toContainText(created.code);
});

Then("no invitation exists for {string}", async function (householdAlias) {
  const householdId = await resolveHouseholdId(this, householdAlias);

  const [rows] = await this.db.execute(
    "SELECT id FROM invitation WHERE household_id = ?",
    [householdId]
  );

  expect(rows).toHaveLength(0);
});

Then("expired invitation {string} still exists in Homekeeper", async function (invitationAlias) {
  const invitation = this.getInvitation(invitationAlias);

  const [rows] = await this.db.execute(
    "SELECT id, code, expiration_dt FROM invitation WHERE code = ?",
    [invitation.code]
  );

  expect(rows).toHaveLength(1);
  expect(new Date(rows[0].expiration_dt).getTime()).toBeLessThanOrEqual(Date.now());
});
