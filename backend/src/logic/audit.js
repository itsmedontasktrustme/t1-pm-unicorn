/*
 * Audit client for the isolated audit service. This backend never reads or writes an audit table.
 * The audit service verifies the same Clerk token and owns all audit persistence.
 */
const { AsyncLocalStorage } = require("async_hooks");
const { auditService } = require("../config");

const requestContext = new AsyncLocalStorage();
const ENTITIES = ["resident", "household", "housemate", "task", "invitation"];
const OPERATIONS = ["create", "update", "delete", "load"];
const ACTION_MAX = 255;

function quoted(value) {
  return `"${String(value ?? "").replace(/\s+/g, " ").trim()}"`;
}

function auditContext(req, _res, next) {
  return requestContext.run(req, next);
}

async function sendAudit({ action, component, details = {} }) {
  const req = requestContext.getStore();
  if (!req?.headers?.authorization) return;
  const response = await fetch(`${auditService.url}/api/audit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: req.headers.authorization,
      "User-Agent": req.get("user-agent") || "homekeeper-backend",
      "X-Forwarded-For": req.ip || "",
      "X-Original-Method": req.method,
      "X-Original-Path": req.originalUrl,
      ...(req.get("x-request-id") ? { "X-Request-Id": req.get("x-request-id") } : {})
    },
    body: JSON.stringify({ component, action, source: "backend", details })
  });
  if (!response.ok) {
    const payload = await response.text();
    throw new Error(`Audit service rejected ${action}: ${response.status} ${payload}`);
  }
  req.auditLogged = true;
}

async function audit(_trx, { entity, entityId, actorId, householdId = null, operation, action }) {
  if (!ENTITIES.includes(entity) || !OPERATIONS.includes(operation)) {
    throw new Error(`Unknown audit record: ${entity} ${operation}`);
  }
  const text = String(action || operation);
  await sendAudit({
    action: text.length > ACTION_MAX ? `${text.slice(0, ACTION_MAX - 1)}…` : text,
    component: entity,
    details: { entityId: Number(entityId), actorId, householdId, operation }
  }).catch((error) => console.error("[Audit] Unable to record domain action", error));
}

async function auditRequest(req) {
  if (req.auditLogged || req.method === "OPTIONS") return;
  try {
    await sendAudit({
      action: `${req.method} ${req.originalUrl}`,
      component: "http",
      details: { status: req.statusCode }
    });
  } catch (error) {
    console.error("[Audit] Unable to record request", error);
  }
}

module.exports = { audit, auditContext, auditRequest, quoted, ENTITIES, OPERATIONS, ACTION_MAX };
