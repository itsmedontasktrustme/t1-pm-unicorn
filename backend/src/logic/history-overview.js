/*
 * US10 history overview (HK-88 resident, HK-91 household), built from tasks that are DONE now and
 * their latest completion record (BR-HIST-01, BR-CK-05): who completed what, when and how many
 * cookies were credited. Returned tasks have no current record, so they are not listed.
 * The activity log of the frontend (logic/history.js, table `history`) is something else.
 */
const database = require("../database");
const { cookiesByResident, listMembers, listMyHouseholds, requireMembership } = require("./households");

function completedQuery() {
  return database("task as t")
    .join("household as hh", "hh.id", "t.household_id")
    .join("task_completion as tc", "tc.id", "t.completion_id")
    .leftJoin("resident as a", "a.id", "tc.resident_id")
    .leftJoin("resident as c", "c.id", "tc.resident_id")
    .where("t.status", "done")
    .orderBy("tc.completed_dt", "desc")
    .orderBy("t.id", "desc")
    .select(
      "t.id",
      "t.name",
      "tc.resident_id as assignee_id",
      "tc.resident_id as completed_by",
      "tc.completed_dt",
      "tc.credited_cookies",
      "hh.id as household_id",
      "hh.name as household_name",
      // Other residents see only the nickname (BR-RES-06, BR-HIST-03).
      "a.nickname as assignee_name",
      "c.nickname as completed_by_name"
    );
}

function toCompleted(row) {
  return {
    id: String(row.id),
    title: row.name,
    memberId: row.assignee_id === null ? null : String(row.assignee_id),
    assigneeName: row.assignee_name || "Former housemate",
    markedById: row.completed_by === null ? null : String(row.completed_by),
    markedByName: row.completed_by_name || "Former housemate",
    completedAt: new Date(row.completed_dt).toISOString(),
    cookies: row.credited_cookies || 0,
    householdId: String(row.household_id),
    householdName: row.household_name
  };
}

/** HK-91 (US10 steps 2–5): completed tasks of a household and every housemate's cookies. */
async function householdHistory(householdId, residentId) {
  const { householdId: id } = await requireMembership(householdId, residentId);
  const [household, rows, members, cookies] = await Promise.all([
    database("household as hh")
      .join("housemate as h", "h.household_id", "hh.id")
      .where({ "hh.id": id, "h.resident_id": residentId })
      .select("hh.name", "h.nickname")
      .first(),
    completedQuery().where("t.household_id", id),
    listMembers(id),
    cookiesByResident(id)
  ]);
  // BR-HH-55: residents who left still count with the cookies they got here, under their nickname.
  const memberIds = new Set(members.map((member) => member.id));
  const formerIds = Object.keys(cookies).filter((key) => !memberIds.has(key) && cookies[key] > 0);
  const former = formerIds.length ? await database("resident").whereIn("id", formerIds).select("id", "nickname as name") : [];
  return {
    meId: String(residentId),
    householdName: household.nickname || household.name,
    completed: rows.map(toCompleted).map((task) => ({ ...task, householdName: household.nickname || household.name })),
    totals: [
      ...members.map(({ id: memberId, name, cookies: count }) => ({ id: memberId, name, cookies: count })),
      ...former.map((row) => ({ id: String(row.id), name: row.name, cookies: cookies[String(row.id)] }))
    ].sort((a, b) => b.cookies - a.cookies)
  };
}

/** HK-88 (US10 2a–2b): the resident's own completed tasks and cookies across all households. */
async function myHistory(residentId) {
  const households = await listMyHouseholds(residentId);
  const ids = households.map((household) => Number(household.id));
  const [rows, perHousehold] = await Promise.all([
    ids.length > 0 ? completedQuery().whereIn("t.household_id", ids).where("tc.resident_id", residentId) : [],
    Promise.all(
      households.map(async (household) => {
        const me = (await listMembers(household.id)).find((member) => member.id === String(residentId));
        return { id: household.id, name: household.name, cookies: me ? me.cookies : 0 };
      })
    )
  ]);
  const displayNames = new Map(households.map((household) => [household.id, household.name]));
  return {
    meId: String(residentId),
    totalCookies: perHousehold.reduce((sum, item) => sum + item.cookies, 0),
    perHousehold,
    completed: rows.map(toCompleted).map((task) => ({ ...task, householdName: displayNames.get(task.householdId) || task.householdName }))
  };
}

module.exports = { householdHistory, myHistory };
