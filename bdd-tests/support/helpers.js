const { expect } = require("@playwright/test");

function parseAliases(csv) {
  return String(csv || "")
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatLocalYmd(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function resolveResidentId(world, residentAlias) {
  if (!residentAlias) {
    return null;
  }
  const cached = world.residentIds.get(residentAlias);
  if (cached) {
    return cached;
  }
  const account = world.getAccount(residentAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM resident WHERE auth_user_id = ?",
    [account.sub]
  );
  expect(rows, `Resident "${residentAlias}" must exist`).toHaveLength(1);
  world.residentIds.set(residentAlias, rows[0].id);
  return rows[0].id;
}

async function resolveHouseholdId(world, householdAlias) {
  const cached = world.householdIds.get(householdAlias);
  if (cached) {
    return cached;
  }
  const household = world.getHousehold(householdAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1",
    [household.name]
  );
  expect(rows, `Household "${householdAlias}" must exist`).toHaveLength(1);
  world.householdIds.set(householdAlias, rows[0].id);
  return rows[0].id;
}

async function apiRequest(world, { method = "GET", path, body = undefined, auth = true }) {
  world.lastApiResponse = await world.page.evaluate(
    async ({ reqMethod, reqPath, reqBody, includeAuth }) => {
      const headers = {};
      if (includeAuth) {
        const raw = window.sessionStorage.getItem("homekeeper.e2e.auth");
        const token = raw ? JSON.parse(raw)?.token : null;
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      }
      if (reqBody !== undefined) {
        headers["Content-Type"] = "application/json";
      }
      const response = await fetch(reqPath, {
        method: reqMethod,
        headers,
        body: reqBody !== undefined ? JSON.stringify(reqBody) : undefined
      });
      let parsed = null;
      try {
        parsed = await response.json();
      } catch {
        parsed = null;
      }
      return { status: response.status, body: parsed };
    },
    { reqMethod: method, reqPath: path, reqBody: body, includeAuth: auth }
  );
  return world.lastApiResponse;
}

module.exports = {
  parseAliases,
  escapeRegex,
  formatLocalYmd,
  resolveResidentId,
  resolveHouseholdId,
  apiRequest
};
