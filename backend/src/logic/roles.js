/*
 * US4 Managing roles (HK-52). Only the owner changes roles.
 * Actions: "grant-manager" | "remove-manager" | "hand-over-owner".
 * Rules: exactly one owner, the owner is always a manager (6a / 6b);
 * after a hand-over the previous owner stays a manager (BR-HH-34);
 * when the manager role is removed, the housemate's tasks are not affected (BR-HH-41).
 */
const database = require("../database");
const { audit } = require("./audit");
const { badRequest, conflict, forbidden, notFound } = require("./errors");
const { findMembership, requireMembership, lockResident, ownsHouseholdNamed } = require("./households");

const MESSAGES = {
  onlyOwner: "Only the owner can change roles.",
  ownerIsManager: "The owner must always be a manager",
  handOverFirst: "Hand over the owner role to another housemate first",
  memberNotFound: "Housemate not found.",
  duplicateHouseholdName: "The new owner already owns a household with this name",
  unknownAction: "Choose a role change: grant manager role, remove manager role or hand over owner role."
};

const ACTIONS = ["grant-manager", "remove-manager", "hand-over-owner"];

/** Audit descriptions per action (BR-AUD-02); the housemate is the record's entity. */
const AUDIT_TEXT = {
  "grant-manager": "Granted the manager role",
  "remove-manager": "Removed the manager role",
  "hand-over-owner": "Received the owner role (hand-over)"
};

async function addRole(trx, housemateId, role) {
  const exists = await trx("housemate_role").where({ housemate_id: housemateId, role }).first();
  if (!exists) {
    await trx("housemate_role").insert({ housemate_id: housemateId, role });
  }
}

async function changeRole(householdId, memberId, action, residentId) {
  const viewer = await requireMembership(householdId, residentId);
  if (!viewer.roles.includes("owner")) {
    throw forbidden(MESSAGES.onlyOwner, "not-owner");
  }
  if (!ACTIONS.includes(action)) {
    throw badRequest(MESSAGES.unknownAction);
  }

  const targetId = Number(memberId);
  const target = Number.isInteger(targetId) && targetId > 0 ? await findMembership(viewer.householdId, targetId) : null;
  if (!target) {
    throw notFound(MESSAGES.memberNotFound);
  }

  const isSelf = targetId === Number(residentId);
  if (isSelf && action === "remove-manager") {
    throw badRequest(MESSAGES.ownerIsManager, "owner-must-be-manager");
  }
  if (isSelf && action === "hand-over-owner") {
    throw badRequest(MESSAGES.handOverFirst, "hand-over-first");
  }

  await database.transaction(async (trx) => {
    const record = { entity: "housemate", actorId: residentId, householdId: viewer.householdId, operation: "update" };
    if (action === "grant-manager") {
      await addRole(trx, target.housemateId, "manager");
    } else if (action === "remove-manager") {
      await trx("housemate_role").where({ housemate_id: target.housemateId, role: "manager" }).delete();
    } else {
      await lockResident(trx, targetId);
      const household = await trx("household").where({ id: viewer.householdId }).first("name");
      if (await ownsHouseholdNamed(trx, targetId, household.name, viewer.householdId)) {
        throw conflict(MESSAGES.duplicateHouseholdName, "duplicate-household-name");
      }
      await trx("housemate_role").where({ housemate_id: viewer.housemateId, role: "owner" }).delete();
      await addRole(trx, target.housemateId, "owner");
      await addRole(trx, target.housemateId, "manager");
      // The previous owner loses the owner role and stays a manager (BR-HH-34).
      await audit(trx, { ...record, entityId: viewer.housemateId, action: "Handed over the owner role, stays a manager" });
    }
    await audit(trx, { ...record, entityId: target.housemateId, action: AUDIT_TEXT[action] });
  });
}

module.exports = { changeRole, MESSAGES, ACTIONS };
