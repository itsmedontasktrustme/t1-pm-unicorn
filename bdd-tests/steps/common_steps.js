const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

Given("the following constants:", function (dataTable) {
  for (const row of dataTable.hashes()) {
    this.constants.set(row.name.trim(), row.value.trim());
  }
});

When("reloads the page", async function () {
  await this.page.reload({ waitUntil: "networkidle" });
});

async function getActiveScope(page) {
  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
  if ((await dialog.count()) > 0 && (await dialog.first().isVisible())) {
    return dialog.last();
  }
  return page;
}

When("{string} clicks {string}", async function (alias, label) {
  this.getAccount(alias);
  const resolved = this.resolvePlaceholders(label);
  const scope = await getActiveScope(this.page);
  await scope
    .getByRole("button", { name: resolved })
    .or(scope.getByRole("link", { name: resolved }))
    .click();
});

When("{string} clicks {string} for resident {string}", async function (actorAlias, label, targetAlias) {
  this.getAccount(actorAlias);
  const target = this.getAccount(targetAlias);
  const targetName = target.name || target.alternativeName;
  const escape = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escape(label)}(\\s+of)?\\s+${escape(targetName)}$`, "i");

  await this.page.getByRole("button", { name: pattern }).click();
});

When("user navigates to {string}", async function (path) {
  const resolved = this.resolvePlaceholders(path);
  const normalizedPath = resolved.startsWith("/") ? resolved : `/${resolved}`;
  await this.page.goto(`${this.baseUrl}${normalizedPath}`);
});

When("{string} navigates to {string}", async function (alias, path) {
  this.getAccount(alias);
  const resolved = this.resolvePlaceholders(path);
  const normalizedPath = resolved.startsWith("/") ? resolved : `/${resolved}`;
  await this.page.goto(`${this.baseUrl}${normalizedPath}`);
});

Then("{string} page is displayed", async function (pageName) {
  switch (pageName) {
    case "sign-in":
      await expect(this.page).toHaveURL(/\/sign-in(\?.*)?$/);
      await expect(this.page.getByRole("heading", { name: "Sign in to HomeKeeper" })).toBeVisible();
      break;
    case "welcome":
      await expect(this.page).toHaveURL(/\/welcome(\?.*)?$/);
      await expect(this.page.locator("#welcome-title")).toBeVisible();
      break;
    case "profile":
      await expect(this.page).toHaveURL(/\/profile(\?.*)?$/);
      await expect(this.page.locator("#profile-name")).toBeVisible();
      break;
    case "home":
      await expect(this.page).toHaveURL(/\/home(\?.*)?$/);
      break;
    default:
      throw new Error(`Unknown page "${pageName}". Supported pages: sign-in, welcome, profile, home.`);
  }
});

Then("message {string} is displayed", async function (message) {
  const resolved = this.resolvePlaceholders(message);
  await expect(this.page.getByText(resolved)).toBeVisible();
});

Then("message {string} is not displayed", async function (message) {
  const resolved = this.resolvePlaceholders(message);
  await expect(this.page.getByText(resolved)).toHaveCount(0);
});

Then("button {string} is displayed", async function (label) {
  const resolved = this.resolvePlaceholders(label);
  const scope = await getActiveScope(this.page);
  await expect(
    scope.getByRole("button", { name: resolved }).or(scope.getByRole("link", { name: resolved }))
  ).toBeVisible();
});

Then("button {string} is not displayed", async function (label) {
  const resolved = this.resolvePlaceholders(label);
  const scope = await getActiveScope(this.page);
  await expect(
    scope.getByRole("button", { name: resolved }).or(scope.getByRole("link", { name: resolved }))
  ).toHaveCount(0);
});

Then("button {string} is disabled", async function (label) {
  const resolved = this.resolvePlaceholders(label);
  const scope = await getActiveScope(this.page);
  await expect(scope.getByRole("button", { name: resolved })).toBeDisabled();
});

Then("option {string} is displayed", async function (title) {
  await expect(this.page.locator(".hk-choice__title", { hasText: title })).toBeVisible();
});

Then("option {string} is not displayed", async function (title) {
  await expect(this.page.locator(".hk-choice__title", { hasText: title })).toHaveCount(0);
});
