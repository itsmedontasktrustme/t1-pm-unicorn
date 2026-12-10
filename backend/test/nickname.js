const chai = require("chai");

const { bearer } = require("./support/tokens");
const { database, requireDatabase, uniqueUserId } = require("./support/db");
const { app, signIn } = require("./support/residents");
const { nicknameOf, cleanNickname } = require("../src/logic/nickname");

const { expect } = chai;
const NICKNAME_ERROR = "Please enter a nickname (max 20 characters)";

describe("HK-280 / HK-129 resident nickname (BR-RES-05 … 07, 12)", () => {
  describe("default and validation", () => {
    it("defaults to the first word of the Google name, cut to 20 characters", () => {
      expect(nicknameOf("Hermione Jean Granger")).to.equal("Hermione");
      expect(nicknameOf("  Ron  ")).to.equal("Ron");
      expect(nicknameOf("Wolfeschlegelsteinhausenberger Senior")).to.equal("Wolfeschlegelsteinha");
      expect(nicknameOf("", "luna.lovegood@example.com")).to.equal("luna.lovegood");
      expect(nicknameOf("", null)).to.equal("Resident");
    });

    it("accepts 1–20 characters after trimming", () => {
      expect(cleanNickname("  Hermy ")).to.equal("Hermy");
      expect(cleanNickname("x".repeat(20))).to.equal("x".repeat(20));
      expect(cleanNickname("x".repeat(21))).to.equal(null);
      expect(cleanNickname("   ")).to.equal(null);
      expect(cleanNickname(42)).to.equal(null);
    });
  });

  describe("with the database", () => {
    requireDatabase();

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

    it("is set on the first sign-in and is not overwritten by the next one", async () => {
      const auth = bearer({ sub: uniqueUserId("neville") });
      const first = await chai.request(app).post("/api/me").set("Authorization", auth).send({ name: "Neville Longbottom" });
      expect(first.body.resident).to.include({ name: "Neville Longbottom", nickname: "Neville" });

      await chai.request(app).patch("/api/me").set("Authorization", auth).send({ nickname: "Nev" });
      const again = await chai.request(app).post("/api/me").set("Authorization", auth).send({ name: "Neville F. Longbottom" });
      expect(again.body.resident).to.include({ name: "Neville F. Longbottom", nickname: "Nev" });
    });

    it("the resident changes it; the change is audited without the old or new value", async () => {
      const harry = await signIn("Harry Potter");
      const res = await harry.patch("/api/me", { nickname: "  The Chosen One " });
      expect(res).to.have.status(200);
      expect(res.body.resident).to.include({ nickname: "The Chosen One", name: "Harry Potter" });

      const records = audited.filter((item) => item.action === "Changed the nickname");
      expect(records).to.have.length(1);
      const [record] = records;
      expect(record).to.include({ component: "resident" });
      expect(record.details).to.include({ operation: "update" });
    });

    it("rejects an empty or too long nickname with the agreed text", async () => {
      const harry = await signIn("Harry Potter");
      for (const nickname of ["", "   ", "x".repeat(21), undefined]) {
        const res = await harry.patch("/api/me", { nickname });
        expect(res).to.have.status(400);
        expect(res.body).to.include({ code: "invalid", error: NICKNAME_ERROR });
        expect(res.body.fields).to.deep.equal({ nickname: NICKNAME_ERROR });
      }
      expect(audited.filter((item) => item.action === "Changed the nickname")).to.have.length(0);
    });

    it("name and e-mail cannot be changed through the profile", async () => {
      const harry = await signIn("Harry Potter");
      const res = await harry.patch("/api/me", { nickname: "Harry", name: "Voldemort", email: "x@example.com" });
      expect(res.body.resident).to.include({ name: "Harry Potter", nickname: "Harry" });
    });

    it("does not have to be unique (BR-RES-07)", async () => {
      const one = await signIn("Fred Weasley");
      const two = await signIn("George Weasley");
      expect((await one.patch("/api/me", { nickname: "Gred" })).status).to.equal(200);
      expect((await two.patch("/api/me", { nickname: "Gred" })).status).to.equal(200);
    });

    it("other residents see only the nickname: housemates, tasks, overview, invitation (BR-RES-06)", async () => {
      const owner = await signIn("Minerva McGonagall");
      const luna = await signIn("Luna Lovegood");
      await owner.patch("/api/me", { nickname: "Professor M" });
      const household = (await owner.post("/api/households", { name: "Ravenclaw Tower" })).body.household;
      const { code } = (await owner.post(`/api/households/${household.id}/invitation`)).body.invitation;

      const preview = await luna.get(`/api/invitations/${code}`);
      expect(preview.body.invitation).to.include({ invitedBy: "Professor M" });
      await luna.post("/api/invitations/join", { code });

      const view = (await luna.get(`/api/households/${household.id}`)).body.household;
      const text = JSON.stringify(view);
      expect(view.members.map((member) => member.name)).to.have.members(["Professor M", "Luna"]);
      expect(text).not.to.include("McGonagall");
      expect(text).not.to.include("@");

      const task = (await owner.post(`/api/households/${household.id}/tasks`, { title: "Feed the eagle", assigneeId: luna.id })).body.task;
      expect(task).to.include({ assigneeName: "Luna" });
      await luna.post(`/api/households/${household.id}/tasks/${task.id}/done`);
      const history = (await owner.get(`/api/households/${household.id}/history`)).body;
      expect(JSON.stringify(history)).not.to.include("Lovegood");
    });

    it("an edited nickname stays after the account is deleted (BR-RES-12)", async () => {
      const ron = await signIn("Ron Weasley");
      await ron.patch("/api/me", { nickname: "Won-Won" });
      expect(await ron.delete("/api/me")).to.have.status(200);
      const row = await database("resident").where({ id: ron.id }).first();
      expect(row).to.include({ nickname: "Won-Won", name: null, email: null, auth_user_id: null });
    });
  });
});
