const { expect } = require("chai");

const { database, requireDatabase } = require("./support/db");
const { signIn } = require("./support/residents");

/** Adds an existing resident to a household directly in the database. */
async function addMember(householdId, resident, { roles = [] } = {}) {
  const [housemateId] = await database("housemate").insert({ household_id: householdId, resident_id: resident.id });
  if (roles.length > 0) {
    await database("housemate_role").insert(roles.map((role) => ({ housemate_id: housemateId, role })));
  }
}

describe("HK-61 / HK-64 / HK-67 households", () => {
  requireDatabase();

  let owner;
  let housemate;
  let stranger;
  let household;

  before(async () => {
    owner = await signIn("Molly Weasley");
    housemate = await signIn("Ginny Weasley");
    stranger = await signIn("Draco Malfoy");
    const res = await owner.post("/api/households", { name: "  The Burrow ", description: "Ottery St Catchpole" });
    household = res.body.household;
    await addMember(household.id, housemate);
  });

  describe("US1 create", () => {
    it("creates the household; the creator is owner and manager", async () => {
      expect(household).to.include({ name: "The Burrow", description: "Ottery St Catchpole" });

      const res = await owner.get(`/api/households/${household.id}`);
      expect(res).to.have.status(200);
      const me = res.body.household.members.find((member) => member.id === owner.id);
      expect(me.roles).to.deep.equal(["owner", "manager"]);
      expect(res.body.household.meId).to.equal(owner.id);
    });

    it("needs a name of at most 20 characters", async () => {
      for (const name of ["", "   ", "x".repeat(21)]) {
        const res = await owner.post("/api/households", { name });
        expect(res).to.have.status(400);
        expect(res.body).to.include({ code: "invalid", error: "Please enter a household name (max 20 characters)" });
        expect(res.body.fields).to.have.property("name");
      }
    });

    it("allows a description of at most 255 characters", async () => {
      const res = await owner.post("/api/households", { name: "Shell Cottage", description: "x".repeat(256) });
      expect(res).to.have.status(400);
      expect(res.body.fields).to.deep.equal({ description: "The description can have at most 255 characters" });
    });
  });

  describe("HK-61 household view", () => {
    it("lists the resident's households", async () => {
      const res = await housemate.get("/api/households");
      expect(res.body.households).to.deep.include({ id: household.id, name: "The Burrow" });
    });

    it("shows members with roles and cookies from DONE tasks", async () => {
      const tasksPath = `/api/households/${household.id}/tasks`;
      const done = (await owner.post(tasksPath, { title: "De-gnome the garden", cookies: 5, assigneeId: housemate.id })).body.task;
      await owner.post(tasksPath, { title: "Feed the chickens", cookies: 3, assigneeId: housemate.id });
      await housemate.post(`${tasksPath}/${done.id}/done`);

      const res = await housemate.get(`/api/households/${household.id}`);
      const { members, tasks } = res.body.household;
      expect(members.map((member) => member.name)).to.deep.equal(["Molly Weasley", "Ginny Weasley"]);
      expect(members[1]).to.deep.include({ roles: ["housemate"], cookies: 5 });
      expect(tasks.map((task) => [task.title, task.status])).to.deep.equal([
        ["De-gnome the garden", "done"],
        ["Feed the chickens", "assigned"]
      ]);
    });

    it("is not found for someone who is not a member", async () => {
      for (const path of [`/api/households/${household.id}`, "/api/households/999999999", "/api/households/abc"]) {
        const res = await stranger.get(path);
        expect(res).to.have.status(404);
        expect(res.body).to.include({ ok: false, code: "not-found" });
      }
    });


  });

  describe("HK-67 profiles", () => {
    it("shows the resident's roles and cookies in each household", async () => {
      const res = await housemate.get("/api/me/households");
      expect(res.body.memberships).to.deep.equal([{ id: household.id, name: "The Burrow", roles: ["housemate"], cookies: 5 }]);
    });

    it("shows a housemate's profile with current and completed tasks", async () => {
      const res = await owner.get(`/api/households/${household.id}/members/${housemate.id}`);
      const { profile } = res.body;
      expect(profile.member.name).to.equal("Ginny Weasley");
      expect(profile.viewerIsOwner).to.equal(true);
      expect(profile.stats).to.deep.equal({ assignedNow: 1, done: 1, doneThisWeek: 1 });
    });

    it("does not show a profile of someone outside the household", async () => {
      const res = await owner.get(`/api/households/${household.id}/members/${stranger.id}`);
      expect(res).to.have.status(404);
    });
  });
});

describe("HK-105 owner edits the household (BR-HH-15)", () => {
  requireDatabase();

  let owner;
  let manager;
  let housemate;
  let stranger;
  let household;
  let audited;
  let fetchBefore;

  const path = () => `/api/households/${household.id}`;
  const stored = () => database("household").where({ id: household.id }).first();

  before(async () => {
    owner = await signIn("Arthur Weasley");
    manager = await signIn("Percy Weasley");
    housemate = await signIn("Fred Weasley");
    stranger = await signIn("Lucius Malfoy");
  });

  beforeEach(async () => {
    household = (await owner.post("/api/households", { name: "The Burrow", description: "Ottery St Catchpole" })).body.household;
    await addMember(household.id, manager, { roles: ["manager"] });
    await addMember(household.id, housemate);

    // Records what the backend sends to the audit service (the stub from support/setup.js answers).
    audited = [];
    fetchBefore = global.fetch;
    global.fetch = async (input, options = {}) => {
      const record = String(input).startsWith("http://audit.test/api/audit") && options.method === "POST"
        ? JSON.parse(options.body)
        : null;
      // Domain records only: every request without one is also logged as component "http".
      if (record && record.component !== "http") {
        audited.push(record);
      }
      return fetchBefore(input, options);
    };
  });

  afterEach(() => {
    global.fetch = fetchBefore;
  });

  it("the owner changes the name and description; the edit is audited", async () => {
    const res = await owner.patch(path(), { name: "  Shell Cottage ", description: " By the sea " });
    expect(res).to.have.status(200);
    expect(res.body.household).to.deep.equal({ id: household.id, name: "Shell Cottage", description: "By the sea" });
    expect(await stored()).to.include({ name: "Shell Cottage", description: "By the sea" });

    const seen = await housemate.get(path());
    expect(seen.body.household).to.include({ name: "Shell Cottage", description: "By the sea" });

    expect(audited).to.have.length(1);
    expect(audited[0]).to.deep.include({
      component: "household",
      action: 'Renamed household "The Burrow" to "Shell Cottage", changed the description'
    });
    expect(audited[0].details).to.deep.equal({
      entityId: Number(household.id),
      actorId: Number(owner.id),
      householdId: Number(household.id),
      operation: "update"
    });
  });

  it("an empty description is stored as NULL (BR-HH-12)", async () => {
    const res = await owner.patch(path(), { name: "The Burrow", description: "   " });
    expect(res.body.household).to.deep.equal({ id: household.id, name: "The Burrow", description: "" });
    expect((await stored()).description).to.equal(null);
    expect(audited[0].action).to.equal("Removed the description");
  });

  it("uses the same validation as creating a household (BR-HH-11, 12)", async () => {
    for (const name of ["", "   ", "x".repeat(21)]) {
      const res = await owner.patch(path(), { name, description: "Ottery St Catchpole" });
      expect(res).to.have.status(400);
      expect(res.body).to.include({ code: "invalid", error: "Please enter a household name (max 20 characters)" });
      expect(res.body.fields).to.have.property("name");
    }

    const long = await owner.patch(path(), { name: "The Burrow", description: "x".repeat(256) });
    expect(long).to.have.status(400);
    expect(long.body.fields).to.deep.equal({ description: "The description can have at most 255 characters" });

    const edge = await owner.patch(path(), { name: "x".repeat(20), description: "y".repeat(255) });
    expect(edge).to.have.status(200);

    expect(audited).to.have.length(1);
  });

  it("the name does not have to be unique (BR-HH-11)", async () => {
    const other = (await owner.post("/api/households", { name: "Grimmauld Place" })).body.household;
    const res = await owner.patch(path(), { name: "Grimmauld Place", description: "" });
    expect(res).to.have.status(200);
    expect((await owner.get(`/api/households/${other.id}`)).body.household.name).to.equal("Grimmauld Place");
    expect((await stored()).name).to.equal("Grimmauld Place");
  });

  it("only the owner can edit; managers and housemates get 403 and nothing changes", async () => {
    for (const someone of [manager, housemate]) {
      const res = await someone.patch(path(), { name: "Hijacked", description: "" });
      expect(res).to.have.status(403);
      expect(res.body).to.include({ ok: false, code: "not-owner", error: "Only the owner can edit this household" });
    }
    expect(await stored()).to.include({ name: "The Burrow", description: "Ottery St Catchpole" });
    expect(audited).to.have.length(0);
  });

  it("someone outside the household does not learn that it exists (404)", async () => {
    for (const target of [path(), "/api/households/999999999", "/api/households/abc"]) {
      const res = await stranger.patch(target, { name: "Malfoy Manor", description: "" });
      expect(res).to.have.status(404);
      expect(res.body).to.include({ ok: false, code: "not-found" });
    }
    expect((await stored()).name).to.equal("The Burrow");
  });

  it("after a hand-over only the new owner can edit (BR-HH-34)", async () => {
    const handOver = await owner.post(`${path()}/members/${manager.id}/role`, { action: "hand-over-owner" });
    expect(handOver).to.have.status(200);

    expect(await owner.patch(path(), { name: "Old owner", description: "" })).to.have.status(403);
    const res = await manager.patch(path(), { name: "New owner", description: "" });
    expect(res).to.have.status(200);
    expect((await stored()).name).to.equal("New owner");
  });

  it("a deleted household cannot be edited (404)", async () => {
    await owner.delete(path(), { name: "The Burrow" });
    const res = await owner.patch(path(), { name: "Ghost", description: "" });
    expect(res).to.have.status(404);
  });
});

describe("HK-97 invalid request body", () => {
  it("answers 400 with a clear text for broken JSON", async () => {
    const chai = require("chai");
    const { app } = require("./support/residents");
    const res = await chai
      .request(app)
      .post("/api/households")
      .set("Content-Type", "application/json")
      .send("{ not json");
    expect(res).to.have.status(400);
    expect(res.body).to.include({ ok: false, code: "invalid", error: "The request is not valid JSON." });
  });
});
