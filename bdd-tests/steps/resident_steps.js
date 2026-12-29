const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");
const { parseAliases } = require("../support/helpers");

const LOGGED_SESSION_KEY = "homekeeper.auth.loggedSignInSession";

async function signInWithGoogle(world, alias) {
  const account = world.getAccount(alias);

  if (!world.page.url().includes("/sign-in")) {
    await world.page.goto(`${world.baseUrl}/sign-in`);
  }
  await expect(world.page.getByRole("heading", { name: "Sign in to HomeKeeper" })).toBeVisible();

  await world.selectOidcAccount({
    ...account,
    createdAt: account.residentExists === false ? new Date().toISOString() : "2000-01-01T00:00:00.000Z"
  });

  const meResponsePromise = world.page.waitForResponse(
    (response) => response.url().endsWith("/api/me") &&
      response.request().method() === "POST" && response.ok()
  );

  await world.page.getByRole("button", { name: /Continue with Google/i }).click({ noWaitAfter: true });
  await meResponsePromise;
  await expect(world.page).toHaveURL(/\/welcome$/);

  world.currentAccount = account;
  world.currentSessionId = await world.page.evaluate(
    () => JSON.parse(window.sessionStorage.getItem("homekeeper.e2e.auth"))?.sessionId || null
  );
}

// --- Background ---

Given("the following Google accounts:", function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const slug = alias.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const name = (row.name || "").trim();
    const rawNickname = (row.nickname || row.target || "").trim();
    const nickname = rawNickname || name.split(/\s+/)[0] || "";
    this.accounts.set(alias, {
      alias,
      sub: `oidc_${slug}`,
      name,
      nickname,
      hasExplicitNickname: Boolean(rawNickname),
      target: nickname,
      alternativeName: (row["alternative name"] || "").trim(),
      email: (row.email || "").trim()
    });
  }
});

Given("user is on the sign-in page", async function () {
  await this.page.goto(`${this.baseUrl}/sign-in`);
  await expect(this.page.getByRole("heading", { name: "Sign in to HomeKeeper" })).toBeVisible();
});

// --- Scenario: New resident signs into Homekeeper for the first time ---

Given("resident(s) {string} do(es) not exist", async function (aliasesCsv) {
  for (const alias of parseAliases(aliasesCsv)) {
    const account = this.getAccount(alias);
    account.residentExists = false;
    this.currentAccount = account;
    await this.db.execute(
      "DELETE FROM resident WHERE auth_user_id = ? OR email = ?",
      [account.sub, account.email]
    );
  }
});

Given("resident(s) {string} exist(s)", async function (aliasesCsv) {
  for (const alias of parseAliases(aliasesCsv)) {
    const account = this.getAccount(alias);
    account.residentExists = true;
    this.currentAccount = account;
    const dbName = account.name || account.alternativeName;
    const dbNickname = account.nickname || dbName.split(/\s+/)[0] || "Resident";
    await this.db.execute(
      `INSERT INTO resident (auth_user_id, name, nickname, email)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), nickname = VALUES(nickname), email = VALUES(email)`,
      [account.sub, dbName, dbNickname, account.email]
    );

    const [rows] = await this.db.execute(
      "SELECT id FROM resident WHERE auth_user_id = ?",
      [account.sub]
    );
    await this.db.execute("DELETE FROM housemate WHERE resident_id = ?", [rows[0].id]);
    this.residentIds.set(alias, rows[0].id);
  }
});

Given("Google profile for {string} has updated name {string}", function (alias, updatedName) {
  const account = this.getAccount(alias);
  account.name = this.resolvePlaceholders(updatedName);
});

Given("Google profile for {string} has updated email {string}", function (alias, updatedEmail) {
  const account = this.getAccount(alias);
  account.email = this.resolvePlaceholders(updatedEmail);
});

Given("Google OAuth provider is unavailable", async function () {
  await this.page.route("**/oidc/test/token", (route) => route.abort("failed"));
});

Given("the resident's session token is expired or invalid", async function () {
  await this.page.route("**/api/**", async (route) => {
    const headers = {
      ...route.request().headers(),
      authorization: "Bearer invalid.expired.token"
    };
    await route.continue({ headers });
  });
});

Given("{string} is signed in", async function (alias) {
  if (!this.page.url().includes("/sign-in")) {
    await this.page.goto(`${this.baseUrl}/sign-in`);
  }
  await signInWithGoogle(this, alias);
  await expect(this.page).toHaveURL(/\/(welcome|home)/);
});

When("{string} signs in with Google", async function (alias) {
  await signInWithGoogle(this, alias);
});

When("{string} cancels signing in with Google", async function (alias) {
  const account = this.getAccount(alias);
  this.currentAccount = account;

  await this.page.route("**/oidc/test/token", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cancelled: true })
    })
  );

  await this.page.getByRole("button", { name: /Continue with Google/i }).click();
  await expect(this.page).toHaveURL(/\/sign-in\?status=cancelled/);
});

When("{string} signs out", async function (alias) {
  const account = this.getAccount(alias);
  this.currentAccount = account;

  if (!this.page.url().includes("/profile")) {
    await this.page.goto(`${this.baseUrl}/profile`);
  }

  const signOutLogPromise = this.page.waitForResponse(
    (res) => res.url().includes("/api/auth/sign-out") && res.request().method() === "POST"
  );

  await this.page.getByRole("button", { name: "Sign out" }).click();

  const signOutLogResponse = await signOutLogPromise;
  expect(signOutLogResponse.status()).toBe(200);
  await expect(this.page).toHaveURL(/\/sign-in(\?.*)?$/);
});

When("{string} signs out from the current page", async function (alias) {
  const account = this.getAccount(alias);
  this.currentAccount = account;

  const signOutLogPromise = this.page.waitForResponse(
    (res) => res.url().includes("/api/auth/sign-out") && res.request().method() === "POST"
  );

  await this.page.getByRole("button", { name: "Sign out" }).click();

  const signOutLogResponse = await signOutLogPromise;
  expect(signOutLogResponse.status()).toBe(200);
  await expect(this.page).toHaveURL(/\/sign-in(\?.*)?$/);
});

When("user navigates to the sign-in page", async function () {
  await this.page.goto(`${this.baseUrl}/sign-in`);
});

When("{string} sets resident attribute {string} value to {string}", async function (residentAlias, attribute, rawValue) {
  this.getAccount(residentAlias);
  const value = this.resolvePlaceholders(rawValue);

  switch (attribute.trim().toLowerCase()) {
    case "nickname": {
      const input = this.page.locator("#nickname");
      await expect(input).toBeVisible();
      await input.fill(value);
      break;
    }
    default:
      throw new Error(`Unknown resident attribute "${attribute}". Supported: nickname.`);
  }
});

Then("{string} page is displayed for resident {string}", async function (pageName, alias) {
  const account = this.getAccount(alias);
  const expectedName = account.name || account.alternativeName;

  switch (pageName) {
    case "welcome":
      await expect(this.page).toHaveURL(/\/welcome(\?.*)?$/);
      await expect(this.page.locator(".hk-profile-card__name")).toHaveText(expectedName);
      await expect(this.page.locator(".hk-profile-card__email")).toHaveText(account.email);
      break;
    case "profile":
      await expect(this.page).toHaveURL(/\/profile(\?.*)?$/);
      await expect(this.page.locator("#profile-name")).toHaveText(expectedName);
      break;
    case "home":
      await expect(this.page).toHaveURL(/\/home(\?.*)?$/);
      break;
    default:
      throw new Error(`Unknown page "${pageName}". Supported pages: welcome, profile, home.`);
  }
});

Then("resident(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  for (const alias of parseAliases(aliasesCsv)) {
    const account = this.getAccount(alias);
    const expectedName = account.name || account.alternativeName;

    let matchedRow = null;
    await expect
      .poll(async () => {
        const [rows] = await this.db.execute(
          "SELECT id, auth_user_id, name, nickname, email FROM resident WHERE auth_user_id = ? OR email = ?",
          [account.sub, account.email]
        );
        if (rows.length !== 1) return false;
        matchedRow = rows[0];
        if (matchedRow.name !== expectedName || matchedRow.email !== account.email) {
          return false;
        }
        if (account.hasExplicitNickname && matchedRow.nickname !== account.nickname) {
          return false;
        }
        return true;
      })
      .toBe(true);

    expect(matchedRow.name).toBe(expectedName);
    expect(matchedRow.email).toBe(account.email);
    if (account.hasExplicitNickname) {
      expect(matchedRow.nickname).toBe(account.nickname);
    }
  }
});

Then("resident(s) {string} do(es) not exist in Homekeeper", async function (aliasesCsv) {
  for (const alias of parseAliases(aliasesCsv)) {
    const account = this.getAccount(alias);

    const [rows] = await this.db.execute(
      "SELECT id FROM resident WHERE auth_user_id = ? OR email = ?",
      [account.sub, account.email]
    );

    expect(rows).toHaveLength(0);
  }
});

Then("exactly one {string} event is recorded for the current session", async function (event) {
  if (!["sign-in", "sign-out"].includes(event)) {
    throw new Error(`Unknown auth event "${event}". Expected "sign-in" or "sign-out".`);
  }

  const loggedSessionId = await this.page.evaluate(
    (key) => window.localStorage.getItem(key),
    LOGGED_SESSION_KEY
  );
  const sessionId = this.currentSessionId || loggedSessionId;

  expect(sessionId, "Expected an active sessionId to be recorded").toBeTruthy();
  if (event === "sign-in") {
    expect(loggedSessionId).toBe(sessionId);
  } else if (event === "sign-out") {
    expect(loggedSessionId).toBeNull();
  }

  const [authLogRows] = await this.db.execute(
    "SELECT id, user_id, session_id, event FROM auth_log WHERE session_id = ? AND event = ?",
    [sessionId, event]
  );

  expect(authLogRows).toHaveLength(1);
  if (this.currentAccount) {
    expect(authLogRows[0].user_id).toBe(this.currentAccount.sub);
  }
});

Then("resident {string} keeps the same resident ID", async function (alias) {
  const account = this.getAccount(alias);
  const previousId = this.residentIds.get(alias);

  expect(previousId, `No initial resident ID stored for "${alias}"`).toBeDefined();

  const [rows] = await this.db.execute(
    "SELECT id FROM resident WHERE auth_user_id = ?",
    [account.sub]
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].id).toBe(previousId);
});

Then("resident {string} gets a new resident ID", async function (alias) {
  const account = this.getAccount(alias);
  const previousId = this.residentIds.get(alias);

  expect(previousId, `No initial resident ID stored for "${alias}"`).toBeDefined();

  const [rows] = await this.db.execute(
    "SELECT id FROM resident WHERE auth_user_id = ?",
    [account.sub]
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].id).not.toBe(previousId);
  this.residentIds.set(alias, rows[0].id);
});

Then("no duplicate resident record is created", async function () {
  expect(this.currentAccount, "Expected a signed-in account in current scenario").toBeTruthy();

  const [rows] = await this.db.execute(
    "SELECT id FROM resident WHERE auth_user_id = ? OR email = ?",
    [this.currentAccount.sub, this.currentAccount.email]
  );

  expect(rows).toHaveLength(1);
});

Then("resident {string} is anonymized in Homekeeper", async function (alias) {
  const account = this.getAccount(alias);
  const residentId = this.residentIds.get(alias);
  expect(residentId, `No stored resident ID for "${alias}"`).toBeTruthy();

  const [rows] = await this.db.execute(
    "SELECT id, auth_user_id, name, nickname, email FROM resident WHERE id = ?",
    [residentId]
  );

  expect(rows).toHaveLength(1);
  expect(rows[0].auth_user_id).toBeNull();
  expect(rows[0].email).toBeNull();
  expect(rows[0].name).toBeNull();
  expect(rows[0].nickname).toBe(account.nickname || (account.name || account.alternativeName).split(/\s+/)[0]);
});