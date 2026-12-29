const { Given, When } = require("@cucumber/cucumber");

const SERVER_ERROR_BODY = JSON.stringify({
  ok: false,
  code: "server"
});

async function mockMethodServerError(page, method, urlPattern) {
  await page.route(urlPattern, async (route) => {
    if (route.request().method() === method) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: SERVER_ERROR_BODY
      });
      return;
    }
    await route.continue();
  });
}

async function mockGetNetworkError(page, urlPattern) {
  await page.route(urlPattern, async (route) => {
    if (route.request().method() === "GET") {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
}

async function mockPostServerError(page, urlPattern) {
  await mockMethodServerError(page, "POST", urlPattern);
}

// --- Network failure mocks (GET) ---

Given("backend is unreachable for resident households", async function () {
  await mockGetNetworkError(this.page, "**/api/me/households");
});

Given("backend is unreachable when loading household details", async function () {
  await mockGetNetworkError(this.page, /\/api\/households\/\d+$/);
});

Given("backend is unreachable when loading household history", async function () {
  await mockGetNetworkError(this.page, /\/api\/households\/\d+\/history$/);
});

Given("backend is unreachable when loading personal history", async function () {
  await mockGetNetworkError(this.page, "**/api/me/history");
});

Given("backend is unreachable when loading tasks", async function () {
  await mockGetNetworkError(this.page, /\/api\/households\/\d+\/tasks$/);
});

// --- HTTP 500 server error mocks ---

Given("backend returns server error for resident households", async function () {
  await mockMethodServerError(this.page, "GET", "**/api/me/households");
});

Given("backend returns server error when creating a household", async function () {
  await mockPostServerError(this.page, "**/api/households");
});

Given("backend returns server error when renaming a household", async function () {
  await mockMethodServerError(this.page, "PATCH", /\/api\/households\/\d+$/);
});

Given("backend returns server error when creating an invitation", async function () {
  await mockPostServerError(this.page, "**/api/households/*/invitation");
});

Given("backend returns server error when checking an invitation code", async function () {
  await mockMethodServerError(this.page, "GET", "**/api/invitations/*");
});

Given("backend returns server error when joining a household", async function () {
  await mockPostServerError(this.page, "**/api/invitations/join");
});

Given("backend returns server error when changing a housemate role", async function () {
  await mockPostServerError(this.page, "**/api/households/*/members/*/role");
});

Given("backend returns server error when removing a housemate", async function () {
  await mockMethodServerError(this.page, "DELETE", "**/api/households/*/members/*");
});

Given("backend returns server error when leaving a household", async function () {
  await mockPostServerError(this.page, "**/api/households/*/leave");
});

Given("backend returns server error when loading household details", async function () {
  await mockMethodServerError(this.page, "GET", /\/api\/households\/\d+$/);
});

Given("backend returns server error when loading housemate profile", async function () {
  await mockMethodServerError(this.page, "GET", /\/api\/households\/\d+\/members\/\d+$/);
});

Given("backend returns server error when loading household history", async function () {
  await mockMethodServerError(this.page, "GET", /\/api\/households\/\d+\/history$/);
});

Given("backend returns server error when loading personal history", async function () {
  await mockMethodServerError(this.page, "GET", "**/api/me/history");
});

Given("backend returns server error when loading tasks", async function () {
  await mockMethodServerError(this.page, "GET", /\/api\/households\/\d+\/tasks$/);
});

Given("backend returns server error when saving a task", async function () {
  await this.page.route(/\/api\/households\/\d+\/tasks(\/\d+)?$/, async (route) => {
    const method = route.request().method();
    if (method === "POST" || method === "PATCH") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: SERVER_ERROR_BODY
      });
      return;
    }
    await route.continue();
  });
});

Given("backend returns server error when updating resident nickname", async function () {
  await mockMethodServerError(this.page, "PATCH", /\/api\/me$/);
});

Given("backend returns empty audit history", async function () {
  await this.page.route("**/api/history/action/*", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: [],
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false
        })
      });
      return;
    }
    await route.continue();
  });
});

Given("backend returns server error when loading audit history", async function () {
  await this.page.route("**/api/history/action/*", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, error: "Unable to load audit history." })
      });
      return;
    }
    await route.continue();
  });
});

Given("backend returns server error when deleting a household", async function () {
  await mockMethodServerError(this.page, "DELETE", /\/api\/households\/\d+$/);
});

Given("backend returns server error when deleting account", async function () {
  await mockMethodServerError(this.page, "DELETE", /\/api\/me$/);
});

When("backend recovers", async function () {
  await this.page.unroute("**/api/me/households");
  await this.page.unroute("**/api/me/history");
  await this.page.unroute(/\/api\/me$/);
  await this.page.unroute("**/api/households");
  await this.page.unroute(/\/api\/households\/\d+$/);
  await this.page.unroute(/\/api\/households\/\d+\/history$/);
  await this.page.unroute(/\/api\/households\/\d+\/tasks$/);
  await this.page.unroute(/\/api\/households\/\d+\/tasks(\/\d+)?$/);
  await this.page.unroute(/\/api\/households\/\d+\/members\/\d+$/);
  await this.page.unroute("**/api/history/action/*");
  await this.page.unroute("**/api/households/*/invitation");
  await this.page.unroute("**/api/invitations/*");
  await this.page.unroute("**/api/invitations/join");
  await this.page.unroute("**/api/households/*/members/*/role");
  await this.page.unroute("**/api/households/*/members/*");
  await this.page.unroute("**/api/households/*/leave");
});
