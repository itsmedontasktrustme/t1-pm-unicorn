const { Given, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

function parseDetails(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function actionMatches(actual, expected) {
  if (!expected.includes("*")) {
    return actual === expected;
  }
  const escaped = expected.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".+");
  return new RegExp(`^${escaped}$`).test(actual);
}

async function resolveAuditAction(world, rawAction) {
  // Resolve {Alias.id} dynamically for residents, households, or tasks before standard placeholders
  const idMatches = [...rawAction.matchAll(/\{([^}.]+)\.id\}/g)];
  let resolved = rawAction;
  for (const match of idMatches) {
    const full = match[0];
    const alias = match[1].trim();
    let id = world.residentIds.get(alias) ?? world.householdIds.get(alias) ?? world.taskIds.get(alias);
    if (id === undefined && world.accounts.has(alias)) {
      const account = world.getAccount(alias);
      const [[row]] = await world.db.execute("SELECT id FROM resident WHERE auth_user_id = ?", [account.sub]);
      if (row) {
        id = row.id;
        world.residentIds.set(alias, id);
      }
    }
    if (id === undefined && world.households.has(alias)) {
      const hh = world.getHousehold(alias);
      const [[row]] = await world.db.execute("SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1", [hh.name]);
      if (row) {
        id = row.id;
        world.householdIds.set(alias, id);
      }
    }
    if (id === undefined) {
      throw new Error(`Could not resolve DB id for placeholder "${full}".`);
    }
    resolved = resolved.replace(full, String(id));
  }
  return world.resolvePlaceholders(resolved);
}

Then("the following audit records exist in Homekeeper:", async function (dataTable) {
  const expectedRows = [];
  for (const row of dataTable.hashes()) {
    const actorAlias = row.actor.trim();
    const account = this.getAccount(actorAlias);
    const expectedAction = await resolveAuditAction(this, row.action.trim());
    expectedRows.push({
      actorAlias,
      userId: account.sub,
      component: row.component.trim(),
      operation: row.operation.trim(),
      action: expectedAction
    });
  }

  let lastActual = [];
  try {
    await expect
      .poll(
        async () => {
          const [rows] = await this.db.execute(
            "SELECT id, user_id, component, action, details FROM audit WHERE id > ? AND source = 'backend' AND component != 'http' ORDER BY id ASC",
            [this.auditStartId]
          );
          lastActual = rows.map((r) => ({
            id: r.id,
            userId: r.user_id,
            component: r.component,
            operation: parseDetails(r.details).operation || "",
            action: r.action
          }));

          const usedIndices = new Set();
          for (const exp of expectedRows) {
            const matchIdx = lastActual.findIndex(
              (act, idx) =>
                !usedIndices.has(idx) &&
                act.userId === exp.userId &&
                act.component === exp.component &&
                act.operation === exp.operation &&
                actionMatches(act.action, exp.action)
            );
            if (matchIdx === -1) {
              return false;
            }
            usedIndices.add(matchIdx);
          }
          return true;
        },
        { timeout: 5000 }
      )
      .toBe(true);
  } catch {
    throw new Error(
      `Expected audit records not found.\nExpected:\n${JSON.stringify(expectedRows, null, 2)}\nActual (id > ${this.auditStartId}):\n${JSON.stringify(lastActual, null, 2)}`
    );
  }
});

Given("{string} has {string} audit entries in Homekeeper", async function (residentAlias, rawCount) {
  const account = this.getAccount(residentAlias);
  const count = Number(rawCount);
  for (let i = 1; i <= count; i += 1) {
    await this.db.execute(
      `INSERT INTO audit (user_id, component, action, source, details)
       VALUES (?, ?, ?, 'backend', ?)`,
      [account.sub, "task", `Seeded audit action #${i}`, JSON.stringify({ entityId: i, operation: "update" })]
    );
  }
});

Then("audit history list is displayed", async function () {
  await expect(this.page.locator(".hk-audit-list")).toBeVisible();
  const count = await this.page.locator(".hk-audit-item").count();
  expect(count).toBeGreaterThan(0);
});

Then("audit history displays entry with component {string} and action {string}", async function (component, rawAction) {
  const expectedAction = await resolveAuditAction(this, rawAction);
  const items = this.page.locator(".hk-audit-item");
  await expect(items.first()).toBeVisible();

  await expect
    .poll(async () => {
      const count = await items.count();
      for (let i = 0; i < count; i += 1) {
        const item = items.nth(i);
        const comp = ((await item.locator(".hk-audit-item__component").textContent()) || "").trim();
        const act = ((await item.locator(".hk-audit-item__action").textContent()) || "").trim();
        if (comp === component.trim() && actionMatches(act, expectedAction)) {
          return true;
        }
      }
      return false;
    })
    .toBe(true);
});

Then("audit history does not display action {string}", async function (rawAction) {
  const expectedAction = await resolveAuditAction(this, rawAction);
  await expect(
    this.page.locator(".hk-audit-list").or(this.page.getByText("No audit entries yet")).first()
  ).toBeVisible();
  const actions = (await this.page.locator(".hk-audit-item__action").allTextContents()).map((t) => t.trim());
  const found = actions.some((act) => actionMatches(act, expectedAction));
  expect(found, `Did not expect audit action "${expectedAction}" to be displayed`).toBe(false);
});

Then("audit history displays {string} entries on the current page", async function (expectedCount) {
  await expect(this.page.locator(".hk-audit-item")).toHaveCount(Number(expectedCount));
});

Then("no domain audit records exist in Homekeeper", async function () {
  // Browser activity and HTTP request logs are separate from backend domain changes.
  const [rows] = await this.db.execute(
    "SELECT id, user_id, component, action, details FROM audit WHERE id > ? AND source = 'backend' AND component != 'http' ORDER BY id ASC",
    [this.auditStartId]
  );
  expect(rows, `Expected no domain audit records (id > ${this.auditStartId}), but found: ${JSON.stringify(rows)}`).toHaveLength(0);
});

Then(
  "no audit records exist in Homekeeper for component {string} and operation {string}",
  async function (component, operation) {
    const [rows] = await this.db.execute(
      "SELECT id, user_id, component, action, details FROM audit WHERE id > ? AND component = ? ORDER BY id ASC",
      [this.auditStartId, component]
    );
    const matching = rows.filter((r) => parseDetails(r.details).operation === operation);
    expect(
      matching,
      `Expected no audit records for component="${component}", operation="${operation}", but found: ${JSON.stringify(matching)}`
    ).toHaveLength(0);
  }
);
