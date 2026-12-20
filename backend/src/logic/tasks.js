/*
 * Tasks — Business Rules section 2 (Confluence "Membership, tasks, cookies and history", v26),
 * HK-275. In the database a task is "todo" or "done"; the frontend shows TO DO tasks as
 * Available (no assignee) or Assigned.
 *
 * Who may do what:
 *   create / edit / delete / assign / reassign — any manager of the household (BR-TASK-03, 05, 13, 14)
 *   unassign       — any manager, an assigned TO DO task becomes available again (BR-TASK-36, HK-281)
 *   pick up        — any housemate, only a TO DO task without an assignee (BR-TASK-12, 20, 33)
 *   mark as done   — only the assignee (BR-TASK-15, 22, 27); cookies only by the due date (BR-CK-02)
 *   return         — any manager, DONE back to TO DO; the assignee stays unless they left (BR-TASK-17, 26, 32)
 * An assignee cannot give a task back or hand it on (BR-TASK-23). DONE tasks cannot be edited,
 * deleted or assigned (BR-TASK-04, 06, 21).
 *
 * Every change is a guarded update (WHERE status = …), so two conflicting requests cannot both win.
 * manager_id is kept as "created by" for the records; it does not grant any rights.
 *
 * HK-276 / HK-145: each change and its audit record are saved in one transaction (logic/audit.js).
 * Marking as done adds a completion record (task_completion) — the source of the completion date and
 * of the cookies (BR-HIST-01, BR-CK-02); the task points to its latest record. Returning the task
 * clears the pointer, so the cookies stop counting (BR-CK-05); doing it again adds a new record and
 * the latest one decides. The guarded update makes sure one transition gives one record.
 */
const database = require("../database");
const { audit, quoted } = require("./audit");
const { badRequest, conflict, forbidden, notFound } = require("./errors");
const { listMembers, requireMembership } = require("./households");
const { taskQuery, toTask } = require("./taskRows");

const NAME_MAX = 100;
const DESCRIPTION_MAX = 2000;
const COOKIES_MIN = 1;
const COOKIES_MAX = 100;

const MESSAGES = {
  name: "Please enter a task name (max 100 characters)",
  cookies: "The number of cookies must be a whole number from 1 to 100",
  description: "The description can have at most 2000 characters",
  due: "Please enter a valid due date",
  dueInPast: "The due date can’t be in the past",
  notHousemate: "A task can only be assigned to a housemate of this household",
  notManagerCreate: "Only a manager can create tasks",
  notManagerEdit: "Only a manager can edit this task",
  notManagerDelete: "Only a manager can delete this task",
  notManagerAssign: "Only a manager can assign this task",
  notManagerUnassign: "Only a manager can remove the assignee",
  doneNoUnassign: "A task with the status DONE cannot be unassigned",
  doneNoEdit: "A task with the status DONE cannot be edited",
  doneNoDelete: "A task with the status DONE cannot be deleted",
  doneNoAssign: "A task with the status DONE cannot be assigned",
  alreadyAssigned: "This task already has an assignee",
  onlyAssigneeDone: "Only the assignee can mark this task as done",
  assignFirst: "Assign the task before marking it as done",
  alreadyDone: "This task is already done.",
  onlyManagerReturns: "Only a manager can return a completed task",
  notFound: "This task no longer exists"
};

/**
 * BR-TASK-02 / 07 / 31: checks the form; returns the values for the database or throws with texts per field.
 * The due date may not be in the past when a task is created or when its due date is changed.
 */
function validateTask(input = {}, { now = new Date(), previousDue = undefined } = {}) {
  const fields = {};
  const name = typeof input.title === "string" ? input.title.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const rawCookies = input.cookies;
  const cookies = rawCookies === undefined || rawCookies === null || rawCookies === "" ? COOKIES_MIN : Number(rawCookies);
  let due = null;

  if (!name || name.length > NAME_MAX) {
    fields.title = MESSAGES.name;
  }
  if (description.length > DESCRIPTION_MAX) {
    fields.description = MESSAGES.description;
  }
  if (!Number.isInteger(cookies) || cookies < COOKIES_MIN || cookies > COOKIES_MAX) {
    fields.cookies = MESSAGES.cookies;
  }
  if (input.due) {
    due = new Date(input.due);
    const unchanged = previousDue && due.getTime() === new Date(previousDue).getTime();
    if (Number.isNaN(due.getTime())) {
      fields.due = MESSAGES.due;
    } else if (due < now && !unchanged) {
      fields.due = MESSAGES.dueInPast;
    }
  }

  if (Object.keys(fields).length > 0) {
    const first = fields.title || fields.cookies || fields.description || fields.due;
    throw badRequest(first, "invalid", fields);
  }
  return { name, description: description || null, cookies, due_dt: due };
}

async function householdContext(householdId, residentId) {
  const membership = await requireMembership(householdId, residentId);
  return { ...membership, me: Number(residentId), isManager: membership.roles.includes("manager") };
}

function requireManager(ctx, message) {
  if (!ctx.isManager) {
    throw forbidden(message, "not-manager");
  }
}

async function findTaskRow(householdId, taskId) {
  const id = Number(taskId);
  const row = Number.isInteger(id) && id > 0 ? await database("task").where({ id, household_id: householdId }).first() : null;
  if (!row) {
    throw notFound(MESSAGES.notFound);
  }
  return row;
}

async function loadTask(taskId) {
  return toTask(await taskQuery().where("t.id", taskId).first());
}

/** Audit record of a task change (BR-AUD-01 / 02), written with the transaction of the change. */
function auditTask(trx, ctx, taskId, operation, action) {
  return audit(trx, { entity: "task", entityId: taskId, actorId: ctx.me, householdId: ctx.householdId, operation, action });
}

const named = (row) => `task ${quoted(row.name)}`;

async function requireHousemate(householdId, residentId) {
  const id = Number(residentId);
  const members = await listMembers(householdId);
  const member = members.find((item) => item.id === String(id));
  if (!member) {
    throw badRequest(MESSAGES.notHousemate, "not-housemate");
  }
  return member;
}

/** Runs a guarded update; when no row matched, the task changed meanwhile → re-read and explain. */
async function guardedUpdate(trx, row, where, values, explain) {
  const updated = await trx("task").where({ id: row.id, ...where }).update(values);
  if (updated === 0) {
    const current = await trx("task").where({ id: row.id }).first();
    if (!current) {
      throw notFound(MESSAGES.notFound);
    }
    explain(current);
  }
}

/** Task list of a household: tasks, housemates (for assigning) and who the resident is. */
async function listTasks(householdId, residentId) {
  const ctx = await householdContext(householdId, residentId);
  const [rows, members] = await Promise.all([
    taskQuery().where("t.household_id", ctx.householdId).orderBy("t.id"),
    listMembers(ctx.householdId)
  ]);
  const me = members.find((member) => member.id === String(ctx.me));
  return {
    tasks: rows.map(toTask),
    members: members.map(({ id, name, roles }) => ({ id, name, roles })),
    me: { id: me.id, name: me.name },
    isManager: ctx.isManager
  };
}

/** BR-TASK-10 / 11: a manager creates a TO DO task, optionally with an assignee. */
async function createTask(householdId, residentId, input = {}) {
  const ctx = await householdContext(householdId, residentId);
  requireManager(ctx, MESSAGES.notManagerCreate);
  const values = validateTask(input);
  const assignee = input.assigneeId ? await requireHousemate(ctx.householdId, input.assigneeId) : null;

  const id = await database.transaction(async (trx) => {
    const [taskId] = await trx("task").insert({
      ...values,
      household_id: ctx.householdId,
      status: "todo",
      assignee_id: assignee ? Number(assignee.id) : null,
      manager_id: ctx.me
    });
    const to = assignee ? `, assigned to housemate ${assignee.id}` : "";
    await auditTask(trx, ctx, taskId, "create", `Created ${named(values)} for ${values.cookies} cookies${to}`);
    return taskId;
  });
  return loadTask(id);
}

/** BR-TASK-03 / 04: any manager edits name, description, due date and cookies of a TO DO task. */
async function updateTask(householdId, taskId, residentId, input = {}) {
  const ctx = await householdContext(householdId, residentId);
  requireManager(ctx, MESSAGES.notManagerEdit);
  const row = await findTaskRow(ctx.householdId, taskId);
  if (row.status === "done") {
    throw conflict(MESSAGES.doneNoEdit, "done");
  }
  const values = validateTask(input, { previousDue: row.due_dt });
  await database.transaction(async (trx) => {
    await guardedUpdate(trx, row, { status: "todo" }, values, () => {
      throw conflict(MESSAGES.doneNoEdit, "done");
    });
    await auditTask(trx, ctx, row.id, "update", `Edited ${named(values)}`);
  });
  return loadTask(row.id);
}

/** BR-TASK-06: any manager deletes a TO DO task. */
async function deleteTask(householdId, taskId, residentId) {
  const ctx = await householdContext(householdId, residentId);
  requireManager(ctx, MESSAGES.notManagerDelete);
  const row = await findTaskRow(ctx.householdId, taskId);
  if (row.status === "done") {
    throw conflict(MESSAGES.doneNoDelete, "done");
  }
  await database.transaction(async (trx) => {
    const deleted = await trx("task").where({ id: row.id, status: "todo" }).delete();
    if (deleted === 0) {
      const current = await trx("task").where({ id: row.id }).first();
      throw current ? conflict(MESSAGES.doneNoDelete, "done") : notFound(MESSAGES.notFound);
    }
    await auditTask(trx, ctx, row.id, "delete", `Deleted ${named(row)}`);
  });
}

/** BR-TASK-05 / 13 / 14 / 21: any manager assigns or reassigns a TO DO task (also to themselves). */
async function assignTask(householdId, taskId, residentId, assigneeId) {
  const ctx = await householdContext(householdId, residentId);
  requireManager(ctx, MESSAGES.notManagerAssign);
  const row = await findTaskRow(ctx.householdId, taskId);
  if (row.status === "done") {
    throw conflict(MESSAGES.doneNoAssign, "done");
  }
  const assignee = await requireHousemate(ctx.householdId, assigneeId);
  await database.transaction(async (trx) => {
    await guardedUpdate(trx, row, { status: "todo" }, { assignee_id: Number(assignee.id) }, () => {
      throw conflict(MESSAGES.doneNoAssign, "done");
    });
    await auditTask(trx, ctx, row.id, "update", `Assigned ${named(row)} to housemate ${assignee.id}`);
  });
  return loadTask(row.id);
}

/**
 * BR-TASK-36 (HK-281): any manager removes the assignee of a TO DO task; it stays TO DO and can be
 * picked up again. A DONE task must be returned first. If the task has no assignee anymore (another
 * manager was faster), nothing changes and nothing is recorded.
 */
async function unassignTask(householdId, taskId, residentId) {
  const ctx = await householdContext(householdId, residentId);
  requireManager(ctx, MESSAGES.notManagerUnassign);
  const row = await findTaskRow(ctx.householdId, taskId);
  if (row.status === "done") {
    throw conflict(MESSAGES.doneNoUnassign, "done");
  }
  await database.transaction(async (trx) => {
    const updated = await trx("task")
      .where({ id: row.id, status: "todo" })
      .whereNotNull("assignee_id")
      .update({ assignee_id: null });
    if (updated > 0) {
      await auditTask(trx, ctx, row.id, "update", `Removed the assignee of ${named(row)}`);
      return;
    }
    const current = await trx("task").where({ id: row.id }).first();
    if (!current) {
      throw notFound(MESSAGES.notFound);
    }
    if (current.status === "done") {
      throw conflict(MESSAGES.doneNoUnassign, "done");
    }
  });
  return loadTask(row.id);
}

/** BR-TASK-12 / 20 / 33: a housemate picks up a TO DO task without an assignee; only the first one wins. */
async function pickUpTask(householdId, taskId, residentId) {
  const ctx = await householdContext(householdId, residentId);
  const row = await findTaskRow(ctx.householdId, taskId);
  await database.transaction(async (trx) => {
    const updated = await trx("task")
      .where({ id: row.id, status: "todo" })
      .whereNull("assignee_id")
      .update({ assignee_id: ctx.me });
    if (updated === 0) {
      throw conflict(MESSAGES.alreadyAssigned, "already-assigned");
    }
    await auditTask(trx, ctx, row.id, "update", `Picked up ${named(row)}`);
  });
  return loadTask(row.id);
}

/**
 * BR-TASK-15 / 22 / 27, BR-CK-01 / 02, BR-HIST-01: only the assignee marks the task as done. The
 * transition adds a completion record; its time decides the cookies (no due date, or on or before
 * the due date). Returns the task and the credited cookies.
 */
async function markTaskDone(householdId, taskId, residentId, now = new Date()) {
  const ctx = await householdContext(householdId, residentId);
  const row = await findTaskRow(ctx.householdId, taskId);
  if (row.status === "done") {
    throw conflict(MESSAGES.alreadyDone, "done");
  }
  if (!row.assignee_id) {
    throw badRequest(MESSAGES.assignFirst, "no-assignee");
  }
  if (Number(row.assignee_id) !== ctx.me) {
    throw forbidden(MESSAGES.onlyAssigneeDone, "not-assignee");
  }

  const onTime = !row.due_dt || now <= new Date(row.due_dt);
  const credited = onTime ? row.cookies : 0;
  // One transaction: completion record + guarded transition + audit. A second (concurrent) request
  // or a reassignment meanwhile matches no row, so it rolls back and adds no record and no cookies.
  await database.transaction(async (trx) => {
    const [completionId] = await trx("task_completion").insert({
      task_id: row.id,
      household_id: ctx.householdId,
      resident_id: ctx.me,
      cookies: row.cookies,
      due_dt: row.due_dt,
      credited_cookies: credited,
      completed_dt: now
    });
    await guardedUpdate(
      trx,
      row,
      { status: "todo", assignee_id: ctx.me },
      { status: "done", completion_id: completionId },
      (current) => {
        if (current.status === "done") {
          throw conflict(MESSAGES.alreadyDone, "done");
        }
        throw forbidden(MESSAGES.onlyAssigneeDone, "not-assignee");
      }
    );
    const cookies = onTime ? `${credited} cookies credited` : "after the due date, no cookies";
    await auditTask(trx, ctx, row.id, "update", `Marked ${named(row)} as done (${cookies})`);
  });
  return { task: await loadTask(row.id), credited };
}

/**
 * BR-TASK-17 / 26 / 32, BR-CK-05: any manager returns a DONE task to TO DO; the task no longer points
 * to its completion record, so the cookies stop counting (the record itself stays).
 * The assignee stays, unless they are no longer a housemate — then the task is unassigned.
 */
async function returnTask(householdId, taskId, residentId) {
  const ctx = await householdContext(householdId, residentId);
  requireManager(ctx, MESSAGES.onlyManagerReturns);
  const row = await findTaskRow(ctx.householdId, taskId);
  if (row.status === "done") {
    const members = await listMembers(ctx.householdId);
    const assigneeStays = row.assignee_id && members.some((member) => member.id === String(row.assignee_id));
    await database.transaction(async (trx) => {
      const updated = await trx("task")
        .where({ id: row.id, status: "done" })
        .update({ status: "todo", completion_id: null, assignee_id: assigneeStays ? row.assignee_id : null });
      // Already returned by another manager meanwhile: nothing changed, nothing to record.
      if (updated > 0) {
        const unassigned = assigneeStays ? "" : ", unassigned (the assignee left)";
        await auditTask(trx, ctx, row.id, "update", `Returned ${named(row)} to TO DO${unassigned}`);
      }
    });
  }
  return loadTask(row.id);
}

module.exports = {
  MESSAGES,
  validateTask,
  listTasks,
  createTask,
  updateTask,
  deleteTask,
  assignTask,
  unassignTask,
  pickUpTask,
  markTaskDone,
  returnTask
};
