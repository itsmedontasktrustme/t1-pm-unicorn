const { auditRequest } = require("../logic/history");
const { requireAuth, requireSelf } = require("../logic/auth");

function registerHistoryActionEndpoint(app) {
  app.get("/api/history/action/:userId", requireAuth, requireSelf("userId"), async function(req, res, next) {
    try {
      const query = new URLSearchParams();
      if (req.query.page !== undefined) query.set("page", req.query.page);
      if (req.query.limit !== undefined) query.set("limit", req.query.limit);
      const suffix = query.size ? `?${query}` : "";
      const { response, payload } = await auditRequest(req, `/api/audit${suffix}`);
      return res.status(response.status).json(payload);
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/history/action", requireAuth, async function(req, res, next) {
    try {
      const body = req.body || {};
      const submittedUserId = body.user?.id || body.user?.userId || null;
      if (submittedUserId && String(submittedUserId) !== req.auth.userId) {
        return res.status(403).json({ ok: false, code: "forbidden", error: "Forbidden: history records can only be stored for the authenticated user" });
      }
      const { response, payload } = await auditRequest(req, "/api/audit", {
        method: "POST",
        body: JSON.stringify({
          component: body.component,
          action: body.action,
          user_id: req.auth.userId,
          source: "web-app",
          details: body.details || { submittedUser: body.user?.id || body.user?.userId || null }
        })
      });
      if (!response.ok) return res.status(response.status).json(payload);
      return res.status(200).json({
        ok: true,
        persisted: true,
        ...payload,
        message: `User: ${body.user?.fullName || body.user?.firstName || body.user?.name || req.auth.userId}, ID: ${req.auth.userId}, performed action: ${body.action} on Component: ${body.component}`
      });
    } catch (error) {
      return next(error);
    }
  });
}

module.exports = { registerHistoryActionEndpoint };
