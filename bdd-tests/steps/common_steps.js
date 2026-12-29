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

async function getDialogScope(page) {
  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
  if ((await dialog.count()) > 0 && (await dialog.first().isVisible())) {
    return dialog.last();
  }
  return null;
}

async function matchScopedContainer(container, resolved) {
  if ((await container.count()) === 0 || !(await container.isVisible())) {
    return null;
  }
  if (!resolved) {
    return container;
  }
  const inside = container
    .getByRole("button", { name: resolved })
    .or(container.getByRole("link", { name: resolved }));
  if ((await inside.count()) > 0) {
    return container;
  }
  return null;
}

async function getButtonScope(page, resolved = null) {
  const dialog = await getDialogScope(page);
  if (dialog) {
    return dialog;
  }
  for (const selector of [".brand-household__form", ".hk-nickname--editing", ".hk-tasks__detail"]) {
    const matched = await matchScopedContainer(page.locator(selector), resolved);
    if (matched) {
      return matched;
    }
  }
  return page;
}

async function findButtonOrLink(scope, resolved, { wait = false } = {}) {
  const exact = scope
    .getByRole("button", { name: resolved, exact: true })
    .or(scope.getByRole("link", { name: resolved, exact: true }));
  const fuzzy = scope
    .getByRole("button", { name: resolved })
    .or(scope.getByRole("link", { name: resolved }));
  if (wait) {
    await fuzzy.first().waitFor({ state: "attached" });
  }
  if ((await exact.count()) > 0) {
    return exact;
  }
  return fuzzy;
}

When("{string} clicks {string}", async function (alias, label) {
  this.getAccount(alias);
  const resolved = this.resolvePlaceholders(label);
  const scope = await getButtonScope(this.page, resolved);
  const target = await findButtonOrLink(scope, resolved, { wait: true });
  await target.click();
});

When("{string} clicks {string} for resident {string}", async function (actorAlias, label, targetAlias) {
  this.getAccount(actorAlias);
  const target = this.getAccount(targetAlias);
  const targetDisplay = target.nickname || target.name || target.alternativeName;
  const escape = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escape(label)}(\\s+of)?\\s+${escape(targetDisplay)}$`, "i");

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
    case "tasks":
      await expect(this.page).toHaveURL(/\/tasks(\?.*)?$/);
      await expect(this.page.locator(".hk-tasks__head h2")).toHaveText("Tasks");
      break;
    default:
      throw new Error(`Unknown page "${pageName}". Supported pages: sign-in, welcome, profile, home, tasks.`);
  }
});

Then("message {string} is displayed", async function (message) {
  const resolved = this.resolvePlaceholders(message);
  const dialog = await getDialogScope(this.page);
  if (dialog && (await dialog.getByText(resolved).count()) > 0) {
    await expect(dialog.getByText(resolved).first()).toBeVisible();
    return;
  }
  await expect(this.page.getByText(resolved).first()).toBeVisible();
});

Then("message {string} is not displayed", async function (message) {
  const resolved = this.resolvePlaceholders(message);
  const scope = (await getDialogScope(this.page)) || this.page;
  await expect(scope.getByText(resolved)).toHaveCount(0);
});

Then("button {string} is displayed", async function (label) {
  const resolved = this.resolvePlaceholders(label);
  const scope = await getButtonScope(this.page, resolved);
  const target = await findButtonOrLink(scope, resolved, { wait: true });
  await expect(target).toBeVisible();
});

Then("button {string} is not displayed", async function (label) {
  const resolved = this.resolvePlaceholders(label);
  const scope = await getButtonScope(this.page);
  const target = await findButtonOrLink(scope, resolved);
  await expect(target).toHaveCount(0);
});

Then("button {string} is disabled", async function (label) {
  const resolved = this.resolvePlaceholders(label);
  const scope = await getButtonScope(this.page, resolved);
  const exact = scope.getByRole("button", { name: resolved, exact: true });
  const fuzzy = scope.getByRole("button", { name: resolved });
  await fuzzy.first().waitFor({ state: "attached" });
  const target = (await exact.count()) > 0 ? exact : fuzzy;
  await expect(target).toBeDisabled();
});

function parseList(csv) {
  return csv
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

Then("option(s) {string} is/are displayed", async function (titlesCsv) {
  for (const title of parseList(titlesCsv)) {
    const resolved = this.resolvePlaceholders(title);
    await expect(this.page.locator(".hk-choice__title", { hasText: resolved })).toBeVisible();
  }
});

Then("option(s) {string} is/are not displayed", async function (titlesCsv) {
  for (const title of parseList(titlesCsv)) {
    const resolved = this.resolvePlaceholders(title);
    await expect(this.page.locator(".hk-choice__title", { hasText: resolved })).toHaveCount(0);
  }
});
