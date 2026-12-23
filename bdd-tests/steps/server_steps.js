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

async function mockPostServerError(page, urlPattern) {
  await mockMethodServerError(page, "POST", urlPattern);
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

Given("backend returns server error when removing a housemate", async function () {
  await mockMethodServerError(this.page, "DELETE", "**/api/households/*/members/*");
});

Given("backend returns server error when leaving a household", async function () {
  await mockPostServerError(this.page, "**/api/households/*/leave");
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

Given("backend returns server error when loading household history", async function () {
  await this.page.route(/\/api\/households\/\d+\/history$/, async (route) => {
    if (route.request().method() === "GET") {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
});

Given("backend returns server error when loading personal history", async function () {
  await this.page.route("**/api/me/history", async (route) => {
    if (route.request().method() === "GET") {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
});

When("backend recovers", async function () {
  await this.page.unroute("**/api/me/households");
  await this.page.unroute("**/api/me/history");
  await this.page.unroute("**/api/households");
  await this.page.unroute(/\/api\/households\/\d+$/);
  await this.page.unroute(/\/api\/households\/\d+\/history$/);
  await this.page.unroute("**/api/households/*/invitation");
  await this.page.unroute("**/api/invitations/join");
  await this.page.unroute("**/api/households/*/members/*/role");
  await this.page.unroute("**/api/households/*/members/*");
  await this.page.unroute("**/api/households/*/leave");
});
