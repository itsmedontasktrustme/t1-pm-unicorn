const { expect } = require("chai");

const { database, requireDatabase } = require("./support/db");
const { signIn } = require("./support/residents");

describe("Leaving, removing, deleting a household and the account (HK-278)", () => {
  requireDatabase();

  let molly;
  let ron;
  let ginny;
  let household;
  let path;

  const join = async (resident, householdId = household.id) => {
    const { code } = (await molly.post(`/api/households/${householdId}/invitation`)).body.invitation;
    expect(await resident.post("/api/invitations/join", { code })).to.have.status(200);
  };
  const recordsOf = (where) => database("audit_record").where(where).orderBy("id");
  const memberIds = async (resident = molly, householdId = household.id) =>
    (await resident.get(`/api/households/${householdId}`)).body.household.members.map((member) => member.id);

  beforeEach(async () => {
    molly = await signIn("Molly Weasley");
    ron = await signIn("Ron Weasley");
    ginny = await signIn("Ginny Weasley");
    household = (await molly.post("/api/households", { name: "The Burrow" })).body.household;
    path = `/api/households/${household.id}`;
    await join(ron);
    await join(ginny);
  });

  describe("leaving (BR-HH-51 … 55, 59)", () => {
    it("a housemate leaves: no access, TO DO tasks lose the assignee, done tasks and cookies stay", async () => {
      const todo = (await molly.post(`${path}/tasks`, { title: "Feed the chickens", assigneeId: ron.id })).body.task;
      const done = (await molly.post(`${path}/tasks`, { title: "De-gnome", cookies: 5, assigneeId: ron.id })).body.task;
      await ron.post(`${path}/tasks/${done.id}/done`);

      expect(await ron.post(`${path}/leave`)).to.have.status(200);

      expect(await ron.get(path)).to.have.status(404);
      expect((await ron.get("/api/households")).body.households).to.have.length(0);
      expect(await memberIds()).to.not.include(ron.id);

      const { tasks } = (await molly.get(path)).body.household;
      expect(tasks.find((task) => task.id === todo.id)).to.include({ status: "available", assigneeId: null });
      expect(tasks.find((task) => task.id === done.id)).to.include({ status: "done", assigneeId: ron.id });

      const history = (await molly.get(`${path}/history`)).body.history;
      expect(history.completed[0]).to.include({ id: done.id, assigneeName: "Ron Weasley", cookies: 5 });
      expect(history.totals).to.deep.include({ id: ron.id, name: "Ron Weasley", cookies: 5 });

      const records = await recordsOf({ household_id: household.id, resident_id: ron.id, operation: "delete" });
      expect(records.map((record) => [record.entity, record.action])).to.deep.equal([["housemate", "Left the household"]]);
      const [unassigned] = await recordsOf({ entity: "task", entity_id: todo.id, resident_id: ron.id });
      expect(unassigned.action).to.include("Unassigned");
    });

    it("the owner cannot leave (BR-HH-52)", async () => {
      const res = await molly.post(`${path}/leave`);
      expect(res).to.have.status(409);
      expect(res.body).to.include({
        code: "owner-cannot-leave",
        error: "The owner cannot leave the household. Hand over the owner role or delete the household first"
      });
      expect(await memberIds()).to.include(molly.id);
    });

    it("a manager loses the role; joining again starts without roles and shows the old cookies (BR-HH-59)", async () => {
      await molly.post(`${path}/members/${ron.id}/role`, { action: "grant-manager" });
      const done = (await molly.post(`${path}/tasks`, { title: "Polish", cookies: 3, assigneeId: ron.id })).body.task;
      await ron.post(`${path}/tasks/${done.id}/done`);
      await ron.post(`${path}/leave`);

      await join(ron);
      const back = (await molly.get(path)).body.household.members.find((member) => member.id === ron.id);
      expect(back).to.deep.equal({ id: ron.id, name: "Ron Weasley", roles: ["housemate"], cookies: 3 });
    });

    it("someone who is not a housemate cannot leave", async () => {
      const outsider = await signIn("Draco Malfoy");
      expect(await outsider.post(`${path}/leave`)).to.have.status(404);
    });
  });

  describe("removing (BR-HH-50, 52, 56, 57)", () => {
    it("the owner removes a housemate and gets the updated household", async () => {
      const todo = (await molly.post(`${path}/tasks`, { title: "Mop", assigneeId: ginny.id })).body.task;
      const res = await molly.delete(`${path}/members/${ginny.id}`);
      expect(res).to.have.status(200);
      expect(res.body.household.members.map((member) => member.id)).to.not.include(ginny.id);
      expect(res.body.household.tasks.find((task) => task.id === todo.id).assigneeId).to.equal(null);
      expect(await ginny.get(path)).to.have.status(404);

      const [record] = await recordsOf({ entity: "housemate", operation: "delete", household_id: household.id });
      expect(record).to.include({ resident_id: Number(molly.id), action: "Removed from the household by the owner" });
    });

    it("only the owner removes; managers cannot", async () => {
      await molly.post(`${path}/members/${ron.id}/role`, { action: "grant-manager" });
      const res = await ron.delete(`${path}/members/${ginny.id}`);
      expect(res).to.have.status(403);
      expect(res.body).to.include({ code: "not-owner", error: "Only the owner can remove a housemate" });
      expect(await memberIds()).to.include(ginny.id);
    });

    it("the owner cannot remove themselves", async () => {
      const res = await molly.delete(`${path}/members/${molly.id}`);
      expect(res).to.have.status(409);
      expect(res.body.code).to.equal("owner-cannot-leave");
    });

    it("removing someone who already left is rejected (BR-HH-57)", async () => {
      await ginny.post(`${path}/leave`);
      const res = await molly.delete(`${path}/members/${ginny.id}`);
      expect(res).to.have.status(409);
      expect(res.body).to.include({ code: "not-housemate", error: "This resident is no longer a housemate of this household" });
    });

    it("two removals at once remove once", async () => {
      const results = await Promise.all([molly.delete(`${path}/members/${ginny.id}`), molly.delete(`${path}/members/${ginny.id}`)]);
      expect(results.map((res) => res.status).sort()).to.deep.equal([200, 409]);
      expect(await recordsOf({ entity: "housemate", operation: "delete", household_id: household.id })).to.have.length(1);
    });

    it("a removed resident can be invited again (BR-HH-56)", async () => {
      await molly.delete(`${path}/members/${ginny.id}`);
      await join(ginny);
      expect(await memberIds()).to.include(ginny.id);
    });
  });

  describe("deleting a household (BR-HH-60 … 65)", () => {
    it("the owner deletes it after typing the name; housemates keep their other households", async () => {
      const other = (await ron.post("/api/households", { name: "Shell Cottage" })).body.household;
      const done = (await molly.post(`${path}/tasks`, { title: "Wash up", cookies: 2, assigneeId: ron.id })).body.task;
      await ron.post(`${path}/tasks/${done.id}/done`);

      expect(await molly.delete(path, { name: "  The Burrow " })).to.have.status(200);

      for (const resident of [molly, ron, ginny]) {
        expect(await resident.get(path)).to.have.status(404);
      }
      expect((await ron.get("/api/households")).body.households.map((item) => item.id)).to.deep.equal([other.id]);
      expect((await ron.get("/api/me/history")).body.history.completed).to.have.length(0);
      expect(await database("task").where({ household_id: household.id })).to.have.length(0);
      expect(await database("invitation").where({ household_id: household.id })).to.have.length(0);

      // Records stay (BR-HH-65, BR-AUD-07).
      expect(await database("task_completion").where({ task_id: done.id })).to.have.length(1);
      const [record] = await recordsOf({ entity: "household", operation: "delete", entity_id: household.id });
      expect(record).to.include({ resident_id: Number(molly.id), action: 'Deleted household "The Burrow" with 1 tasks' });
      expect(await recordsOf({ entity: "housemate", operation: "delete", household_id: household.id })).to.have.length(3);
    });

    it("a wrong name deletes nothing (BR-HH-61)", async () => {
      for (const name of ["The burrow", "", undefined]) {
        const res = await molly.delete(path, name === undefined ? undefined : { name });
        expect(res).to.have.status(400);
        expect(res.body).to.deep.include({ code: "name-mismatch", fields: { name: "The household name does not match" } });
      }
      expect(await molly.get(path)).to.have.status(200);
    });

    it("only the owner deletes (BR-HH-60)", async () => {
      await molly.post(`${path}/members/${ron.id}/role`, { action: "grant-manager" });
      const res = await ron.delete(path, { name: "The Burrow" });
      expect(res).to.have.status(403);
      expect(res.body).to.include({ code: "not-owner", error: "Only the owner can delete this household" });
      expect(await molly.get(path)).to.have.status(200);
    });

    it("outsiders do not learn that the household exists", async () => {
      const outsider = await signIn("Draco Malfoy");
      expect(await outsider.delete(path, { name: "The Burrow" })).to.have.status(404);
    });
  });

  describe("deleting the account (BR-RES-08 … 12)", () => {
    it("the preview lists blocking, deleted and left households", async () => {
      const alone = (await molly.post("/api/households", { name: "Aunt Muriel's" })).body.household;
      const res = await molly.get("/api/me/deletion");
      expect(res.body.deletion).to.deep.equal({
        blocking: [{ id: household.id, name: "The Burrow" }],
        deleted: [{ id: alone.id, name: "Aunt Muriel's" }],
        left: [{ id: household.id, name: "The Burrow" }]
      });
    });

    it("an owner of a household with other housemates cannot delete the account (BR-RES-09)", async () => {
      const res = await molly.delete("/api/me");
      expect(res).to.have.status(409);
      expect(res.body).to.include({ code: "owner-of-households", error: "Hand over the owner role in your households first" });
      expect(await molly.get("/api/me")).to.have.status(200);
    });

    it("deletes own households, leaves the others, keeps the nickname and drops personal data", async () => {
      const alone = (await ron.post("/api/households", { name: "Ron's flat" })).body.household;
      const todo = (await molly.post(`${path}/tasks`, { title: "Feed the owl", assigneeId: ron.id })).body.task;
      const done = (await molly.post(`${path}/tasks`, { title: "De-gnome", cookies: 4, assigneeId: ron.id })).body.task;
      await ron.post(`${path}/tasks/${done.id}/done`);

      expect(await ron.delete("/api/me")).to.have.status(200);

      expect(await molly.get(`/api/households/${alone.id}`)).to.have.status(404);
      expect(await database("household").where({ id: alone.id })).to.have.length(0);
      expect(await memberIds()).to.not.include(ron.id);
      const { tasks } = (await molly.get(path)).body.household;
      expect(tasks.find((task) => task.id === todo.id).assigneeId).to.equal(null);

      const history = (await molly.get(`${path}/history`)).body.history;
      expect(history.completed.find((item) => item.id === done.id)).to.include({ assigneeName: "Ron", cookies: 4 });
      expect(history.totals).to.deep.include({ id: ron.id, name: "Ron", cookies: 4 });

      const row = await database("resident").where({ id: ron.id }).first();
      expect(row).to.include({ name: "Ron", email: null, auth_user_id: null });
      const [record] = await recordsOf({ entity: "resident", entity_id: ron.id, operation: "delete" });
      expect(record.action).to.not.include("Weasley");

      // The old session is no longer a resident; signing in again (POST /api/me) creates a new one.
      expect(await ron.get("/api/me")).to.have.status(401);
      const again = await ron.post("/api/me", { name: "Ron Weasley" });
      expect(again.body.resident.id).to.not.equal(ron.id);
      expect((await ron.get("/api/households")).body.households).to.have.length(0);
    });

    it("after handing over the owner role the account can be deleted", async () => {
      await molly.post(`${path}/members/${ginny.id}/role`, { action: "hand-over-owner" });
      expect((await molly.get("/api/me/deletion")).body.deletion.blocking).to.have.length(0);
      expect(await molly.delete("/api/me")).to.have.status(200);
      expect(await memberIds(ginny)).to.not.include(molly.id);
    });
  });
});
