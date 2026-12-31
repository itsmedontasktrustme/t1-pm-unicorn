const { Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

const DAY_MS = 24 * 60 * 60 * 1000;

function parseAliases(csv) {
  return csv
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
}

function resolveGroupLabel(rawGroup) {
  const trimmed = rawGroup.trim();
  const relMatch = /^([+-]?\d+)d$/i.exec(trimmed);
  if (!relMatch) {
    return trimmed;
  }
  const offsetDays = Number(relMatch[1]);
  if (offsetDays === 0) return "Today";
  if (offsetDays === -1) return "Yesterday";
  const date = new Date(Date.now() + offsetDays * DAY_MS);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function resolveHouseholdDisplayName(world, raw) {
  const trimmed = raw.trim();
  if (world.households.has(trimmed)) {
    return world.getHousehold(trimmed).name;
  }
  return world.resolvePlaceholders(trimmed);
}

Then("household history cookie totals are displayed in order:", async function (dataTable) {
  const expected = dataTable.hashes().map((row) => {
    const account = this.getAccount(row.resident.trim());
    return {
      nickname: account.nickname,
      isCurrentUser: this.currentAccount?.sub === account.sub,
      cookies: row.cookies.trim()
    };
  });

  const rows = this.page.locator(".hk-history__totals .hk-bar-row");
  await expect(rows).toHaveCount(expected.length);

  for (let i = 0; i < expected.length; i += 1) {
    const rowEl = rows.nth(i);
    const exp = expected[i];
    const expectedName = exp.isCurrentUser ? `${exp.nickname} (you)` : exp.nickname;
    await expect(rowEl.locator(".hk-bar-row__name")).toHaveText(expectedName);
    await expect(rowEl.locator(".hk-cookies")).toHaveText(exp.cookies);
  }
});

Then("household history lists completed tasks:", async function (dataTable) {
  const expected = dataTable.hashes().map((row) => {
    const task = this.getTask(row.task.trim());
    const assignee = this.getAccount(row.assignee.trim());
    const markedBy = this.getAccount(row["marked by"].trim());
    const markedByLabel = this.currentAccount?.sub === markedBy.sub ? "you" : markedBy.nickname;
    return {
      title: task.name,
      who: `${assignee.nickname} · marked done by ${markedByLabel}`,
      cookies: `+${row.cookies.trim()}`
    };
  });

  const items = this.page.locator('section[aria-labelledby="completed-heading"] li.hk-row');
  await expect(items).toHaveCount(expected.length);

  const actual = [];
  const count = await items.count();
  for (let i = 0; i < count; i += 1) {
    const item = items.nth(i);
    actual.push({
      title: (await item.locator(".hk-done__title").textContent()).trim(),
      who: (await item.locator(".hk-done__who > span").last().textContent()).trim(),
      cookies: (await item.locator(".hk-cookies").textContent()).trim()
    });
  }

  const used = new Set();
  for (const exp of expected) {
    const idx = actual.findIndex(
      (act, i) => !used.has(i) && act.title === exp.title && act.who === exp.who && act.cookies === exp.cookies
    );
    expect(
      idx,
      `Expected completed task ${JSON.stringify(exp)} in household history, got ${JSON.stringify(actual)}`
    ).not.toBe(-1);
    used.add(idx);
  }
});

Then("household history displays groups:", async function (dataTable) {
  const expectedGroups = dataTable.hashes().map((row) => ({
    label: resolveGroupLabel(row.group),
    tasks: parseAliases(row.tasks).map((alias) => this.getTask(alias).name)
  }));

  const groupEls = this.page.locator('section[aria-labelledby="completed-heading"] > div');
  await expect(groupEls).toHaveCount(expectedGroups.length);

  for (let i = 0; i < expectedGroups.length; i += 1) {
    const groupEl = groupEls.nth(i);
    const exp = expectedGroups[i];
    await expect(groupEl.locator(".hk-group-label")).toHaveText(exp.label);

    const titleEls = groupEl.locator(".hk-done__title");
    await expect(titleEls).toHaveCount(exp.tasks.length);
    const actualTitles = (await titleEls.allTextContents()).map((t) => t.trim()).sort();
    const expectedTitles = [...exp.tasks].sort();
    expect(actualTitles).toEqual(expectedTitles);
  }
});

Then("personal history displays total {string} cookies", async function (expectedTotal) {
  const value = this.page.locator(".hk-mine-total__value");
  await expect(value).toHaveText(expectedTotal.trim());
});

Then("personal history displays per-household cookie split:", async function (dataTable) {
  const expected = dataTable.hashes().map((row) => {
    const householdName = resolveHouseholdDisplayName(this, row.household);
    return `${row.cookies.trim()} · ${householdName}`;
  });

  const splitEls = this.page.locator(".hk-mine-total__split > span");
  await expect(splitEls).toHaveCount(expected.length);
  for (const split of await splitEls.all()) {
    await expect(split).toBeVisible();
  }

  const actual = (await splitEls.allTextContents()).map((t) => t.trim());
  for (const expText of expected) {
    expect(actual).toContain(expText);
  }
});

Then("personal history lists completed tasks:", async function (dataTable) {
  const expected = dataTable.hashes().map((row) => {
    const task = this.getTask(row.task.trim());
    const householdName = resolveHouseholdDisplayName(this, row.household);
    return {
      title: task.name,
      householdName,
      markedBy: "marked done by you",
      cookies: `+${row.cookies.trim()}`
    };
  });

  const items = this.page.locator('section[aria-labelledby="my-completed-heading"] li.hk-row');
  await expect(items).toHaveCount(expected.length);

  const actual = [];
  const count = await items.count();
  for (let i = 0; i < count; i += 1) {
    const item = items.nth(i);
    await expect(item.locator(".hk-hh-tag")).toBeVisible();
    actual.push({
      title: (await item.locator(".hk-done__title").textContent()).trim(),
      householdName: (await item.locator(".hk-hh-tag").textContent()).trim(),
      markedBy: (await item.locator(".hk-done__who > span").last().textContent()).trim(),
      cookies: (await item.locator(".hk-cookies").textContent()).trim()
    });
  }

  const used = new Set();
  for (const exp of expected) {
    const idx = actual.findIndex(
      (act, i) =>
        !used.has(i) &&
        act.title === exp.title &&
        act.householdName === exp.householdName &&
        act.markedBy === exp.markedBy &&
        act.cookies === exp.cookies
    );
    expect(
      idx,
      `Expected completed task ${JSON.stringify(exp)} in personal history, got ${JSON.stringify(actual)}`
    ).not.toBe(-1);
    used.add(idx);
  }
});
