/*
 * Compatibility facade for the audit service. The main backend intentionally has no database
 * access to the `audit` table; authenticated audit reads and writes are forwarded by the endpoint
 * layer to the isolated audit service.
 */
const auditService = require("../config").auditService;

async function auditRequest(req, path, options = {}) {
  if (process.env.AUDIT_SERVICE_STUB === "true") {
    const isWrite = options.method === "POST";
    const body = options.body ? JSON.parse(options.body) : {};
    req.auditLogged = isWrite;
    return {
      response: { status: isWrite ? 201 : 200, ok: true },
      payload: isWrite
        ? { ok: true, id: 1, ...body }
        : { ok: true, data: [], page: 1, limit: 20, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false }
    };
  }
  const authorization = req.headers.authorization;
  const response = await fetch(`${auditService.url}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": req.get("user-agent") || "homekeeper-backend",
      "X-Forwarded-For": req.ip || "",
      "X-Original-Method": req.method,
      "X-Original-Path": req.originalUrl,
      ...(authorization ? { Authorization: authorization } : {}),
      ...(req.get("x-request-id") ? { "X-Request-Id": req.get("x-request-id") } : {}),
      ...options.headers
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (options.method === "POST") req.auditLogged = true;
  return { response, payload };
}

module.exports = { auditRequest };
