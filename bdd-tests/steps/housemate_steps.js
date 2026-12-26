const { Given, When, Then } = require("@cucumber/cucumber");
const { expect } = require("@playwright/test");

async function resolveHouseholdAndResident(world, hm) {
  let residentId = world.residentIds.get(hm.residentAlias);
  if (!residentId) {
    const account = world.getAccount(hm.residentAlias);
    const [residentRows] = await world.db.execute(
      "SELECT id FROM resident WHERE auth_user_id = ?",
      [account.sub]
    );
    expect(residentRows, `Resident "${hm.residentAlias}" must exist`).toHaveLength(1);
    residentId = residentRows[0].id;
    world.residentIds.set(hm.residentAlias, residentId);
  }

  let householdId = world.householdIds.get(hm.householdAlias);
  if (!householdId) {
    const household = world.getHousehold(hm.householdAlias);
    const [hhRows] = await world.db.execute(
      "SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1",
      [household.name]
    );
    expect(hhRows, `Household "${hm.householdAlias}" must exist`).toHaveLength(1);
    householdId = hhRows[0].id;
    world.householdIds.set(hm.householdAlias, householdId);
  }

  return { householdId, residentId };
}

Given("the following housemates:", function (dataTable) {
  for (const row of dataTable.hashes()) {
    const alias = row.alias.trim();
    const roles = (row.roles || "")
      .split(",")
      .map((role) => role.trim())
      .filter((role) => role === "owner" || role === "manager");

    this.housemates.set(alias, {
      alias,
      householdAlias: row.household.trim(),
      residentAlias: row.resident.trim(),
      nickname: (row.nickname || "").trim(),
      roles
    });
  }
});

function parseAliases(csv) {
  return csv
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
}

Given("housemate(s) {string} exist(s)", async function (aliasesCsv) {
  for (const hmAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(hmAlias);

    let householdId = this.householdIds.get(hm.householdAlias);
    if (!householdId) {
      const household = this.getHousehold(hm.householdAlias);
      const [hhResult] = this.hasHouseholdDescriptionColumn
        ? await this.db.execute(
            "INSERT INTO household (name, description) VALUES (?, ?)",
            [household.name, household.description || null]
          )
        : await this.db.execute(
            "INSERT INTO household (name) VALUES (?)",
            [household.name]
          );
      householdId = hhResult.insertId;
      this.householdIds.set(hm.householdAlias, householdId);
    }

    let residentId = this.residentIds.get(hm.residentAlias);
    if (!residentId) {
      const account = this.getAccount(hm.residentAlias);
      const [residentRows] = await this.db.execute(
        "SELECT id FROM resident WHERE auth_user_id = ?",
        [account.sub]
      );
      expect(
        residentRows,
        `Resident "${hm.residentAlias}" must exist before adding housemate "${hmAlias}"`
      ).toHaveLength(1);
      residentId = residentRows[0].id;
      this.residentIds.set(hm.residentAlias, residentId);
    }

    const [hmResult] = await this.db.execute(
      "INSERT INTO housemate (household_id, resident_id, nickname) VALUES (?, ?, ?)",
      [householdId, residentId, hm.nickname || null]
    );
    const housemateId = hmResult.insertId;

    for (const role of hm.roles) {
      await this.db.execute(
        "INSERT INTO housemate_role (housemate_id, role) VALUES (?, ?)",
        [housemateId, role]
      );
    }
  }
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

When("{string} sets housemate attribute {string} value to {string}", async function (residentAlias, attribute, rawValue) {
  this.getAccount(residentAlias);
  const value = this.resolvePlaceholders(rawValue);

  switch (attribute.trim().toLowerCase()) {
    case "nickname": {
      const form = this.page.locator(".brand-household__form");
      if ((await form.count()) === 0 || !(await form.isVisible())) {
        await this.page.locator("button.brand-household__edit").click();
      }
      const input = this.page.locator("#household-nickname");
      await expect(input).toBeVisible();
      if (value.length > 20) {
        await input.evaluate((el) => el.removeAttribute("maxlength"));
      }
      await input.fill(value);
      break;
    }
    default:
      throw new Error(`Unknown housemate attribute "${attribute}". Supported: nickname.`);
  }
});

Then("household display name {string} in the menu", async function (rawExpected) {
  const expectedName = this.resolvePlaceholders(rawExpected);
  const switcher = this.page.getByLabel("Switch household");
  const subtitle = this.page.locator(".brand-subtitle");

  await expect(switcher.or(subtitle)).toBeVisible();
  if ((await switcher.count()) > 0 && (await switcher.isVisible())) {
    await expect(switcher.locator("option:checked")).toHaveText(expectedName);
  } else {
    await expect(subtitle).toHaveText(expectedName);
  }

  await expect(this.page.locator("button.brand-household__edit")).toHaveAttribute(
    "aria-label",
    `Set nickname for ${expectedName}`
  );

  const cookieCounter = this.page.locator("a.points-pill");
  if ((await cookieCounter.count()) > 0 && (await cookieCounter.isVisible())) {
    await expect(cookieCounter).toHaveAttribute(
      "aria-label",
      new RegExp(`^Your cookies in ${escapeRegex(expectedName)}:`)
    );
  }
});

Then("household display name {string} on the {string} page", async function (rawExpected, pageName) {
  const expectedName = this.resolvePlaceholders(rawExpected);
  const exactPattern = new RegExp(`^${escapeRegex(expectedName)}$`);

  switch (pageName.trim().toLowerCase()) {
    case "home":
      await expect(this.page.locator(".hk-household__head h2")).toHaveText(expectedName);
      break;
    case "people":
      await expect(this.page.locator(".hk-people__lead")).toHaveText(
        `Housemates of ${expectedName} and their roles.`
      );
      break;
    case "settings":
      await expect(this.page.locator("#settings-household")).toHaveText(expectedName);
      break;
    case "profile":
      await expect(this.page.locator(".hk-hh-row__name").filter({ hasText: exactPattern }).first()).toBeVisible();
      break;
    case "history":
      await expect(this.page.locator(".hk-history__lead strong")).toHaveText(expectedName);
      break;
    case "my-history":
      await expect(
        this.page.locator(".hk-mine-total__split > span").filter({ hasText: new RegExp(`· ${escapeRegex(expectedName)}$`) }).first()
      ).toBeVisible();
      await expect(this.page.locator(".hk-hh-tag").filter({ hasText: exactPattern }).first()).toBeVisible();
      break;
    default:
      throw new Error(`Unknown page "${pageName}" for household display name check.`);
  }
});

Then("housemate(s) {string} exist(s) in Homekeeper", async function (aliasesCsv) {
  for (const housemateAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(housemateAlias);
    const { householdId, residentId } = await resolveHouseholdAndResident(this, hm);
    const expectedRoles = [...hm.roles].sort();

    await expect
      .poll(async () => {
        const [rows] = await this.db.execute(
          "SELECT id, nickname FROM housemate WHERE household_id = ? AND resident_id = ?",
          [householdId, residentId]
        );
        if (rows.length !== 1) return null;
        const [roleRows] = await this.db.execute(
          "SELECT role FROM housemate_role WHERE housemate_id = ?",
          [rows[0].id]
        );
        return {
          nickname: rows[0].nickname || "",
          roles: roleRows.map((row) => row.role).sort()
        };
      })
      .toEqual({ nickname: hm.nickname, roles: expectedRoles });
  }
});

Then("housemate(s) {string} do(es) not exist in Homekeeper", async function (aliasesCsv) {
  for (const housemateAlias of parseAliases(aliasesCsv)) {
    const hm = this.getHousemate(housemateAlias);
    const { householdId, residentId } = await resolveHouseholdAndResident(this, hm);

    const [rows] = await this.db.execute(
      "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
      [householdId, residentId]
    );

    expect(rows).toHaveLength(0);
  }
});

async function resolveResidentIdOnly(world, residentAlias) {
  const cached = world.residentIds.get(residentAlias);
  if (cached) return cached;
  const account = world.getAccount(residentAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM resident WHERE auth_user_id = ?",
    [account.sub]
  );
  expect(rows, `Resident "${residentAlias}" must exist`).toHaveLength(1);
  world.residentIds.set(residentAlias, rows[0].id);
  return rows[0].id;
}

async function resolveHouseholdIdOnly(world, householdAlias) {
  const cached = world.householdIds.get(householdAlias);
  if (cached) return cached;
  const household = world.getHousehold(householdAlias);
  const [rows] = await world.db.execute(
    "SELECT id FROM household WHERE name = ? ORDER BY id DESC LIMIT 1",
    [household.name]
  );
  expect(rows, `Household "${householdAlias}" must exist`).toHaveLength(1);
  world.householdIds.set(householdAlias, rows[0].id);
  return rows[0].id;
}

When("{string} navigates to profile of resident {string}", async function (actorAlias, targetAlias) {
  this.getAccount(actorAlias);
  const targetResidentId = await resolveResidentIdOnly(this, targetAlias);
  await this.page.goto(`${this.baseUrl}/people/${targetResidentId}`);
});

When("{string} sends role change {string} for resident {string} in {string} via API", async function (actorAlias, action, targetAlias, householdAlias) {
  this.getAccount(actorAlias);
  const householdId = await resolveHouseholdIdOnly(this, householdAlias);
  const targetResidentId = await resolveResidentIdOnly(this, targetAlias);

  this.lastApiResponse = await this.page.evaluate(
    async ({ hhId, memberId, roleAction }) => {
      const raw = window.sessionStorage.getItem("homekeeper.e2e.auth");
      const token = raw ? JSON.parse(raw)?.token : null;
      const response = await fetch(
        `/api/households/${encodeURIComponent(hhId)}/members/${encodeURIComponent(memberId)}/role`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ action: roleAction })
        }
      );
      let body = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      return { status: response.status, body };
    },
    { hhId: householdId, memberId: targetResidentId, roleAction: action.trim() }
  );
});

When("{string} concurrently loses the manager role in {string}", async function (residentAlias, householdAlias) {
  const householdId = await resolveHouseholdIdOnly(this, householdAlias);
  const residentId = await resolveResidentIdOnly(this, residentAlias);

  const [hmRows] = await this.db.execute(
    "SELECT id FROM housemate WHERE household_id = ? AND resident_id = ?",
    [householdId, residentId]
  );
  expect(hmRows, `Housemate "${residentAlias}" in "${householdAlias}" must exist`).toHaveLength(1);
  await this.db.execute(
    "DELETE FROM housemate_role WHERE housemate_id = ? AND role = 'manager'",
    [hmRows[0].id]
  );
});
