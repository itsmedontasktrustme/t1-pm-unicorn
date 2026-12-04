/*
 * Invitations — Business Rules 1.3 (HK-273):
 * - only the owner generates a code (BR-INV-01); it is valid 7 days from its creation (BR-INV-03)
 * - a resident with a valid code becomes a housemate straight away, without approval (BR-INV-06)
 * - a code can be used once (BR-INV-07); a housemate cannot use their household's code (BR-INV-08)
 * - a household has at most one valid code: a new one replaces the previous one (BR-INV-10)
 * - codes are never edited or deleted: used, replaced and expired ones stay as records (BR-INV-12, 16)
 * Valid = the latest code of the household, not used and not expired.
 */
const crypto = require("crypto");
const database = require("../database");
const { audit } = require("./audit");
const { ApiError, conflict, forbidden, notFound } = require("./errors");
const { findMembership, requireMembership } = require("./households");

const VALID_DAYS = 7;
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

/** The latest invitation of a household (query builder, so it can run in a transaction). */
function latestInvitation(db, householdId) {
  return db("invitation").where({ household_id: householdId }).orderBy("id", "desc").first();
}

function isValid(row, latest, now = new Date()) {
  return Boolean(row) && !row.used_by && new Date(row.expiration_dt) > now && latest && latest.id === row.id;
}

/** BR-INV-04: the owner sees the valid invitation with its expiry date (null when there is none). */
async function getInvitationState(householdId, residentId) {
  const { householdId: id } = await requireOwner(householdId, residentId);
  const latest = await latestInvitation(database, id);
  return { invitation: isValid(latest, latest) ? toInvitation(latest) : null };
}

/** BR-INV-02 / 03 / 10: a new code, valid 7 days; it replaces the previous one, which stays as a record. */
async function createInvitation(householdId, residentId) {
  const { householdId: id } = await requireOwner(householdId, residentId);
  const expiration = new Date(Date.now() + VALID_DAYS * DAY_MS);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomCode();
    try {
      await database.transaction(async (trx) => {
        const [invitationId] = await trx("invitation").insert({
          household_id: id,
          code,
          created_by: residentId,
          expiration_dt: expiration
        });
        await audit(trx, {
          entity: "invitation",
          entityId: invitationId,
          actorId: residentId,
          householdId: id,
          operation: "create",
          action: `Created invitation code ${code}, valid ${VALID_DAYS} days`
        });
      });
      return { code, expiresAt: expiration.toISOString() };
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
  let query = db("invitation as i")
    .join("household as hh", "hh.id", "i.household_id")
    .leftJoin("resident as r", "r.id", "i.created_by")
    .where("i.code", normalizeCode(code))
    .select("i.*", "hh.name as household_name", "r.name as invited_by")
    .first();
  if (lock) {
    query = query.forUpdate();
  }
  const row = await query;
  const latest = row ? await latestInvitation(db, row.household_id) : null;
  if (!isValid(row, latest)) {
    throw notFound(MESSAGES.invalid, "invitation-invalid");
  }
  return row;
}

/** BR-INV-05: before joining, the household and the owner who created the invitation. */
async function previewInvitation(code) {
  const row = await findValidInvitation(database, code);
  const [{ count }] = await database("housemate")
    .where({ household_id: row.household_id, status: "member" })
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
    if (membership?.status === "member") {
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
    if (membership) {
      await trx("housemate").where({ id: housemateId }).update({ status: "member" });
    } else {
      [housemateId] = await trx("housemate").insert({ household_id: row.household_id, resident_id: residentId, status: "member" });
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
  createInvitation,
  previewInvitation,
  joinWithCode
};
