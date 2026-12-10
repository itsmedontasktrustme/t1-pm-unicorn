/*
 * Task rows → the Task shape of the frontend (api/tasks.js). Shared by tasks.js and households.js.
 * Completion date, who marked it and the cookies come from the task's latest completion record
 * (task_completion via task.completion_id, BR-HIST-01, BR-CK-02 / 05); a TO DO task has none.
 */
const database = require("../database");

const iso = (value) => (value ? new Date(value).toISOString() : null);
const idOrNull = (value) => (value === null || value === undefined ? null : String(value));

function toTask(row) {
  const status = row.status === "done" ? "done" : row.assignee_id ? "assigned" : "available";
  return {
    id: String(row.id),
    title: row.name,
    description: row.description || "",
    assigneeId: idOrNull(row.assignee_id),
    assigneeName: row.assignee_name || null,
    managerId: idOrNull(row.manager_id),
    managerName: row.manager_name || null,
    due: iso(row.due_dt),
    cookies: row.cookies,
    status,
    completedAt: iso(row.completed_dt),
    markedById: idOrNull(row.completed_by),
    markedByName: row.completed_by_name || null,
    // Cookies the assignee got for a DONE task (BR-CK-02) — the history and the counters use it.
    creditedCookies: status === "done" ? row.credited_cookies || 0 : 0
  };
}

/** Task query with the names of assignee, manager and who marked it done (db = knex or a transaction). */
function taskQuery(db = database) {
  return db("task as t")
    .leftJoin("task_completion as tc", "tc.id", "t.completion_id")
    .leftJoin("resident as a", "a.id", "t.assignee_id")
    .leftJoin("resident as m", "m.id", "t.manager_id")
    .leftJoin("resident as c", "c.id", "tc.resident_id")
    .select(
      "t.*",
      "tc.completed_dt",
      "tc.resident_id as completed_by",
      "tc.credited_cookies",
      // Other residents see only the nickname (BR-RES-06, BR-TASK-37).
      "a.nickname as assignee_name",
      "m.nickname as manager_name",
      "c.nickname as completed_by_name"
    );
}

module.exports = { toTask, taskQuery, iso };
