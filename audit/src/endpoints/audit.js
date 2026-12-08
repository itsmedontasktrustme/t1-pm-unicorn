const { requireAuth } = require("../logic/auth");
const { hashSessionId, saveAuditRecord, fetchAuditRecords } = require("../logic/audit");

function clientIp(req) {
  const forwarded = req.get("x-forwarded-for");
  return forwarded ? forwarded.split(",")[0].trim() : req.ip || null;
}

function registerAuditEndpoint(app) {
  app.get("/api/audit", requireAuth, async function(req, res, next) {
    try {
      return res.status(200).json({ ok: true, ...await fetchAuditRecords(req.auth.userId, req.query.page, req.query.limit) });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/audit", requireAuth, async function(req, res, next) {
    try {
      const body = req.body || {};
      const action = typeof body.action === "string" ? body.action.trim() : "";
      const component = typeof body.component === "string" ? body.component.trim() : "";
      const payloadUserId = body.user_id === undefined || body.user_id === null ? null : String(body.user_id);

      if (!action || !component) {
        return res.status(400).json({ ok: false, code: "validationError", error: "component and action are required" });
      }
      if (payloadUserId && payloadUserId !== req.auth.userId) {
        return res.status(403).json({ ok: false, code: "forbidden", error: "Forbidden: the authenticated user must match the payload user_id" });
      }

      const insertedId = await saveAuditRecord({
        userId: req.auth.userId,
        sessionId: req.auth.sessionId || null,
        component,
        action,
        source: body.source,
        details: body.details,
        ipAddress: clientIp(req),
        userAgent: req.get("user-agent") || null,
        requestId: req.get("x-request-id") || null,
        method: req.get("x-original-method") || req.method,
        requestPath: req.get("x-original-path") || req.originalUrl
      });
      return res.status(201).json({
        ok: true,
        id: insertedId,
        userId: req.auth.userId,
        sessionId: hashSessionId(req.auth.sessionId),
        component,
        action,
        recordedAt: new Date().toISOString()
      });
    } catch (error) {
      if (error instanceof Error && /details/i.test(error.message)) {
        return res.status(400).json({ ok: false, code: "validationError", error: error.message });
      }
      return next(error);
    }
  });
}

module.exports = { registerAuditEndpoint };
