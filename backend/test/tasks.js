const { expect } = require("chai");

const { database, requireDatabase } = require("./support/db");
const { signIn } = require("./support/residents");

const DAY = 24 * 60 * 60 * 1000;

describe("Tasks (Business Rules section 2, HK-275)", () => {
  requireDatabase();

  let owner; // owner and manager
  let ron; // second manager
  let ginny; // housemate
  let stranger;
  let household;
  let base;

  const create = (by, body) => by.post(base, body);
  const act = (by, task, action, body) => by.post(`${base}/${task.id}/${action}`, body);

  beforeEach(async () => {
    owner = await signIn("Molly Weasley");
    ron = await signIn("Ron Weasley");
    ginny = await signIn("Ginny Weasley");
    stranger = await signIn("Draco Malfoy");
    household = (await owner.post("/api/households", { name: "The Burrow" })).body.household;
    base = `/api/households/${household.id}/tasks`;
    for (const resident of [ron, ginny]) {
      await database("housemate").insert({ household_id: household.id, resident_id: resident.id });
    }
    await owner.post(`/api/households/${household.id}/members/${ron.id}/role`, { action: "grant-manager" });
  });

  describe("create (BR-TASK-02, 03, 07, 10, 11, 31)", () => {
    it("a manager creates a TO DO task; cookies 1 by default", async () => {
      const res = await create(owner, { title: " De-gnome the garden ", description: "All of them" });
      expect(res).to.have.status(200);
      expect(res.body.task).to.include({ title: "De-gnome the garden", status: "available", cookies: 1, assigneeId: null });
    });

    it("can assign right away to a housemate, also to themselves", async () => {
      const res = await create(owner, { title: "Feed the chickens", assigneeId: ginny.id, cookies: 3 });
      expect(res.body.task).to.include({ status: "assigned", assigneeId: ginny.id, assigneeName: "Ginny Weasley", cookies: 3 });
    });

    it("texts per field", async () => {
      const res = await create(owner, { title: "", cookies: 101, description: "x".repeat(2001) });
      expect(res).to.have.status(400);
      expect(res.body.fields).to.deep.equal({
        title: "Please enter a task name (max 100 characters)",
        cookies: "The number of cookies must be a whole number from 1 to 100",
        description: "The description can have at most 2000 characters"
      });
      for (const cookies of [0, 2.5, "abc"]) {
        expect((await create(owner, { title: "x", cookies })).body.fields).to.have.property("cookies");
      }
      expect(await create(owner, { title: "x".repeat(101) })).to.have.status(400);
      expect(await create(owner, { title: "x", cookies: 100 })).to.have.status(200);
    });

    it("BR-TASK-31: the due date cannot be in the past", async () => {
      const res = await create(owner, { title: "Yesterday", due: new Date(Date.now() - DAY).toISOString() });
      expect(res).to.have.status(400);
      expect(res.body.fields).to.deep.equal({ due: "The due date can’t be in the past" });
    });

    it("the assignee must be a housemate of this household", async () => {
      const res = await create(owner, { title: "Mop", assigneeId: stranger.id });
      expect(res).to.have.status(400);
      expect(res.body.error).to.equal("A task can only be assigned to a housemate of this household");
    });

    it("a housemate cannot create tasks; a stranger does not see the household", async () => {
      const res = await create(ginny, { title: "Mop" });
      expect(res).to.have.status(403);
      expect(res.body.error).to.equal("Only a manager can create tasks");
      expect(await create(stranger, { title: "Mop" })).to.have.status(404);
      expect(await stranger.get(base)).to.have.status(404);
    });
  });

  describe("edit and delete (BR-TASK-03, 04, 06)", () => {
    let task;
    beforeEach(async () => {
      task = (await create(owner, { title: "Wash the dishes", cookies: 2 })).body.task;
    });

    it("a second manager edits and deletes a task created by another manager", async () => {
      // DATETIME keeps whole seconds.
      const due = new Date(Math.ceil((Date.now() + DAY) / 1000) * 1000).toISOString();
      const edit = await ron.patch(`${base}/${task.id}`, { title: "Wash and dry the dishes", cookies: 4, due });
      expect(edit).to.have.status(200);
      expect(edit.body.task).to.include({ title: "Wash and dry the dishes", cookies: 4, due });

      expect(await ron.delete(`${base}/${task.id}`)).to.have.status(200);
      const gone = await owner.patch(`${base}/${task.id}`, { title: "x" });
      expect(gone).to.have.status(404);
      expect(gone.body.error).to.equal("This task no longer exists");
    });

    it("a housemate cannot edit or delete", async () => {
      const edit = await ginny.patch(`${base}/${task.id}`, { title: "Mine now" });
      expect(edit).to.have.status(403);
      expect(edit.body.error).to.equal("Only a manager can edit this task");
      const del = await ginny.delete(`${base}/${task.id}`);
      expect(del).to.have.status(403);
      expect(del.body.error).to.equal("Only a manager can delete this task");
    });

    it("an unchanged past due date may stay when editing", async () => {
      await database("task").where({ id: task.id }).update({ due_dt: new Date(Date.now() - DAY) });
      const { body } = await owner.get(base);
      const due = body.tasks.find((item) => item.id === task.id).due;
      expect(await owner.patch(`${base}/${task.id}`, { title: "Still late", due })).to.have.status(200);
    });

    it("a DONE task cannot be edited or deleted", async () => {
      await act(owner, task, "assign", { assigneeId: ginny.id });
      await act(ginny, task, "done");
      const edit = await owner.patch(`${base}/${task.id}`, { title: "New" });
      expect(edit.body.error).to.equal("A task with the status DONE cannot be edited");
      const del = await owner.delete(`${base}/${task.id}`);
      expect(del.body.error).to.equal("A task with the status DONE cannot be deleted");
    });
  });

  describe("assign (BR-TASK-05, 13, 14, 21, 23)", () => {
    let task;
    beforeEach(async () => {
      task = (await create(owner, { title: "Polish the clock" })).body.task;
    });

    it("any manager assigns and reassigns; the status stays TO DO", async () => {
      expect((await act(ron, task, "assign", { assigneeId: ginny.id })).body.task).to.include({ status: "assigned", assigneeId: ginny.id });
      expect((await act(owner, task, "assign", { assigneeId: ron.id })).body.task).to.include({ assigneeId: ron.id });
    });

    it("a housemate cannot assign, not even a task assigned to them (no handing on)", async () => {
      await act(owner, task, "assign", { assigneeId: ginny.id });
      const res = await act(ginny, task, "assign", { assigneeId: ron.id });
      expect(res).to.have.status(403);
      expect(res.body.error).to.equal("Only a manager can assign this task");
    });

    it("there is no give back or hand over any more", async () => {
      await act(owner, task, "assign", { assigneeId: ginny.id });
      expect(await act(ginny, task, "give-back")).to.have.status(404);
      expect(await act(owner, task, "hand-over", { managerId: ron.id })).to.have.status(404);
    });

    it("not a DONE task, only a housemate", async () => {
      expect((await act(owner, task, "assign", { assigneeId: stranger.id })).body.error).to.equal(
        "A task can only be assigned to a housemate of this household"
      );
      await act(owner, task, "assign", { assigneeId: ginny.id });
      await act(ginny, task, "done");
      expect((await act(owner, task, "assign", { assigneeId: ron.id })).body.error).to.equal(
        "A task with the status DONE cannot be assigned"
      );
    });
  });

  describe("pick up (BR-TASK-12, 20, 33)", () => {
    it("a housemate picks up a task without an assignee", async () => {
      const task = (await create(owner, { title: "Water the plants" })).body.task;
      expect((await act(ginny, task, "pick-up")).body.task).to.include({ assigneeId: ginny.id, status: "assigned" });
    });

    it("two at the same time: only the first one gets it", async () => {
      const task = (await create(owner, { title: "Water the plants" })).body.task;
      const [first, second] = await Promise.all([act(ginny, task, "pick-up"), act(ron, task, "pick-up")]);
      const statuses = [first.status, second.status].sort();
      expect(statuses).to.deep.equal([200, 409]);
      const loser = first.status === 409 ? first : second;
      expect(loser.body.error).to.equal("This task already has an assignee");
    });
  });

  describe("mark as done (BR-TASK-15, 22, 27, BR-CK-01, 02)", () => {
    it("only the assignee marks it done and gets the cookies", async () => {
      const task = (await create(owner, { title: "Sweep", cookies: 5, assigneeId: ginny.id })).body.task;

      const notAssignee = await act(owner, task, "done");
      expect(notAssignee).to.have.status(403);
      expect(notAssignee.body.error).to.equal("Only the assignee can mark this task as done");

      const res = await act(ginny, task, "done");
      expect(res.body.credited).to.equal(5);
      expect(res.body.task).to.include({ status: "done", creditedCookies: 5, markedById: ginny.id });
    });

    it("a task without an assignee cannot be marked as done", async () => {
      const task = (await create(owner, { title: "Sweep" })).body.task;
      const res = await act(owner, task, "done");
      expect(res).to.have.status(400);
      expect(res.body.error).to.equal("Assign the task before marking it as done");
    });

    it("no cookies when it is done after the due date", async () => {
      const task = (await create(owner, { title: "Late laundry", cookies: 4, assigneeId: ginny.id })).body.task;
      await database("task").where({ id: task.id }).update({ due_dt: new Date(Date.now() - DAY) });
      expect((await act(ginny, task, "done")).body.credited).to.equal(0);
    });

    it("two done requests at the same time credit only once", async () => {
      const task = (await create(owner, { title: "Iron", cookies: 3, assigneeId: ginny.id })).body.task;
      const results = await Promise.all([act(ginny, task, "done"), act(ginny, task, "done")]);
      expect(results.map((res) => res.status).sort()).to.deep.equal([200, 409]);
      const view = await ginny.get(`/api/households/${household.id}`);
      expect(view.body.household.members.find((member) => member.id === ginny.id).cookies).to.equal(3);
    });

    it("a reassignment meanwhile wins over a stale done", async () => {
      const task = (await create(owner, { title: "Iron", assigneeId: ginny.id })).body.task;
      await act(owner, task, "assign", { assigneeId: ron.id });
      const res = await act(ginny, task, "done");
      expect(res).to.have.status(403);
      expect(res.body.error).to.equal("Only the assignee can mark this task as done");
    });
  });

  describe("return (BR-TASK-17, 26, 32)", () => {
    it("any manager returns a DONE task; the assignee stays, cookies no longer count", async () => {
      const task = (await create(owner, { title: "Iron", cookies: 3, assigneeId: ginny.id })).body.task;
      await act(ginny, task, "done");

      const housemate = await act(ginny, task, "return");
      expect(housemate).to.have.status(403);
      expect(housemate.body.error).to.equal("Only a manager can return a completed task");

      const res = await act(ron, task, "return");
      expect(res.body.task).to.include({ status: "assigned", assigneeId: ginny.id, creditedCookies: 0, completedAt: null });
      const view = await ginny.get(`/api/households/${household.id}`);
      expect(view.body.household.members.find((member) => member.id === ginny.id).cookies).to.equal(0);
    });

    it("if the assignee is no longer a housemate, the returned task has no assignee", async () => {
      const task = (await create(owner, { title: "Iron", assigneeId: ginny.id })).body.task;
      await act(ginny, task, "done");
      await database("housemate").where({ household_id: household.id, resident_id: ginny.id }).delete();

      const res = await act(owner, task, "return");
      expect(res.body.task).to.include({ status: "available", assigneeId: null });
    });
  });

  it("list: tasks, housemates and who the resident is", async () => {
    await create(owner, { title: "One" });
    const res = await ginny.get(base);
    expect(res.body.tasks.map((task) => task.title)).to.deep.equal(["One"]);
    expect(res.body.me).to.deep.equal({ id: ginny.id, name: "Ginny Weasley" });
    expect(res.body.isManager).to.equal(false);
    expect(res.body.members).to.have.length(3);
  });

  it("BR-HH-41: removing the manager role keeps their assigned tasks with them", async () => {
    const task = (await create(owner, { title: "Ron's task", assigneeId: ron.id })).body.task;
    await owner.post(`/api/households/${household.id}/members/${ron.id}/role`, { action: "remove-manager" });
    const res = await act(ron, task, "done");
    expect(res).to.have.status(200);
  });
  describe("unassign (BR-TASK-36, HK-281)", () => {
    it("any manager removes the assignee; the task stays TO DO and can be picked up again", async () => {
      const task = (await create(owner, { title: "Feed the chickens", assigneeId: ginny.id })).body.task;
      const res = await act(ron, task, "unassign");
      expect(res).to.have.status(200);
      expect(res.body.task).to.include({ status: "available", assigneeId: null });

      const picked = await act(ginny, task, "pick-up");
      expect(picked.body.task).to.include({ status: "assigned", assigneeId: ginny.id });
    });

    it("a housemate who is not a manager cannot remove the assignee, not even their own", async () => {
      const task = (await create(owner, { title: "Wash up", assigneeId: ginny.id })).body.task;
      const res = await act(ginny, task, "unassign");
      expect(res).to.have.status(403);
      expect(res.body).to.include({ code: "not-manager", error: "Only a manager can remove the assignee" });
      expect(await act(stranger, task, "unassign")).to.have.status(403);
    });

    it("a DONE task must be returned before the assignee can be removed", async () => {
      const task = (await create(owner, { title: "Mow the lawn", assigneeId: ginny.id })).body.task;
      await act(ginny, task, "done");
      const res = await act(owner, task, "unassign");
      expect(res).to.have.status(409);
      expect(res.body).to.include({ code: "done", error: "A task with the status DONE cannot be unassigned" });

      await act(owner, task, "return");
      expect((await act(owner, task, "unassign")).body.task).to.include({ status: "available", assigneeId: null });
    });

    it("two managers at the same time: both succeed, the task ends up available once", async () => {
      const task = (await create(owner, { title: "Polish the clock", assigneeId: ginny.id })).body.task;
      const results = await Promise.all([act(owner, task, "unassign"), act(ron, task, "unassign")]);
      expect(results.map((res) => res.status)).to.deep.equal([200, 200]);
      const row = await database("task").where({ id: task.id }).first();
      expect(row).to.include({ status: "todo", assignee_id: null });
    });

    it("unassigning and marking as done at the same time leave a valid task", async () => {
      const task = (await create(owner, { title: "Clean the attic", assigneeId: ginny.id })).body.task;
      const [unassigned, done] = await Promise.all([act(owner, task, "unassign"), act(ginny, task, "done")]);
      const row = await database("task").where({ id: task.id }).first();
      if (row.status === "done") {
        // Done first: the task keeps its assignee and the unassign is refused.
        expect(done).to.have.status(200);
        expect(unassigned).to.have.status(409);
        expect(String(row.assignee_id)).to.equal(String(ginny.id));
      } else {
        // Unassigned first: the task is available and cannot be marked as done.
        expect(unassigned).to.have.status(200);
        expect(done.status).to.be.within(400, 409);
        expect(row.assignee_id).to.equal(null);
      }
    });

    it("an unknown task is rejected", async () => {
      expect(await act(owner, { id: 999999 }, "unassign")).to.have.status(404);
    });
  });
});
