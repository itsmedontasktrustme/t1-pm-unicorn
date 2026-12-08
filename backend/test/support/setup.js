// Loaded by mocha before any test file (.mocharc.json), i.e. before src/config.js reads the env.
const { PUBLIC_KEY_PEM, AUTHORIZED_PARTY } = require("./tokens");

process.env.CLERK_JWT_KEY = PUBLIC_KEY_PEM;
process.env.CLERK_AUTHORIZED_PARTIES = AUTHORIZED_PARTY;
delete process.env.CLERK_SECRET_KEY;

// Backend unit/integration tests run without the separate audit container. Stub its HTTP boundary
// while the audit service tests cover token verification and persistence independently.
process.env.AUDIT_SERVICE_URL = "http://audit.test";
process.env.AUDIT_SERVICE_STUB = "true";
const realFetch = global.fetch;
global.fetch = async (input, options = {}) => {
  const url = String(input);
  if (url.startsWith("http://audit.test/api/audit")) {
    const method = options.method || "GET";
    const payload = method === "POST"
      ? { ok: true, id: 1, ...JSON.parse(options.body || "{}") }
      : { ok: true, data: [], page: 1, limit: 20, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false };
    return new Response(JSON.stringify(payload), {
      status: method === "POST" ? 201 : 200,
      headers: { "Content-Type": "application/json" }
    });
  }
  return realFetch(input, options);
};
