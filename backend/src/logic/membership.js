/*
 * HK-278 Leaving, removing a housemate, deleting a household and deleting the account
 * (Business Rules 1.5 / 1.6, BR-RES-08 … 12, US11, US12).
 *
 * Leaving and removing (BR-HH-50 … 59): the housemate row and its roles go, so the resident loses access
 * at once. Their TO DO tasks lose the assignee (BR-HH-54); their completion records stay, so DONE tasks
 * and cookies stay in the overview under their nickname (BR-HH-55) and come back when they join again
 * (BR-HH-59 — a new housemate row, without roles). The owner can neither leave nor be removed (BR-HH-52).
 *
 * Deleting a household (BR-HH-60 … 65): only the owner, after typing its name. Housemates, roles,
 * invitations and tasks go with it (foreign keys); audit and completion records stay (BR-AUD-07).
 *
 * Deleting the account (BR-RES-08 … 12): not possible while the resident owns a household with other
 * housemates (BR-RES-09). Households where they are the only housemate are deleted, the others are left.
 * The resident row stays for the history with the first name as the nickname (BR-RES-05 default); the
 * full name, e-mail and the Clerk user id go, so signing in again creates a new, empty account.
 *
 * Every change is one transaction together with its audit records (BR-AUD-01 / 05).
 */
const database = require("../database");
const { audit, quoted } = require("./audit");
const { badRequest, conflict, forbidden, notFound } = require("./errors");
const { requireMembership, rolesOf, MESSAGES: HOUSEHOLD_MESSAGES } = require("./households");

const MESSAGES = {
  ownerCannotLeave: "The owner cannot leave the household. Hand over the owner role or delete the household first",
  onlyOwnerRemoves: "Only the owner can remove a housemate",
  noLongerHousemate: "This resident is no longer a housemate of this household",
  onlyOwnerDeletes: "Only the owner can delete this household",
  nameMismatch: "The household name does not match",
  handOverFirst: "Hand over the owner role in your households first"
};

/** Housemate row of a resident in a household, locked for the transaction, with its roles; or null. */
async function lockHousemate(trx, householdId, residentId) {
  const row = await trx("housemate")
    .where({ household_id: householdId, resident_id: residentId })
    .forUpdate()
    .first();
  if (!row) {
    return null;
  }
  const roles = await trx("housemate_role").where({ housemate_id: row.id }).select("role");
  return { housemateId: row.id, residentId: Number(row.resident_id), nickname: row.nickname || "", roles: rolesOf(roles.map((item) => item.role)) };
}

/**
 * BR-HH-53 / 54: the resident is no longer a housemate; their TO DO tasks stay TO DO without an assignee.
 * Audit records go under the actor (the resident who left, or the owner who removed them).
 */
async function dropHousemate(trx, { householdId, housemate, actorId, action }) {
  const tasks = await trx("task")
    .where({ household_id: householdId, status: "todo", assignee_id: housemate.residentId })
    .select("id", "name");
  if (tasks.length > 0) {
    await trx("task")
      .whereIn("id", tasks.map((task) => task.id))
      .update({ assignee_id: null });
  }
  for (const task of tasks) {
    await audit(trx, {
      entity: "task",
      entityId: task.id,
      actorId,
      householdId,
      operation: "update",
      action: `Unassigned task ${quoted(task.name)} (the assignee is no longer a housemate)`
    });
  }
  await trx("housemate").where({ id: housemate.housemateId }).delete(); // roles go by the foreign key
  await audit(trx, { entity: "housemate", entityId: housemate.housemateId, actorId, householdId, operation: "delete", action });
}

/** BR-HH-51 / 52: a housemate who is not the owner leaves the household. */
async function leaveHousehold(householdId, residentId) {
  const { householdId: id } = await requireMembership(householdId, residentId);
  await database.transaction(async (trx) => {
    const me = await lockHousemate(trx, id, residentId);
    if (!me) {
      throw notFound(HOUSEHOLD_MESSAGES.notFound);
    }
    if (me.roles.includes("owner")) {
      throw conflict(MESSAGES.ownerCannotLeave, "owner-cannot-leave");
    }
    await dropHousemate(trx, { householdId: id, housemate: me, actorId: residentId, action: "Left the household" });
  });
}

/** BR-HH-50 / 52 / 57: the owner removes a housemate. */
async function removeHousemate(householdId, memberId, residentId) {
  const { householdId: id } = await requireMembership(householdId, residentId);
  const targetId = Number(memberId);
  await database.transaction(async (trx) => {
    const me = await lockHousemate(trx, id, residentId);
    if (!me || !me.roles.includes("owner")) {
      throw forbidden(MESSAGES.onlyOwnerRemoves, "not-owner");
    }
    if (targetId === Number(residentId)) {
      throw conflict(MESSAGES.ownerCannotLeave, "owner-cannot-leave");
    }
    const target = Number.isInteger(targetId) && targetId > 0 ? await lockHousemate(trx, id, targetId) : null;
    if (!target) {
      throw conflict(MESSAGES.noLongerHousemate, "not-housemate");
    }
    await dropHousemate(trx, { householdId: id, housemate: target, actorId: residentId, action: "Removed from the household by the owner" });
  });
}

/** Deletes a household with everything in it; audit records for the household and each housemate. */
async function eraseHousehold(trx, household, actorId) {
  const housemates = await trx("housemate").where({ household_id: household.id }).select("id");
  const tasks = await trx("task").where({ household_id: household.id }).count({ count: "id" }).first();
  for (const housemate of housemates) {
    await audit(trx, {
      entity: "housemate",
      entityId: housemate.id,
      actorId,
      householdId: household.id,
      operation: "delete",
      action: "Household deleted"
    });
  }
  await audit(trx, {
    entity: "household",
    entityId: household.id,
    actorId,
    householdId: household.id,
    operation: "delete",
    action: `Deleted household ${quoted(household.name)} with ${Number(tasks.count) || 0} tasks`
  });
  await trx("household").where({ id: household.id }).delete(); // housemates, roles, invitations, tasks
}

/** BR-HH-60 / 61: the owner deletes the household after typing its name. */
async function deleteHousehold(householdId, confirmName, residentId) {
  const { householdId: id } = await requireMembership(householdId, residentId);
  await database.transaction(async (trx) => {
    const household = await trx("household").where({ id }).forUpdate().first();
    const me = household ? await lockHousemate(trx, id, residentId) : null;
    if (!me) {
      throw notFound(HOUSEHOLD_MESSAGES.notFound);
    }
    if (!me.roles.includes("owner")) {
      throw forbidden(MESSAGES.onlyOwnerDeletes, "not-owner");
    }
    const typed = typeof confirmName === "string" ? confirmName.trim() : "";
    if (typed !== (me.nickname || household.name)) {
      throw badRequest(MESSAGES.nameMismatch, "name-mismatch", { name: MESSAGES.nameMismatch });
    }
    await eraseHousehold(trx, household, residentId);
  });
}

/**
 * What deleting the account does: households that block it (owner, other housemates — BR-RES-09),
 * households deleted with it (only housemate — BR-RES-10) and households the resident leaves (BR-RES-11).
 */
async function deletionPlan(db, residentId, { lock = false } = {}) {
  const mine = db("housemate as h")
    .join("household as hh", "hh.id", "h.household_id")
    .where({ "h.resident_id": residentId })
    .orderBy("h.create_dt")
    .select("hh.id", "hh.name", "h.nickname");
  const households = lock ? await mine.forUpdate() : await mine;
  const ids = households.map((household) => household.id);

  const counts = ids.length
    ? await db("housemate").whereIn("household_id", ids).groupBy("household_id").select("household_id").count({ count: "id" })
    : [];
  const owned = ids.length
    ? await db("housemate as h")
        .join("housemate_role as hr", "hr.housemate_id", "h.id")
        .where({ "h.resident_id": residentId, "hr.role": "owner" })
        .whereIn("h.household_id", ids)
        .select("h.household_id")
    : [];
  const membersOf = new Map(counts.map((row) => [String(row.household_id), Number(row.count)]));
  const ownerOf = new Set(owned.map((row) => String(row.household_id)));

  const plan = { blocking: [], deleted: [], left: [] };
  households.forEach((household) => {
    const key = String(household.id);
    const item = { id: key, name: household.nickname || household.name };
    if ((membersOf.get(key) || 0) <= 1) {
      plan.deleted.push(item);
    } else {
      plan.left.push(item);
      if (ownerOf.has(key)) {
        plan.blocking.push(item);
      }
    }
  });
  return plan;
}

/** BR-RES-08: preview shown before the resident confirms. */
async function accountDeletionPreview(residentId) {
  return deletionPlan(database, residentId);
}

/** First name as the nickname that stays in the history (BR-RES-05 default). */
function nicknameOf(name) {
  const first = String(name || "").trim().split(/\s+/)[0];
  return (first || "Resident").slice(0, 20);
}

/** BR-RES-08 … 12: deletes the account. */
async function deleteAccount(residentId) {
  await database.transaction(async (trx) => {
    const resident = await trx("resident").where({ id: residentId }).forUpdate().first();
    const plan = await deletionPlan(trx, residentId, { lock: true });
    if (plan.blocking.length > 0) {
      throw conflict(MESSAGES.handOverFirst, "owner-of-households");
    }
    for (const household of plan.deleted) {
      await eraseHousehold(trx, { id: Number(household.id), name: household.name }, residentId);
    }
    for (const household of plan.left) {
      const me = await lockHousemate(trx, Number(household.id), residentId);
      if (me) {
        await dropHousemate(trx, { householdId: Number(household.id), housemate: me, actorId: residentId, action: "Left the household (account deleted)" });
      }
    }
    await trx("resident")
      .where({ id: residentId })
      .update({ name: nicknameOf(resident.name), email: null, auth_user_id: null });
    await audit(trx, {
      entity: "resident",
      entityId: residentId,
      actorId: residentId,
      operation: "delete",
      action: "Deleted the account; name and e-mail removed, the nickname stays in the history"
    });
  });
}

module.exports = {
  MESSAGES,
  leaveHousehold,
  removeHousemate,
  deleteHousehold,
  accountDeletionPreview,
  deleteAccount,
  nicknameOf
};
