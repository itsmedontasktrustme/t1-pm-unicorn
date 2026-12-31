const { expect } = require("chai");

const { database, requireDatabase } = require("./support/db");
const { signIn } = require("./support/residents");
const { normalizeCode } = require("../src/logic/invitations");

const DAY = 24 * 60 * 60 * 1000;

describe("Invitations (Business Rules 1.3, HK-273)", () => {
  requireDatabase();

  let owner;
  let luna;
  let household;
  const invite = (by, body) => by.post(`/api/households/${household.id}/invitation`, body);

  const state = (by) => by.get(`/api/households/${household.id}/invitation`);
  const join = (by, code) => by.post("/api/invitations/join", { code });


  beforeEach(async () => {
    owner = await signIn("Minerva McGonagall");
    luna = await signIn("Luna Lovegood");
    household = (await owner.post("/api/households", { name: "Ravenclaw Tower" })).body.household;
  });

  describe("creating a code", () => {
    it("BR-INV-03: valid exactly 7 days; a requested validity is ignored", async () => {
      const res = await invite(owner, { validDays: 14 });
      expect(res).to.have.status(200);
      expect(res.body.invitation.code).to.match(/^HK-[A-Z0-9]{4}-[A-Z0-9]{2}$/);
      const days = (new Date(res.body.invitation.expiresAt) - Date.now()) / DAY;
      expect(days).to.be.closeTo(7, 0.01);
    });

    it("BR-INV-04: the owner sees the valid code; none before the first one", async () => {
      expect((await state(owner)).body.invitation).to.equal(null);
      const { code } = (await invite(owner)).body.invitation;
      expect((await state(owner)).body.invitation.code).to.equal(code);
    });

    it("HK-293: new codes coexist, and using one leaves the others valid", async () => {
      const first = (await invite(owner)).body.invitation.code;
      const batch = (await invite(owner, { count: 2 })).body;
      expect(batch.invitations).to.have.length(2);
      expect(batch.invitation).to.deep.equal(batch.invitations[0]);
      const [third, second] = batch.invitations.map(({ code }) => code);
      const codes = async () => (await state(owner)).body.invitations.map(({ code }) => code);
      expect(await codes()).to.deep.equal([third, second, first]);
      expect(await luna.get(`/api/invitations/${first}`)).to.have.status(200);
      expect(await join(luna, first)).to.have.status(200);
      expect(await codes()).to.deep.equal([third, second]);
      const ron = await signIn("Ron Weasley");
      expect(await join(ron, third)).to.have.status(200);
      expect(await codes()).to.deep.equal([second]);
      expect((await state(owner)).body.invitation.code).to.equal(second);
    });

    it("HK-293: rejects invalid counts without creating codes", async () => {
      for (const count of [0, 11, 1.5, "2", null]) {
        expect(await invite(owner, { count })).to.have.status(400);
      }
      expect((await state(owner)).body.invitations).to.deep.equal([]);
      expect((await invite(owner, { count: 10 })).body.invitations).to.have.length(10);
    });

    it("HK-293: excludes superseded, expired and used codes even after the user is deleted", async () => {
      const [old, expired, used, active] = (await invite(owner, { count: 4 })).body.invitations;
      await database("invitation").where({ code: old.code }).update({ superseded: true });
      await database("invitation").where({ code: expired.code }).update({ expiration_dt: new Date(Date.now() - DAY) });
      await join(luna, used.code);
      await database("resident").where({ id: luna.id }).delete();
      expect((await state(owner)).body.invitations.map((item) => item.code)).to.deep.equal([active.code]);
      for (const { code } of [old, expired, used]) {
        expect(await owner.get(`/api/invitations/${code}`)).to.have.status(404);
        expect(await join(owner, code)).to.have.status(404);
      }
    });

    it("BR-INV-01: only the owner can invite", async () => {
      const ron = await signIn("Ron Weasley");

      await database("housemate").insert({ household_id: household.id, resident_id: ron.id });
      const res = await invite(ron);

      expect(res).to.have.status(403);
      expect(res.body.error).to.equal("Only the owner can invite residents to this household");
      expect(await state(ron)).to.have.status(403);
    });
  });

  describe("joining with a code", () => {
    let code;
    beforeEach(async () => {
      code = (await invite(owner)).body.invitation.code;
    });

    it("BR-INV-05: shows the household and who invited (lower case and without dashes too)", async () => {
      const res = await luna.get(`/api/invitations/${code.toLowerCase().replace(/-/g, "")}`);
      expect(res.body.invitation).to.include({ householdName: "Ravenclaw Tower", invitedBy: "Minerva", memberCount: 1 });
    });


    it("BR-INV-06: a valid code makes the resident a housemate straight away", async () => {
      const res = await join(luna, code);
      expect(res).to.have.status(200);
      expect(res.body.household).to.deep.equal({ id: household.id, name: "Ravenclaw Tower" });

      expect((await luna.get("/api/households")).body.households).to.deep.include({ id: household.id, name: "Ravenclaw Tower" });
      const view = await luna.get(`/api/households/${household.id}`);
      expect(view.body.household.members.find((member) => member.id === luna.id).roles).to.deep.equal(["housemate"]);
    });

    it("BR-INV-07: a code can be used only once; it is recorded who used it", async () => {
      await join(luna, code);
      const ron = await signIn("Ron Weasley");
      const res = await join(ron, code);
      expect(res).to.have.status(404);
      expect(res.body.error).to.equal("This invitation is invalid or has expired. Ask the owner for a new one.");

      const row = await database("invitation").where({ code }).first();
      expect(String(row.used_by)).to.equal(luna.id);
      expect(row.used_dt).to.not.equal(null);
      expect((await state(owner)).body.invitation).to.equal(null);

    });

    it("two residents using the same code at the same time: only one joins", async () => {
      const ron = await signIn("Ron Weasley");
      const results = await Promise.all([join(luna, code), join(ron, code)]);
      expect(results.map((res) => res.status).sort()).to.deep.equal([200, 404]);
      const [{ count }] = await database("housemate").where({ household_id: household.id }).count({ count: "*" });
      expect(Number(count)).to.equal(2);
    });

    it("BR-INV-06: unknown or expired codes are rejected", async () => {
      await database("invitation").where({ code }).update({ expiration_dt: new Date(Date.now() - 1000) });
      for (const value of [code, "HK-0000-00", ""]) {
        const res = await join(luna, value);
        expect(res).to.have.status(404);
        expect(res.body).to.include({
          code: "invitation-invalid",
          error: "This invitation is invalid or has expired. Ask the owner for a new one."
        });
      }
    });

    it("BR-INV-08: a housemate cannot use their household's code, and the code stays valid", async () => {
      const res = await join(owner, code);
      expect(res).to.have.status(409);
      expect(res.body.error).to.equal("You are already a housemate of this household");

      expect((await state(owner)).body.invitation.code).to.equal(code);
    });

  });

  it("normalizes typed codes", () => {
    expect(normalizeCode(" hk7k2m5p ")).to.equal("HK-7K2M-5P");
    expect(normalizeCode("7K2M-5P")).to.equal("HK-7K2M-5P");
  });
});
