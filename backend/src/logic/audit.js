/*
 * System audit (HK-276, Business Rules 5, BR-AUD-01 … 07).
 *
 * Every successful create / update / delete of a resident, household, housemate, task or invitation
 * writes one record: entity, entity id, actor (the signed-in resident), household, operation, a short
 * description and the time. The backend writes it with the same transaction as the change, so either
 * both are saved or neither (only successful changes are recorded, BR-AUD-04). Consequences the system
 * does on its own are recorded under the resident who started the action (BR-AUD-05).
 *
 * There is no endpoint for audit records: clients cannot write, change or read them (BR-AUD-03 / 06);
 * the database refuses UPDATE and DELETE (migration 0006). Sign-in and sign-out are not audit records —
 * they stay in auth_log. The frontend activity log (logic/history.js, table `history`) is separate.
 */
const ENTITIES = ["resident", "household", "housemate", "task", "invitation"];
const OPERATIONS = ["create", "update", "delete"];
const ACTION_MAX = 255;

/** Quotes a user-entered name for the description, e.g. task "Clean the kitchen". */
function quoted(value) {
  return `"${String(value ?? "").replace(/\s+/g, " ").trim()}"`;
}

/**
 * Writes one audit record with the given transaction (trx), never on its own connection.
 * actorId = resident id from the verified token; householdId = null for a resident record.
 */
async function audit(trx, { entity, entityId, actorId, householdId = null, operation, action }) {
  if (!ENTITIES.includes(entity) || !OPERATIONS.includes(operation)) {
    throw new Error(`Unknown audit record: ${entity} ${operation}`);
  }
  const text = String(action || operation);
  await trx("audit_record").insert({
    entity,
    entity_id: Number(entityId),
    resident_id: actorId === null || actorId === undefined ? null : Number(actorId),
    household_id: householdId === null || householdId === undefined ? null : Number(householdId),
    operation,
    action: text.length > ACTION_MAX ? `${text.slice(0, ACTION_MAX - 1)}…` : text
  });
}

module.exports = { audit, quoted, ENTITIES, OPERATIONS, ACTION_MAX };
