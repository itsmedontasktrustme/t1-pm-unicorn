const { expect } = require("chai");

const { audit } = require("../src/logic/audit");
const { database, requireDatabase } = require("./support/db");
const { app, signIn } = require("./support/residents");
const chai = require("chai");

const DAY = 24 * 60 * 60 * 1000;

/** The error message of a rejected promise (chai-as-promised is not installed). */
async function failure(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the promise to be rejected");
}

describe("System audit and task completion history (HK-276, HK-145)", () => {
  requireDatabase();

  let owner;
  let ginny;
  let household;
  let base;

  const recordsOf = (where) => database("audit_record").where(where).orderBy("id");
  const completionsOf = (taskId) => database("task_completion").where({ task_id: taskId }).orderBy("id");
  const cookiesOf = async (resident) => {
    const { members } = (await owner.get(`/api/households/${household.id}`)).body.household;
    return members.find((member) => member.id === resident.id).cookies;
  };

  beforeEach(async () => {
    owner = await signIn("Molly Weasley");
    ginny = await signIn("Ginny Weasley");
    household = (await owner.post("/api/households", { name: "The Burrow" })).body.household;
    base = `/api/households/${household.id}/tasks`;
    const { code } = (await owner.post(`/api/households/${household.id}/invitation`)).body.invitation;
    await ginny.post("/api/invitations/join", { code });
  });

  describe("audit records (BR-AUD-01 / 02 / 05)", () => {
    it("the first sign-in creates the resident; the actor is the resident", async () => {
      const [record] = await recordsOf({ entity: "resident", entity_id: ginny.id });
      expect(record).to.include({ operation: "create", resident_id: Number(ginny.id), household_id: null });
      expect(record.action).to.not.include("Ginny"); // no personal data in records that outlive the account
    });

    it("creating a household records the household and the owner's membership", async () => {
      const records = await recordsOf({ household_id: household.id, resident_id: owner.id });
      expect(records.slice(0, 2).map((record) => [record.entity, record.operation, record.action])).to.deep.equal([
        ["household", "create", 'Created household "The Burrow"'],
        ["housemate", "create", "Joined as the owner and a manager"]
      ]);
    });

    it("an invitation: created by the owner, used and joined by the resident", async () => {
      const records = await recordsOf({ household_id: household.id });
      const summary = records.map((record) => [record.entity, record.operation, String(record.resident_id)]);
      expect(summary).to.deep.include.members([
        ["invitation", "create", owner.id],
        ["invitation", "update", ginny.id],
        ["housemate", "create", ginny.id]
      ]);
    });

    it("role changes are housemate updates by the owner", async () => {
      await owner.post(`/api/households/${household.id}/members/${ginny.id}/role`, { action: "grant-manager" });
      const [record] = await recordsOf({ household_id: household.id, entity: "housemate", operation: "update" });
      expect(record).to.include({ resident_id: Number(owner.id), action: "Granted the manager role" });
    });

    it("every task change has its record with the actor from the token", async () => {
      const task = (await owner.post(base, { title: "Feed the chickens", cookies: 3 })).body.task;
      await owner.patch(`${base}/${task.id}`, { title: "Feed the hens", cookies: 3 });
      await ginny.post(`${base}/${task.id}/pick-up`);
      await ginny.post(`${base}/${task.id}/done`);
      await owner.post(`${base}/${task.id}/return`);
      const other = (await owner.post(base, { title: "Mop" })).body.task;
      await owner.delete(`${base}/${other.id}`);

      const records = await recordsOf({ entity: "task", entity_id: task.id });
      expect(records.map((record) => [record.operation, String(record.resident_id), record.action])).to.deep.equal([
        ["create", owner.id, 'Created task "Feed the chickens" for 3 cookies'],
        ["update", owner.id, 'Edited task "Feed the hens"'],
        ["update", ginny.id, 'Picked up task "Feed the hens"'],
        ["update", ginny.id, 'Marked task "Feed the hens" as done (3 cookies credited)'],
        ["update", owner.id, 'Returned task "Feed the hens" to TO DO']
      ]);
      const [deleted] = await recordsOf({ entity: "task", entity_id: other.id, operation: "delete" });
      expect(deleted).to.include({ action: 'Deleted task "Mop"', household_id: Number(household.id) });
    });

    it("BR-AUD-04: refused changes leave no record", async () => {
      const before = (await recordsOf({ household_id: household.id })).length;
      expect(await ginny.post(base, { title: "Not allowed" })).to.have.status(403);
      expect(await owner.post(base, { title: "" })).to.have.status(400);
      expect((await recordsOf({ household_id: household.id })).length).to.equal(before);
    });

    it("a change and its record are saved together or not at all", async () => {
      const failing = database.transaction(async (trx) => {
        await trx("task").insert({ household_id: household.id, name: "Half saved", status: "todo" });
        await audit(trx, { entity: "unknown", entityId: 1, actorId: owner.id, operation: "create" });
      });
      expect((await failure(failing)).message).to.include("Unknown audit record");
      expect(await database("task").where({ household_id: household.id, name: "Half saved" })).to.have.length(0);
    });
  });

  describe("records cannot be changed and outlive the household (BR-AUD-03 / 07, BR-HIST-02)", () => {
    it("the database refuses to change or delete audit and completion records", async () => {
      const task = (await owner.post(base, { title: "Wash up", assigneeId: ginny.id })).body.task;
      await ginny.post(`${base}/${task.id}/done`);
      for (const table of ["audit_record", "task_completion"]) {
        const where = table === "audit_record" ? { household_id: household.id } : { task_id: task.id };
        expect((await failure(database(table).where(where).update({ household_id: 1 }))).message).to.match(/cannot be changed/);
        expect((await failure(database(table).where(where).delete())).message).to.match(/cannot be deleted/);
      }
    });

    it("clients have no endpoint to write or read audit records", async () => {
      for (const path of ["/api/audit", `/api/households/${household.id}/audit`]) {
        expect(await owner.post(path, { entity: "task", action: "fake" })).to.have.status(404);
        expect(await owner.get(path)).to.have.status(404);
      }
    });

    it("records stay after the household is deleted", async () => {
      const task = (await owner.post(base, { title: "Wash up", assigneeId: ginny.id })).body.task;
      await ginny.post(`${base}/${task.id}/done`);
      const audits = (await recordsOf({ household_id: household.id })).length;
      await database("household").where({ id: household.id }).delete();
      expect(await recordsOf({ household_id: household.id })).to.have.length(audits);
      expect(await completionsOf(task.id)).to.have.length(1);
    });
  });

  describe("completion history decides the date and the cookies (BR-HIST-01, BR-CK-02 / 05)", () => {
    it("done → returned → done: one record per transition, the latest decides", async () => {
      const task = (await owner.post(base, { title: "De-gnome", cookies: 5, assigneeId: ginny.id })).body.task;
      const done = await ginny.post(`${base}/${task.id}/done`);
      expect(await cookiesOf(ginny)).to.equal(5);

      await owner.post(`${base}/${task.id}/return`);
      expect(await cookiesOf(ginny)).to.equal(0);
      const history = (await ginny.get(`/api/households/${household.id}/history`)).body.history;
      expect(history.completed.map((item) => item.id)).to.not.include(task.id);

      // Late the second time: the latest completion counts, so no cookies.
      await database("task").where({ id: task.id }).update({ due_dt: new Date(Date.now() - DAY) });
      const again = await ginny.post(`${base}/${task.id}/done`);
      expect(again.body.credited).to.equal(0);
      expect(await cookiesOf(ginny)).to.equal(0);

      const records = await completionsOf(task.id);
      expect(records.map((record) => record.credited_cookies)).to.deep.equal([5, 0]);
      expect(again.body.task.completedAt).to.equal(new Date(records[1].completed_dt).toISOString());
      expect(new Date(again.body.task.completedAt) >= new Date(done.body.task.completedAt)).to.equal(true);
    });

    it("concurrent and repeated done requests add one record and one reward", async () => {
      const task = (await owner.post(base, { title: "Clean the oven", cookies: 4, assigneeId: ginny.id })).body.task;
      const results = await Promise.all([1, 2, 3].map(() => ginny.post(`${base}/${task.id}/done`)));
      expect(results.map((res) => res.status).sort()).to.deep.equal([200, 409, 409]);
      expect(await ginny.post(`${base}/${task.id}/done`)).to.have.status(409);

      expect(await completionsOf(task.id)).to.have.length(1);
      expect(await recordsOf({ entity: "task", entity_id: task.id, resident_id: ginny.id })).to.have.length(1);
      expect(await cookiesOf(ginny)).to.equal(4);
    });

    it("concurrent returns record one change", async () => {
      const task = (await owner.post(base, { title: "Dust", assigneeId: ginny.id })).body.task;
      await ginny.post(`${base}/${task.id}/done`);
      await Promise.all([owner.post(`${base}/${task.id}/return`), owner.post(`${base}/${task.id}/return`)]);
      const returns = (await recordsOf({ entity: "task", entity_id: task.id })).filter((record) => record.action.startsWith("Returned"));
      expect(returns).to.have.length(1);
    });
  });

  it("the frontend activity log stays separate (table history)", async () => {
    const res = await chai.request(app).post("/api/history/action").set("Authorization", owner.auth).send({ component: "Tasks", action: "click" });
    expect(res).to.have.status(200);
    expect(await recordsOf({ action: "click" })).to.have.length(0);
  });
});
