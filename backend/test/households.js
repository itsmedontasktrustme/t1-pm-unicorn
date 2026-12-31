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
      expect(household.name).to.equal("The Burrow");
      expect(household).not.to.have.property("description");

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

    it("requires names to be unique per owner, ignoring case and outer whitespace", async () => {
      const res = await owner.post("/api/households", { name: "  the burrow  " });
      expect(res).to.have.status(409);
      expect(res.body).to.include({ code: "duplicate-household-name" });
      expect(res.body.fields).to.deep.equal({ name: "You already own a household with this name" });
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
      expect(members.map((member) => member.name)).to.deep.equal(["Molly", "Ginny"]);
      expect(members[1]).to.deep.include({ roles: ["housemate"], cookies: 5 });
      expect(tasks.map((task) => [task.title, task.status])).to.deep.equal([
        ["De-gnome the garden", "done"],
        ["Feed the chickens", "assigned"]
      ]);
    });

    it("is forbidden for someone who is not a member, whether or not it exists (BR-HH-04)", async () => {
      for (const path of [`/api/households/${household.id}`, "/api/households/999999999", "/api/households/abc"]) {
        const res = await stranger.get(path);
        expect(res).to.have.status(403);
        expect(res.body).to.deep.equal({ ok: false, code: "not-member", error: "You are not a housemate of this household" });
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
      expect(profile.member.name).to.equal("Ginny");
      expect(profile.viewerIsOwner).to.equal(true);
      expect(profile.stats).to.deep.equal({ assignedNow: 1, done: 1, doneThisWeek: 1 });
    });

    it("does not show a profile of someone outside the household", async () => {
      const res = await owner.get(`/api/households/${household.id}/members/${stranger.id}`);
      expect(res).to.have.status(404);
    });

    it("lets each housemate privately nickname a household and clear it", async () => {
      const set = await housemate.patch(`/api/households/${household.id}/nickname`, { nickname: "  Our Place  " });
      expect(set).to.have.status(200);
      expect(set.body.household).to.include({ name: "Our Place", originalName: "The Burrow", nickname: "Our Place" });

      const mine = await housemate.get("/api/households");
      expect(mine.body.households.find((item) => item.id === household.id)).to.include({ name: "Our Place" });
      const theirs = await owner.get("/api/households");
      expect(theirs.body.households.find((item) => item.id === household.id)).to.include({ name: "The Burrow" });

      await housemate.patch(`/api/households/${household.id}/nickname`, { nickname: "   " });
      const cleared = await housemate.get(`/api/households/${household.id}`);
      expect(cleared.body.household).to.include({ name: "The Burrow", nickname: "" });
    });

    it("audits each change of the private nickname without its value (BR-AUD-01)", async () => {
      const audited = [];
      const realFetch = global.fetch;
      global.fetch = async (input, options = {}) => {
        if (String(input).includes("/api/audit") && options.method === "POST") {
          audited.push(JSON.parse(options.body));
        }
        return realFetch(input, options);
      };
      try {
        // Set, save the same value again (not a change), clear.
        for (const nickname of ["Secret Den", " Secret Den ", ""]) {
          const res = await housemate.patch(`/api/households/${household.id}/nickname`, { nickname });
          expect(res).to.have.status(200);
        }
      } finally {
        global.fetch = realFetch;
      }
      const records = audited.filter((item) => item.component === "housemate");
      expect(records.map((item) => item.action)).to.deep.equal(Array(2).fill("Changed the household nickname"));
      expect(records[0].details).to.include({ operation: "update", householdId: Number(household.id) });
      expect(JSON.stringify(records)).not.to.include("Secret Den");
    });

    it("limits nicknames to 20 characters", async () => {
      const res = await housemate.patch(`/api/households/${household.id}/nickname`, { nickname: "x".repeat(21) });
      expect(res).to.have.status(400);
      expect(res.body.fields).to.deep.equal({ nickname: "The nickname can have at most 20 characters" });
    });
  });
});

describe("Rename household", () => {
  requireDatabase();
  let owner, manager, member, outsider, path;

  beforeEach(async () => {
    owner = await signIn("Owner");
    manager = await signIn("Manager");
    member = await signIn("Member");
    outsider = await signIn("Outsider");
    const { id } = (await owner.post("/api/households", { name: "Home" })).body.household;
    path = `/api/households/${id}`;
    await addMember(id, manager, { roles: ["manager"] });
    await addMember(id, member);
  });

  it("allows the owner to change the shared name while preserving nicknames", async () => {
    expect(await owner.patch(path, { name: "HOME" })).to.have.status(200);
    await manager.patch(`${path}/nickname`, { nickname: "Private" });
    const result = await owner.patch(path, { name: "  Cottage " });
    expect(result).to.have.status(200);
    expect((await manager.get(path)).body.household).to.include({ name: "Private", originalName: "Cottage" });
    expect((await member.get(path)).body.household.name).to.equal("Cottage");
  });

  it("rejects managers and ordinary members, and outsiders without telling them more", async () => {
    const denied = await manager.patch(path, { name: "Other" });
    expect(denied).to.have.status(403);
    expect(denied.body).to.include({ code: "not-owner", error: "Only the owner can edit this household" });
    expect(await member.patch(path, { name: "Other" })).to.have.status(403);
    expect(await outsider.patch(path, { name: "Other" })).to.have.status(403);
    expect((await owner.get(path)).body.household.name).to.equal("Home");
  });

  it("applies the owner's household creation rules to renames", async () => {
    for (const name of ["   ", "x".repeat(21), null]) {
      expect(await owner.patch(path, { name })).to.have.status(400);
    }
    await owner.post("/api/households", { name: "Cottage" });
    expect(await owner.patch(path, { name: " cottage " })).to.have.status(409);
    expect((await owner.get(path)).body.household.name).to.equal("Home");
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
