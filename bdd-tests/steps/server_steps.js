const { Given, When } = require("@cucumber/cucumber");

const SERVER_ERROR_BODY = JSON.stringify({
  ok: false,
  code: "server",
  error: "Internal server error"
});

async function mockPostServerError(page, urlPattern) {
  await page.route(urlPattern, async (route) => {
    if (route.request().method() === "POST") {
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

Given("backend returns server error for resident households", async function () {
  await this.page.route("**/api/me/households", (route) => route.abort("failed"));
});

Given("backend returns server error when creating a household", async function () {
  await mockPostServerError(this.page, "**/api/households");
});

Given("backend returns server error when creating an invitation", async function () {
  await mockPostServerError(this.page, "**/api/households/*/invitation");
});

Given("backend returns server error when joining a household", async function () {
  await mockPostServerError(this.page, "**/api/invitations/join");
});

Given("backend returns server error when changing a housemate role", async function () {
  await mockPostServerError(this.page, "**/api/households/*/members/*/role");
});

Given("backend returns server error when answering an invitee", async function () {
  await mockPostServerError(this.page, "**/api/households/*/invitees/*/*");
});

Given("backend returns server error when loading household details", async function () {
  await this.page.route(/\/api\/households\/\d+$/, async (route) => {
    if (route.request().method() === "GET") {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
});

When("backend recovers", async function () {
  await this.page.unroute("**/api/me/households");
  await this.page.unroute("**/api/households");
  await this.page.unroute(/\/api\/households\/\d+$/);
  await this.page.unroute("**/api/households/*/invitation");
  await this.page.unroute("**/api/invitations/join");
  await this.page.unroute("**/api/households/*/members/*/role");
  await this.page.unroute("**/api/households/*/invitees/*/*");
});
