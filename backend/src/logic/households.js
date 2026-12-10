/*
 * Households and housemates (US1, US4 roles, HK-61 household view, HK-67 profile).
 *
 * Roles: every member is a housemate; "owner" and "manager" are extra roles (housemate_role).
 * The frontend gets roles as ["owner", "manager"], ["manager"] or ["housemate"].
 * Cookies of a housemate = sum of the credited cookies of the latest completion records of the tasks
 * that are DONE now in that household (BR-CK-05: no counter is stored, returned tasks do not count).
 */
const database = require("../database");
const { audit, quoted } = require("./audit");
const { badRequest, forbidden, notFound } = require("./errors");
const { taskQuery, toTask } = require("./taskRows");

const NAME_MAX = 20;
const DESCRIPTION_MAX = 255;
const MESSAGES = {
  name: "Please enter a household name (max 20 characters)",
  description: "The description can have at most 255 characters",
  notFound: "Household not found.",
  memberNotFound: "Housemate not found.",
  onlyOwnerEdits: "Only the owner can edit this household"
};

function rolesOf(roleList) {
  const roles = ["owner", "manager"].filter((role) => roleList.includes(role));
  return roles.length > 0 ? roles : ["housemate"];
}

/** Cookies per resident in one household: { residentId: cookies }. */
async function cookiesByResident(householdId) {
  const rows = await database("task as t")
    .join("task_completion as tc", "tc.id", "t.completion_id")
    .where({ "t.household_id": householdId, "t.status": "done" })
    .whereNotNull("tc.resident_id")
    .groupBy("tc.resident_id")
    .select("tc.resident_id")
    .sum({ cookies: "tc.credited_cookies" });
  return Object.fromEntries(rows.map((row) => [String(row.resident_id), Number(row.cookies) || 0]));
}

/** Members of a household with roles and cookies, owner first. */
async function listMembers(householdId) {
  const rows = await database("housemate as h")
    .join("resident as r", "r.id", "h.resident_id")
    .leftJoin("housemate_role as hr", "hr.housemate_id", "h.id")
    .where({ "h.household_id": householdId })
    .select("h.id as housemate_id", "r.id as resident_id", "r.name", "hr.role", "h.create_dt");
  const cookies = await cookiesByResident(householdId);

  const byResident = new Map();
  rows.forEach((row) => {
    const id = String(row.resident_id);
    if (!byResident.has(id)) {
      byResident.set(id, { id, name: row.name, roleList: [], since: row.create_dt });
    }
    if (row.role) {
      byResident.get(id).roleList.push(row.role);
    }
  });

  const rank = (member) => (member.roles.includes("owner") ? 0 : member.roles.includes("manager") ? 1 : 2);
  return [...byResident.values()]
    .map(({ id, name, roleList, since }) => ({ id, name, roles: rolesOf(roleList), cookies: cookies[id] || 0, since }))
    .sort((a, b) => rank(a) - rank(b) || new Date(a.since) - new Date(b.since))
    .map(({ since: _since, ...member }) => member);
}

/** Accepted membership of the resident in the household, or null. */
async function findMembership(householdId, residentId) {
  const row = await database("housemate").where({ household_id: householdId, resident_id: residentId }).first();
  if (!row) {
    return null;
  }
  const roleRows = await database("housemate_role").where({ housemate_id: row.id }).select("role");
  return { housemateId: row.id, roles: rolesOf(roleRows.map((item) => item.role)) };
}

/** Only members see a household; for everyone else it does not exist (404, nothing leaks). */
async function requireMembership(householdId, residentId) {
  const id = Number(householdId);
  const membership = Number.isInteger(id) && id > 0 ? await findMembership(id, residentId) : null;
  if (!membership) {
    throw notFound(MESSAGES.notFound);
  }
  return { householdId: id, ...membership };
}

async function listMyHouseholds(residentId) {
  const rows = await database("household as hh")
    .join("housemate as h", "h.household_id", "hh.id")
    .where({ "h.resident_id": residentId })
    .orderBy("h.create_dt")
    .select("hh.id", "hh.name");
  return rows.map((row) => ({ id: String(row.id), name: row.name }));
}

function validateHousehold({ name, description }) {
  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanDescription = typeof description === "string" ? description.trim() : "";
  const fields = {};
  if (!cleanName || cleanName.length > NAME_MAX) {
    fields.name = MESSAGES.name;
  }
  if (cleanDescription.length > DESCRIPTION_MAX) {
    fields.description = MESSAGES.description;
  }
  if (Object.keys(fields).length > 0) {
    throw badRequest(fields.name || fields.description, "invalid", fields);
  }
  return { name: cleanName, description: cleanDescription || null };
}

/** US1: create a household; the creator becomes owner and manager (audit: household + housemate). */
async function createHousehold(residentId, input) {
  const household = validateHousehold(input || {});
  return database.transaction(async (trx) => {
    const [householdId] = await trx("household").insert(household);
    const [housemateId] = await trx("housemate").insert({ household_id: householdId, resident_id: residentId });
    await trx("housemate_role").insert([
      { housemate_id: housemateId, role: "owner" },
      { housemate_id: housemateId, role: "manager" }
    ]);
    const record = { actorId: residentId, householdId, operation: "create" };
    await audit(trx, { ...record, entity: "household", entityId: householdId, action: `Created household ${quoted(household.name)}` });
    await audit(trx, { ...record, entity: "housemate", entityId: housemateId, action: "Joined as the owner and a manager" });
    return { id: String(householdId), name: household.name, description: household.description || "" };
  });
}

/** Audit text of an edit: what changed, e.g. `Renamed household "A" to "B", changed the description`. */
function describeEdit(before, after) {
  const changes = [];
  if (before.name !== after.name) {
    changes.push(`renamed household ${quoted(before.name)} to ${quoted(after.name)}`);
  }
  if ((before.description || null) !== after.description) {
    changes.push(after.description ? "changed the description" : "removed the description");
  }
  if (changes.length === 0) {
    return `Saved household ${quoted(after.name)} without changes`;
  }
  const text = changes.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * HK-105 (BR-HH-15): only the owner edits the name and description, with the same limits as creating
 * (BR-HH-11, 12: name 1–20, description 0–255 after trimming, empty description → NULL; the name does
 * not have to be unique). Both fields are sent; the unchanged one with its current value.
 * One transaction: the household and the owner's membership are locked, so a concurrent hand-over of the
 * owner role or deletion of the household is seen; the edit and its audit record come from that state.
 */
async function updateHousehold(householdId, residentId, input) {
  const { householdId: id } = await requireMembership(householdId, residentId);
  return database.transaction(async (trx) => {
    const household = await trx("household").where({ id }).forUpdate().first();
    const me = household
      ? await trx("housemate").where({ household_id: id, resident_id: residentId }).forUpdate().first()
      : null;
    if (!me) {
      throw notFound(MESSAGES.notFound);
    }
    const roleRows = await trx("housemate_role").where({ housemate_id: me.id }).select("role");
    if (!roleRows.some((row) => row.role === "owner")) {
      throw forbidden(MESSAGES.onlyOwnerEdits, "not-owner");
    }

    const changes = validateHousehold(input || {});
    await trx("household").where({ id }).update(changes);
    await audit(trx, {
      entity: "household",
      entityId: id,
      actorId: residentId,
      householdId: id,
      operation: "update",
      action: describeEdit(household, changes)
    });
    return { id: String(id), name: changes.name, description: changes.description || "" };
  });
}

/** HK-61: household with members (roles, cookies) and its tasks. */
async function getHousehold(householdId, residentId) {
  const { householdId: id } = await requireMembership(householdId, residentId);
  const household = await database("household").where({ id }).first();
  const [members, taskRows] = await Promise.all([
    listMembers(id),
    taskQuery().where("t.household_id", id).orderBy("t.id")
  ]);
  return {
    id: String(household.id),
    name: household.name,
    description: household.description || "",
    meId: String(residentId),
    members,
    tasks: taskRows.map(toTask)
  };
}

/** HK-67 resident profile: the resident's roles and cookies in each household. */
async function listMyMemberships(residentId) {
  const households = await listMyHouseholds(residentId);
  return Promise.all(
    households.map(async (household) => {
      const me = (await listMembers(household.id)).find((member) => member.id === String(residentId));
      return { id: household.id, name: household.name, roles: me.roles, cookies: me.cookies };
    })
  );
}

/** Housemate profile: member, current tasks, recently completed and counts. */
async function getMemberProfile(householdId, memberId, residentId) {
  const viewer = await requireMembership(householdId, residentId);
  const member = (await listMembers(viewer.householdId)).find((item) => item.id === String(memberId));
  if (!member) {
    throw notFound(MESSAGES.memberNotFound);
  }

  const rows = await taskQuery().where({ "t.household_id": viewer.householdId, "t.assignee_id": Number(member.id) });
  const tasks = rows.map(toTask);
  const currentTasks = tasks
    .filter((task) => task.status === "assigned")
    .sort((a, b) => (a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity));
  const completed = tasks
    .filter((task) => task.status === "done")
    .map((task) => ({ ...task, memberId: task.assigneeId }))
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  return {
    meId: String(residentId),
    member,
    viewerIsOwner: viewer.roles.includes("owner"),
    currentTasks,
    completed: completed.slice(0, 5),
    stats: {
      assignedNow: currentTasks.length,
      done: completed.length,
      doneThisWeek: completed.filter((task) => new Date(task.completedAt).getTime() >= weekAgo).length
    }
  };
}

module.exports = {
  MESSAGES,
  rolesOf,
  cookiesByResident,
  listMembers,
  findMembership,
  requireMembership,
  listMyHouseholds,
  createHousehold,
  updateHousehold,
  getHousehold,
  listMyMemberships,
  getMemberProfile
};
