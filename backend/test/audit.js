const { expect } = require("chai");
const { database, requireDatabase } = require("./support/db");
const { signIn } = require("./support/residents");

const DAY = 24 * 60 * 60 * 1000;

describe("Task completion history (HK-145)", () => {
  requireDatabase();

  let owner;
  let ginny;
  let household;
  let base;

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

  it("done → returned → done uses the latest completion date and cookies", async () => {
    const task = (await owner.post(base, { title: "De-gnome", cookies: 5, assigneeId: ginny.id })).body.task;
    const done = await ginny.post(`${base}/${task.id}/done`);
    expect(await cookiesOf(ginny)).to.equal(5);

    await owner.post(`${base}/${task.id}/return`);
    expect(await cookiesOf(ginny)).to.equal(0);
    await database("task").where({ id: task.id }).update({ due_dt: new Date(Date.now() - DAY) });
    const again = await ginny.post(`${base}/${task.id}/done`);
    expect(again.body.credited).to.equal(0);

    const records = await completionsOf(task.id);
    expect(records.map((record) => record.credited_cookies)).to.deep.equal([5, 0]);
    expect(again.body.task.completedAt).to.equal(new Date(records[1].completed_dt).toISOString());
    expect(new Date(again.body.task.completedAt) >= new Date(done.body.task.completedAt)).to.equal(true);
  });

  it("completion records are append-only", async () => {
    const task = (await owner.post(base, { title: "Wash up", assigneeId: ginny.id })).body.task;
    await ginny.post(`${base}/${task.id}/done`);
    let updateError;
    let deleteError;
    try { await database("task_completion").where({ task_id: task.id }).update({ credited_cookies: 0 }); } catch (error) { updateError = error; }
    try { await database("task_completion").where({ task_id: task.id }).delete(); } catch (error) { deleteError = error; }
    expect(updateError.message).to.match(/cannot be changed/);
    expect(deleteError.message).to.match(/cannot be deleted/);
  });

  it("concurrent done requests create one completion", async () => {
    const task = (await owner.post(base, { title: "Clean the oven", cookies: 4, assigneeId: ginny.id })).body.task;
    const results = await Promise.all([1, 2, 3].map(() => ginny.post(`${base}/${task.id}/done`)));
    expect(results.map((res) => res.status).sort()).to.deep.equal([200, 409, 409]);
    expect(await completionsOf(task.id)).to.have.length(1);
  });
});
