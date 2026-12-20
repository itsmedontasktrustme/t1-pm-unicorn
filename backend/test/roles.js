const { expect } = require("chai");

const { database, requireDatabase } = require("./support/db");
const { signIn } = require("./support/residents");

describe("HK-52 US4 managing roles", () => {
  requireDatabase();

  let owner;
  let ron;
  let hermione;
  let household;
  const role = (by, member, action) => by.post(`/api/households/${household.id}/members/${member.id}/role`, { action });
  const rolesOf = (res, member) => res.body.household.members.find((item) => item.id === member.id).roles;

  beforeEach(async () => {
    owner = await signIn("Harry Potter");
    ron = await signIn("Ron Weasley");
    hermione = await signIn("Hermione Granger");
    household = (await owner.post("/api/households", { name: "Gryffindor Tower" })).body.household;
    for (const resident of [ron, hermione]) {
      await database("housemate").insert({ household_id: household.id, resident_id: resident.id });
    }
  });

  it("the owner grants and removes the manager role", async () => {
    const granted = await role(owner, ron, "grant-manager");
    expect(granted).to.have.status(200);
    expect(rolesOf(granted, ron)).to.deep.equal(["manager"]);

    const removed = await role(owner, ron, "remove-manager");
    expect(rolesOf(removed, ron)).to.deep.equal(["housemate"]);
  });

  it("after handing over the owner role the previous owner stays a manager", async () => {
    const res = await role(owner, ron, "hand-over-owner");
    expect(rolesOf(res, ron)).to.deep.equal(["owner", "manager"]);
    expect(rolesOf(res, owner)).to.deep.equal(["manager"]);

    // Exactly one owner, and the previous owner cannot change roles anymore.
    const owners = res.body.household.members.filter((member) => member.roles.includes("owner"));
    expect(owners).to.have.length(1);
    const denied = await role(owner, hermione, "grant-manager");
    expect(denied).to.have.status(403);
    expect(denied.body).to.include({ code: "not-owner", error: "Only the owner can change roles." });
  });

  it("does not hand over ownership when the new owner has the same household name", async () => {
    expect(await ron.post("/api/households", { name: "gryffindor tower" })).to.have.status(200);
    const res = await role(owner, ron, "hand-over-owner");
    expect(res).to.have.status(409);
    expect(res.body).to.include({ code: "duplicate-household-name" });
  });

  it("6a: the owner cannot remove the manager role from themselves", async () => {
    const res = await role(owner, owner, "remove-manager");
    expect(res).to.have.status(400);
    expect(res.body.error).to.equal("The owner must always be a manager");
  });

  it("6b: the owner cannot give up the owner role without handing it over", async () => {
    const res = await role(owner, owner, "hand-over-owner");
    expect(res).to.have.status(400);
    expect(res.body.error).to.equal("Hand over the owner role to another housemate first");
  });

  it("only the owner changes roles; a manager cannot", async () => {
    await role(owner, ron, "grant-manager");
    const res = await role(ron, hermione, "grant-manager");
    expect(res).to.have.status(403);
  });

  it("rejects an unknown action and a resident outside the household", async () => {
    expect(await role(owner, ron, "make-king")).to.have.status(400);
    const stranger = await signIn("Draco Malfoy");
    expect(await role(owner, stranger, "grant-manager")).to.have.status(404);
  });
  describe("HK-284 rejected role changes and a single owner", () => {
    let audited;
    let realFetch;

    beforeEach(() => {
      audited = [];
      realFetch = global.fetch;
      global.fetch = async (input, options = {}) => {
        if (String(input).includes("/api/audit") && options.method === "POST") {
          audited.push(JSON.parse(options.body));
        }
        return realFetch(input, options);
      };
    });

    afterEach(() => {
      global.fetch = realFetch;
    });

    it("BR-HH-40: granting a role the housemate already has is rejected and not audited", async () => {
      await role(owner, ron, "grant-manager");
      audited = [];
      const res = await role(owner, ron, "grant-manager");
      expect(res).to.have.status(409);
      expect(res.body).to.include({ code: "already-has-role", error: "This housemate already has this role" });
      expect(audited.filter((item) => item.component === "housemate")).to.have.length(0);
    });

    it("BR-HH-40: revoking a role the housemate does not have is rejected and not audited", async () => {
      const res = await role(owner, ron, "remove-manager");
      expect(res).to.have.status(409);
      expect(res.body).to.include({ code: "does-not-have-role", error: "This housemate does not have this role" });
      expect(audited.filter((item) => item.component === "housemate")).to.have.length(0);
    });

    it("a successful change is audited once per changed housemate", async () => {
      await role(owner, ron, "grant-manager");
      expect(audited.filter((item) => item.component === "housemate")).to.have.length(1);
    });

    it("BR-HH-30: two hand-overs at the same time leave exactly one owner", async () => {
      const results = await Promise.all([role(owner, ron, "hand-over-owner"), role(owner, hermione, "hand-over-owner")]);
      expect(results.map((res) => res.status).sort()).to.deep.equal([200, 403]);

      const owners = await database("housemate_role")
        .join("housemate", "housemate.id", "housemate_role.housemate_id")
        .where({ "housemate.household_id": household.id, "housemate_role.role": "owner" })
        .select("housemate.resident_id");
      expect(owners).to.have.length(1);
      const winner = results[0].status === 200 ? ron : hermione;
      expect(String(owners[0].resident_id)).to.equal(String(winner.id));
    });

    it("BR-HH-30: a hand-over and a role change at the same time keep the permissions consistent", async () => {
      const [handOver, grant] = await Promise.all([role(owner, ron, "hand-over-owner"), role(owner, hermione, "grant-manager")]);
      expect(handOver).to.have.status(200);
      // The grant either ran before the hand-over (then Hermione is a manager) or was refused afterwards.
      const hermioneRoles = (await database("housemate_role")
        .join("housemate", "housemate.id", "housemate_role.housemate_id")
        .where({ "housemate.household_id": household.id, "housemate.resident_id": hermione.id })
        .select("role")).map((row) => row.role);
      if (grant.status === 200) {
        expect(hermioneRoles).to.deep.equal(["manager"]);
      } else {
        expect(grant).to.have.status(403);
        expect(hermioneRoles).to.deep.equal([]);
      }
    });
  });
});
