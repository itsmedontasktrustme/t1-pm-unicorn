const crypto = require("crypto");
const database = require("../database");

function hashSessionId(sessionId) {
  if (sessionId === null || sessionId === undefined || sessionId === "") return null;
  const value = String(sessionId);
  return /^[a-f0-9]{64}$/i.test(value) ? value : crypto.createHash("sha256").update(value).digest("hex");
}

function normalizeAndValidateDetails(details) {
  if (details === undefined) return {};
  if (details === null) return null;
  if (typeof details !== "object" || details instanceof Date) {
    throw new Error("details must be a JSON object or array");
  }
  return details;
}

function stringifyDetails(details) {
  try {
    return JSON.stringify(normalizeAndValidateDetails(details));
  } catch (error) {
    if (error.message === "details must be a JSON object or array") throw error;
    throw new Error("details contains values that cannot be serialized to JSON");
  }
}

async function saveAuditRecord({ userId, sessionId, component, action, source, details, ipAddress, userAgent, requestId, method, requestPath }) {
  const record = {
    user_id: userId,
    session_id: hashSessionId(sessionId),
    component,
    action,
    source: typeof source === "string" && source.trim() ? source.trim().slice(0, 80) : "unknown",
    details: stringifyDetails(details),
    ip_address: ipAddress ? String(ipAddress).slice(0, 64) : null,
    user_agent: userAgent ? String(userAgent).slice(0, 512) : null,
    request_id: requestId ? String(requestId).slice(0, 100) : null,
    method: method ? String(method).slice(0, 16) : null,
    request_path: requestPath ? String(requestPath) : null
  };
  const [insertedId] = await database("audit").insert(record);
  return insertedId;
}

async function fetchAuditRecords(userId, page = 1, limit = 20) {
  const normalizedPage = Math.max(1, Number(page) || 1);
  const normalizedLimit = Math.min(20, Math.max(1, Number(limit) || 20));
  const query = database("audit").where({ user_id: String(userId) });
  const [countRow, rows] = await Promise.all([
    query.clone().count({ count: "*" }).first(),
    query.clone().select("id", "component", "user_id", "action", "source", "details", "ip_address", "user_agent", "request_id", "method", "request_path", "create_dt")
      .orderBy("create_dt", "desc").orderBy("id", "desc").limit(normalizedLimit).offset((normalizedPage - 1) * normalizedLimit)
  ]);
  const total = Number(countRow?.count || 0);
  const totalPages = Math.max(1, Math.ceil(total / normalizedLimit));
  return {
    data: rows.map((row) => ({
      id: row.id,
      component: row.component,
      userId: row.user_id,
      action: row.action,
      source: row.source,
      details: row.details,
      ipAddress: row.ip_address,
      userAgent: row.user_agent,
      requestId: row.request_id,
      method: row.method,
      requestPath: row.request_path,
      createdAt: row.create_dt
    })),
    page: normalizedPage,
    limit: normalizedLimit,
    total,
    totalPages,
    hasNextPage: normalizedPage < totalPages,
    hasPreviousPage: normalizedPage > 1
  };
}

module.exports = { hashSessionId, normalizeAndValidateDetails, stringifyDetails, saveAuditRecord, fetchAuditRecords };
