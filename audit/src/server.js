const express = require("express");
const morgan = require("morgan");
const { isAuthConfigured } = require("./logic/auth");
const { registerAuditEndpoint } = require("./endpoints/audit");

const app = express();

app.set("trust proxy", "loopback, linklocal, uniquelocal");

if (!isAuthConfigured() && process.env.NODE_ENV !== "test") {
  console.warn("[Audit auth] CLERK_SECRET_KEY or CLERK_JWT_KEY is not set: audit submissions will fail with 401.");
}

app.use(express.json({ limit: "1mb" }));
app.use(morgan("common"));
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  return next();
});

app.get("/healthz", (req, res) => {
  res.status(200).json({ ok: true, service: "audit-backend" });
});

registerAuditEndpoint(app);

app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: "Not found",
    path: req.originalUrl
  });
});

app.use((err, req, res, _next) => {
  console.error("[Audit backend error]", err);

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ ok: false, code: "invalid", error: "The request is not valid JSON." });
  }

  const status = err.status || 500;
  return res.status(status).json({
    ok: false,
    error: "Internal server error",
    details: err.message || "Unknown error"
  });
});

module.exports = app;
