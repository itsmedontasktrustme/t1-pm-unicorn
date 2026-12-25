/*
 * Invitations — Business Rules 1.3 (HK-273):
 * - only the owner generates a code (BR-INV-01); it is valid 7 days from its creation (BR-INV-03)
 * - a resident with a valid code becomes a housemate straight away, without approval (BR-INV-06)
 * - a code can be used once (BR-INV-07); a housemate cannot use their household's code (BR-INV-08)
 * - HK-293: invitations are independent; codes replaced before the upgrade stay invalid.
 */
const crypto = require("crypto");
const database = require("../database");
const { audit } = require("./audit");
const { ApiError, badRequest, conflict, forbidden, notFound } = require("./errors");
const { findMembership, requireMembership } = require("./households");

const VALID_DAYS = 7;
const MAX_BATCH = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const MESSAGES = {
  onlyOwner: "Only the owner can invite residents to this household",
  invalid: "This invitation is invalid or has expired. Ask the owner for a new one.",
  alreadyHousemate: "You are already a housemate of this household"
};

function randomCode() {
  const pick = (length) => Array.from({ length }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join("");
  return `HK-${pick(4)}-${pick(2)}`;
}

/** "hk-7k2m-5p", " HK7K2M5P " → "HK-7K2M-5P". */
function normalizeCode(code) {
  const raw = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = raw.startsWith("HK") ? raw.slice(2) : raw;
  return body.length === 6 ? `HK-${body.slice(0, 4)}-${body.slice(4)}` : String(code || "").trim().toUpperCase();
}

async function requireOwner(householdId, residentId) {
  const membership = await requireMembership(householdId, residentId);
  if (!membership.roles.includes("owner")) {
    throw forbidden(MESSAGES.onlyOwner, "not-owner");
  }
  return membership;
}

const toInvitation = (row) => ({ code: row.code, expiresAt: new Date(row.expiration_dt).toISOString() });


function activeInvitations(db) {
  return db("invitation as i")
    .where("i.superseded", false)
    .whereNull("i.used_by")
    .whereNull("i.used_dt") // used_by is cleared when a resident deletes their account
    .where("i.expiration_dt", ">", new Date());
}

// Keep the singular field for clients that display only one code.
function invitationState(invitations) {
  return { invitations, invitation: invitations[0] || null };
}

async function getInvitationState(householdId, residentId) {
  const { householdId: id } = await requireOwner(householdId, residentId);
  const rows = await activeInvitations(database).where("i.household_id", id).orderBy("i.id", "desc");
  return invitationState(rows.map(toInvitation));
}

async function createInvitations(householdId, residentId, count = 1) {
  const { householdId: id } = await requireOwner(householdId, residentId);
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) {
    throw badRequest(`Choose between 1 and ${MAX_BATCH} invitations.`);
  }
  const expiration = new Date(Date.now() + VALID_DAYS * DAY_MS);
  return database.transaction(async (trx) => {
    const created = [];
    for (let n = 0; n < count; n += 1) {
      created.push(await insertInvitation(trx, id, residentId, expiration));
    }
    for (const { invitationId, code } of created) {
      await audit(trx, {
        entity: "invitation",
        entityId: invitationId,
        actorId: residentId,
        householdId: id,
        operation: "create",
        action: `Created invitation code ${code}, valid ${VALID_DAYS} days`
      });
    }
    return invitationState(created.reverse().map(({ code }) => ({ code, expiresAt: expiration.toISOString() })));
  });
}

async function insertInvitation(trx, id, residentId, expiration) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomCode();
    try {
      const [invitationId] = await trx("invitation").insert({
        household_id: id,
        code,
        created_by: residentId,
        expiration_dt: expiration
      });
      return { invitationId, code };
    } catch (error) {
      if (error?.code !== "ER_DUP_ENTRY") {
        throw error;
      }
    }
  }
  throw new ApiError(500, "server", "Could not create a unique invitation code.");
}

/** A valid invitation by its code, with the household and who created it; otherwise BR-INV-06. */
async function findValidInvitation(db, code, { lock = false } = {}) {
  let query = activeInvitations(db)
    .join("household as hh", "hh.id", "i.household_id")
    .leftJoin("resident as r", "r.id", "i.created_by")
    .where("i.code", normalizeCode(code))
    .select("i.*", "hh.name as household_name", "r.nickname as invited_by")
    .first();
  if (lock) {
    query = query.forUpdate();
  }
  const row = await query;
  if (!row) {
    throw notFound(MESSAGES.invalid, "invitation-invalid");
  }
  return row;
}

/** BR-INV-05: before joining, the household and the owner who created the invitation. */
async function previewInvitation(code) {
  const row = await findValidInvitation(database, code);
  const [{ count }] = await database("housemate")
    .where({ household_id: row.household_id })
    .count({ count: "*" });
  return {
    code: row.code,
    householdId: String(row.household_id),
    householdName: row.household_name,
    invitedBy: row.invited_by || "the owner",
    memberCount: Number(count),
    expiresAt: new Date(row.expiration_dt).toISOString()
  };
}

/**
 * BR-INV-06 / 07 / 08: join with a valid code. Using the code and becoming a housemate happen in one
 * transaction with the invitation row locked, so two residents cannot both use the same code.
 * A resident who left earlier joins again as a regular housemate without roles (BR-HH-59).
 */
async function joinWithCode(code, residentId) {

  return database.transaction(async (trx) => {
    const row = await findValidInvitation(trx, code, { lock: true });
    const membership = await findMembership(row.household_id, residentId);
    if (membership) {
      throw conflict(MESSAGES.alreadyHousemate, "already-housemate");
    }

    const used = await trx("invitation")
      .where({ id: row.id })
      .whereNull("used_by")
      .update({ used_by: residentId, used_dt: new Date() });
    if (used === 0) {
      throw notFound(MESSAGES.invalid, "invitation-invalid");
    }

    let housemateId = membership?.housemateId;
    if (!membership) {
      [housemateId] = await trx("housemate").insert({ household_id: row.household_id, resident_id: residentId });
    }

    const record = { actorId: residentId, householdId: row.household_id };
    await audit(trx, { ...record, entity: "invitation", entityId: row.id, operation: "update", action: `Used invitation code ${row.code}` });
    await audit(trx, {
      ...record,
      entity: "housemate",
      entityId: housemateId,
      operation: membership ? "update" : "create",
      action: membership ? "Joined again with an invitation code" : "Joined with an invitation code"
    });
    return { id: String(row.household_id), name: row.household_name };
  });

}

module.exports = {
  MESSAGES,
  VALID_DAYS,
  normalizeCode,
  getInvitationState,
  createInvitations,
  previewInvitation,
  joinWithCode
};
