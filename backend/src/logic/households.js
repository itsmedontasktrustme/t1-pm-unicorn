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
const { badRequest, conflict, forbidden, notFound } = require("./errors");
const { taskQuery, toTask } = require("./taskRows");

const NAME_MAX = 20;
const MESSAGES = {
  name: "Please enter a household name (max 20 characters)",
  duplicateName: "You already own a household with this name",
  onlyOwnerEdits: "Only the owner can edit this household",
  nickname: "The nickname can have at most 20 characters",
  notMember: "You are not a housemate of this household",
  memberNotFound: "Housemate not found."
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

/** Members of a household with roles and cookies, owner first. `name` is the nickname (BR-RES-06, BR-HH-25). */
async function listMembers(householdId) {
  const rows = await database("housemate as h")
    .join("resident as r", "r.id", "h.resident_id")
    .leftJoin("housemate_role as hr", "hr.housemate_id", "h.id")
    .where({ "h.household_id": householdId })
    .select("h.id as housemate_id", "r.id as resident_id", "r.nickname as name", "hr.role", "h.create_dt");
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

const notMember = () => forbidden(MESSAGES.notMember, "not-member");

/**
 * BR-HH-04: only housemates can use a household; everyone else gets 403. An unknown household gets
 * the same answer, so an outsider cannot find out which households exist.
 */
async function requireMembership(householdId, residentId) {
  const id = Number(householdId);
  const membership = Number.isInteger(id) && id > 0 ? await findMembership(id, residentId) : null;
  if (!membership) {
    throw notMember();
  }
  return { householdId: id, ...membership };
}

async function listMyHouseholds(residentId) {
  const rows = await database("household as hh")
    .join("housemate as h", "h.household_id", "hh.id")
    .where({ "h.resident_id": residentId })
    .orderBy("h.create_dt")
    .orderBy("h.id")
    .select("hh.id", "hh.name", "h.nickname");
  return rows.map((row) => ({ id: String(row.id), name: row.nickname || row.name }));
}

function validateHousehold({ name }) {
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > NAME_MAX) {
    throw badRequest(MESSAGES.name, "invalid", { name: MESSAGES.name });
  }
  return { name: cleanName };
}

/** A resident's row serializes name checks during creation and ownership hand-over. */
async function lockResident(trx, residentId) {
  return trx("resident").where({ id: residentId }).forUpdate().first();
}

async function ownsHouseholdNamed(trx, residentId, name, exceptHouseholdId = null) {
  let query = trx("household as hh")
    .join("housemate as h", "h.household_id", "hh.id")
    .join("housemate_role as hr", "hr.housemate_id", "h.id")
    .where({ "h.resident_id": residentId, "hr.role": "owner" })
    .whereRaw("LOWER(TRIM(hh.name)) = LOWER(?)", [name]);
  if (exceptHouseholdId) {
    query = query.whereNot("hh.id", exceptHouseholdId);
  }
  return query.first("hh.id");
}

/** US1: create a household; the creator becomes owner and manager (audit: household + housemate). */
async function createHousehold(residentId, input) {
  const household = validateHousehold(input || {});
  return database.transaction(async (trx) => {
    await lockResident(trx, residentId);
    if (await ownsHouseholdNamed(trx, residentId, household.name)) {
      throw conflict(MESSAGES.duplicateName, "duplicate-household-name", { name: MESSAGES.duplicateName });
    }
    const [householdId] = await trx("household").insert(household);
    const [housemateId] = await trx("housemate").insert({ household_id: householdId, resident_id: residentId });
    await trx("housemate_role").insert([
      { housemate_id: housemateId, role: "owner" },
      { housemate_id: housemateId, role: "manager" }
    ]);
    const record = { actorId: residentId, householdId, operation: "create" };
    await audit(trx, { ...record, entity: "household", entityId: householdId, action: `Created household ${quoted(household.name)}` });
    await audit(trx, { ...record, entity: "housemate", entityId: housemateId, action: "Joined as the owner and a manager" });
    return {
      id: String(householdId),
      name: household.name,
      originalName: household.name,
      nickname: ""
    };
  });
}

async function renameHousehold(householdId, residentId, input) {
  const { householdId: id, housemateId } = await requireMembership(householdId, residentId);
  return database.transaction(async (trx) => {
    // Recheck and lock the caller's owner role against concurrent ownership transfers.
    const owner = await trx("housemate_role")
      .where({ housemate_id: housemateId, role: "owner" })
      .forUpdate().first();
    if (!owner) throw forbidden(MESSAGES.onlyOwnerEdits, "not-owner");

    const { name } = validateHousehold(input || {});
    await lockResident(trx, residentId);
    if (await ownsHouseholdNamed(trx, residentId, name, id)) {
      throw conflict(MESSAGES.duplicateName, "duplicate-household-name", { name: MESSAGES.duplicateName });
    }
    await trx("household").where({ id }).update({ name });
    const { nickname } = await trx("housemate").where({ id: housemateId }).first("nickname");
    await audit(trx, { entity: "household", entityId: id, actorId: residentId, householdId: id,
      operation: "update", action: `Renamed household to ${quoted(name)}` });
    return { id: String(id), name: nickname || name, originalName: name, nickname: nickname || "" };
  });
}

/** HK-61: household with members (roles, cookies) and its tasks. */
async function getHousehold(householdId, residentId) {
  const { householdId: id } = await requireMembership(householdId, residentId);
  const household = await database("household as hh")
    .join("housemate as h", "h.household_id", "hh.id")
    .where({ "hh.id": id, "h.resident_id": residentId })
    .select("hh.id", "hh.name", "h.nickname")
    .first();
  const [members, taskRows] = await Promise.all([
    listMembers(id),
    taskQuery().where("t.household_id", id).orderBy("t.id")
  ]);
  return {
    id: String(household.id),
    name: household.nickname || household.name,
    originalName: household.name,
    nickname: household.nickname || "",
    meId: String(residentId),
    members,
    tasks: taskRows.map(toTask)
  };
}

/** Set a housemate's private display name; an empty value restores the original name. */
async function setNickname(householdId, residentId, nickname) {
  const { householdId: id, housemateId } = await requireMembership(householdId, residentId);
  const clean = typeof nickname === "string" ? nickname.trim() : "";
  if (clean.length > NAME_MAX) {
    throw badRequest(MESSAGES.nickname, "invalid", { nickname: MESSAGES.nickname });
  }
  await database.transaction(async (trx) => {
    const current = await trx("housemate").where({ id: housemateId }).forUpdate().first("nickname");
    // The housemate can be removed between the membership check and the lock.
    if (!current) throw notMember();
    if ((current.nickname || "") === clean) return;
    await trx("housemate").where({ id: housemateId }).update({ nickname: clean || null });
    // BR-AUD-01. The nickname is private, so its value is not part of the record.
    await audit(trx, { entity: "housemate", entityId: housemateId, actorId: residentId, householdId: id,
      operation: "update", action: "Changed the household nickname" });
  });
  const household = await database("household").where({ id }).first("id", "name");
  return { id: String(household.id), name: clean || household.name, originalName: household.name, nickname: clean };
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
  notMember,
  requireMembership,
  listMyHouseholds,
  ownsHouseholdNamed,
  lockResident,
  createHousehold,
  renameHousehold,
  getHousehold,
  setNickname,
  listMyMemberships,
  getMemberProfile
};
