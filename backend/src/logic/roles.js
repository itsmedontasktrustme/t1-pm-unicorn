/*
 * US4 Managing roles (HK-52). Only the owner changes roles.
 * Actions: "grant-manager" | "remove-manager" | "hand-over-owner".
 * Rules: exactly one owner, the owner is always a manager (6a / 6b);
 * after a hand-over the previous owner stays a manager (BR-HH-34);
 * when the manager role is removed, the housemate's tasks are not affected (BR-HH-41).
 *
 * HK-284: granting a role the housemate already has or revoking one they do not have is rejected
 * (BR-HH-40) and nothing is audited. The owner's and the target's rows are locked and checked again
 * inside the transaction, so two hand-overs at the same time cannot leave two owners (BR-HH-30):
 * the second one waits, then finds that the caller is no longer the owner.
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
  alreadyHasRole: "This housemate already has this role",
  doesNotHaveRole: "This housemate does not have this role",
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
    // Lock the caller's owner role first: a concurrent hand-over waits here and then sees the change.
    const ownerRole = await trx("housemate_role")
      .where({ housemate_id: viewer.housemateId, role: "owner" })
      .forUpdate()
      .first();
    if (!ownerRole) {
      throw forbidden(MESSAGES.onlyOwner, "not-owner");
    }
    const housemate = await trx("housemate")
      .where({ id: target.housemateId, household_id: viewer.householdId })
      .forUpdate()
      .first();
    if (!housemate) {
      throw notFound(MESSAGES.memberNotFound);
    }
    const roles = (await trx("housemate_role").where({ housemate_id: target.housemateId }).select("role"))
      .map((row) => row.role);

    if (action === "grant-manager" && roles.includes("manager")) {
      throw conflict(MESSAGES.alreadyHasRole, "already-has-role");
    }
    if (action === "remove-manager" && !roles.includes("manager")) {
      throw conflict(MESSAGES.doesNotHaveRole, "does-not-have-role");
    }
    if (action === "hand-over-owner" && roles.includes("owner")) {
      throw conflict(MESSAGES.alreadyHasRole, "already-has-role");
    }

    const record = { entity: "housemate", actorId: residentId, householdId: viewer.householdId, operation: "update" };
    if (action === "grant-manager") {
      await trx("housemate_role").insert({ housemate_id: target.housemateId, role: "manager" });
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
