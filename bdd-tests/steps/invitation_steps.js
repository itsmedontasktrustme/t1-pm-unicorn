const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");
const { parseAliases, resolveHouseholdId, apiRequest } = require("../support/helpers");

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

    await this.db.execute("DELETE FROM invitation WHERE code = ?", [invitation.code]);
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

When("{string} sets invitation count to {string}", async function (residentAlias, rawCount) {
  this.getAccount(residentAlias);
  const count = String(rawCount).trim();
  const select = this.page.locator("#invitation-count");
  await expect(select).toBeVisible();
  await select.selectOption(count);
});

When("{string} creates {string} invitations for {string} via API", async function (residentAlias, rawCount, householdAlias) {
  this.getAccount(residentAlias);
  const householdId = await resolveHouseholdId(this, householdAlias);
  await apiRequest(this, {
    method: "POST",
    path: `/api/households/${encodeURIComponent(householdId)}/invitation`,
    body: { count: Number(rawCount) }
  });
});

When("invitation {string} is concurrently used", async function (invitationAlias) {
  const invitation = this.getInvitation(invitationAlias);
  await this.db.execute(
    "UPDATE invitation SET used_dt = NOW() WHERE code = ?",
    [invitation.code]
  );
});

// --- Assertions ---

Then("invitation(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  const aliases = parseAliases(aliasesCsv);
  const codes = [];

  for (const invitationAlias of aliases) {
    const invitation = this.getInvitation(invitationAlias);
    const householdId = await resolveHouseholdId(this, invitation.householdAlias);

    const [rows] = await this.db.execute(
      "SELECT id, code, expiration_dt, used_by FROM invitation WHERE household_id = ? AND used_dt IS NULL AND superseded = 0 ORDER BY id DESC LIMIT 1",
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

  const latestCode = codes[codes.length - 1];
  await expect(this.page.locator(".hk-share__value", { hasText: latestCode })).toBeVisible();
});

Then("{string} active invitations exist for {string} in Homekeeper", async function (rawCount, householdAlias) {
  const expectedCount = Number(rawCount);
  const householdId = await resolveHouseholdId(this, householdAlias);

  const [rows] = await this.db.execute(
    `SELECT code, expiration_dt, used_dt, superseded
       FROM invitation
      WHERE household_id = ? AND used_dt IS NULL AND superseded = 0 AND expiration_dt > NOW()
      ORDER BY id DESC`,
    [householdId]
  );

  expect(rows).toHaveLength(expectedCount);
  const uniqueCodes = new Set(rows.map((r) => r.code));
  expect(uniqueCodes.size).toBe(expectedCount);
  for (const row of rows) {
    expect(row.code).toMatch(CODE_PATTERN);
  }

  const shareValues = this.page.locator(".hk-share__value");
  if ((await shareValues.count()) > 0) {
    await expect(shareValues).toHaveCount(expectedCount);
    for (const row of rows) {
      await expect(shareValues.filter({ hasText: row.code })).toHaveCount(1);
    }
  }
});

Then("active invitation list displays {string} codes for {string}", async function (rawCount, householdAlias) {
  const expectedCount = Number(rawCount);
  const householdId = await resolveHouseholdId(this, householdAlias);

  const [rows] = await this.db.execute(
    `SELECT code
       FROM invitation
      WHERE household_id = ? AND used_dt IS NULL AND superseded = 0 AND expiration_dt > NOW()
      ORDER BY id DESC`,
    [householdId]
  );

  expect(rows).toHaveLength(expectedCount);
  const listValues = this.page.locator(".hk-inv__value");
  await expect(listValues).toHaveCount(expectedCount);
  const displayed = (await listValues.allTextContents()).map((t) => t.trim());
  expect(displayed).toEqual(rows.map((r) => r.code));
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

  await expect(this.page.locator(".hk-share__value", { hasText: created.code })).toBeVisible();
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
