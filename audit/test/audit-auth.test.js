const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");

const keyPair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.CLERK_JWT_KEY = keyPair.publicKey.export({ type: "spki", format: "pem" }).toString();
process.env.CLERK_AUTHORIZED_PARTIES = "http://localhost";
process.env.NODE_ENV = "test";

function fakeDatabase() {
  return {
    insert: async () => [1],
    columnInfo: async () => ({})
  };
}

fakeDatabase.schema = {
  hasTable: async () => true,
  table: async () => {}
};
fakeDatabase.fn = { now: () => "CURRENT_TIMESTAMP" };

require.cache[require.resolve("../src/database")] = { exports: fakeDatabase };

const app = require("../src/server");

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function signToken(claims = {}, { key = keyPair.privateKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: "https://test.clerk.accounts.dev",
    azp: "http://localhost",
    sub: claims.sub || "user_123",
    sid: "sess_123",
    iat: now,
    nbf: now - 5,
    exp: now + 60,
    ...claims
  };
  const encodedHeader = base64url({ alg: "RS256", typ: "JWT", kid: "ins_test", cat: "cl_B7d4PD111AAA" });
  const encodedPayload = base64url(payload);
  const signature = crypto.sign("RSA-SHA256", Buffer.from(`${encodedHeader}.${encodedPayload}`), key).toString("base64url");
  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function makeRequest(token, body) {
  return fetch("http://127.0.0.1:8123/api/audit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(body)
  });
}

test("rejects audit submissions when payload user_id does not match verified token user", async () => {
  const token = signToken({ sub: "user_123" });
  const res = await makeRequest(token, {
    component: "task",
    action: "updated",
    user_id: "user_999",
    details: { taskId: 42 }
  });

  assert.equal(res.status, 403);
  const data = await res.json();
  assert.equal(data.code, "forbidden");
  assert.match(data.error, /must match/i);
});

test("accepts audit submissions when payload user_id matches verified token user", async () => {
  const token = signToken({ sub: "user_123" });
  const res = await makeRequest(token, {
    component: "task",
    action: "updated",
    user_id: "user_123",
    details: { taskId: 42 }
  });

  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.userId, "user_123");
  assert.equal(data.component, "task");
  assert.equal(data.action, "updated");
});

const server = app.listen(8123, () => {
  test.after(() => server.close());
});
