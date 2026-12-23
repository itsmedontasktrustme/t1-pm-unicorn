const { handle } = require("../logic/errors");
const { requireResident } = require("../logic/residents");
const households = require("../logic/households");
const roles = require("../logic/roles");
const history = require("../logic/history-overview");
const membership = require("../logic/membership");

function registerHouseholdEndpoints(app) {
  const meId = (req) => Number(req.resident.id);

  // HK-61 / HK-64: households of the signed-in resident (header switcher, start screen).
  app.get(
    "/api/households",
    requireResident,
    handle(async (req) => ({ households: await households.listMyHouseholds(meId(req)) }))
  );

  // HK-64 (US1): create a household; the creator becomes owner and manager.
  app.post(
    "/api/households",
    requireResident,
    handle(async (req) => ({ household: await households.createHousehold(meId(req), req.body) }))
  );

  // HK-61: household view with members, roles, cookies and tasks.
  app.get(
    "/api/households/:householdId",
    requireResident,
    handle(async (req) => ({ household: await households.getHousehold(req.params.householdId, meId(req)) }))
  );

  app.patch(
    "/api/households/:householdId",
    requireResident,
    handle(async (req) => ({ household: await households.renameHousehold(req.params.householdId, meId(req), req.body) }))
  );

  // HK-279: a housemate sets their own display nickname for a household.
  app.patch(
    "/api/households/:householdId/nickname",
    requireResident,
    handle(async (req) => ({ household: await households.setNickname(req.params.householdId, meId(req), req.body?.nickname) }))
  );

  // HK-67: the resident's profile — roles and cookies in each household.
  app.get(
    "/api/me/households",
    requireResident,
    handle(async (req) => ({ memberships: await households.listMyMemberships(meId(req)) }))
  );

  // Housemate profile.
  app.get(
    "/api/households/:householdId/members/:memberId",
    requireResident,
    handle(async (req) => ({
      profile: await households.getMemberProfile(req.params.householdId, req.params.memberId, meId(req))
    }))
  );

  // HK-52 (US4): owner grants / removes the manager role or hands over the owner role.
  // Answers with the updated household so the People screen can show the new roles at once.
  app.post(
    "/api/households/:householdId/members/:memberId/role",
    requireResident,
    handle(async (req) => {
      await roles.changeRole(req.params.householdId, req.params.memberId, req.body?.action, meId(req));
      return { household: await households.getHousehold(req.params.householdId, meId(req)) };
    })
  );

  // HK-278 (US11, BR-HH-51 / 52): a housemate who is not the owner leaves the household.
  app.post(
    "/api/households/:householdId/leave",
    requireResident,
    handle(async (req) => {
      await membership.leaveHousehold(req.params.householdId, meId(req));
      return {};
    })
  );

  // HK-278 (US11, BR-HH-50 / 57): the owner removes a housemate; answers with the updated household.
  app.delete(
    "/api/households/:householdId/members/:memberId",
    requireResident,
    handle(async (req) => {
      await membership.removeHousemate(req.params.householdId, req.params.memberId, meId(req));
      return { household: await households.getHousehold(req.params.householdId, meId(req)) };
    })
  );

  // HK-278 (US12, BR-HH-60 / 61): the owner deletes the household; body { name } = the typed name.
  app.delete(
    "/api/households/:householdId",
    requireResident,
    handle(async (req) => {
      await membership.deleteHousehold(req.params.householdId, req.body?.name, meId(req));
      return {};
    })
  );

  // HK-91 (US10): completed tasks of the household and every housemate's cookies.
  app.get(
    "/api/households/:householdId/history",
    requireResident,
    handle(async (req) => ({ history: await history.householdHistory(req.params.householdId, meId(req)) }))
  );

  // HK-88 (US10 2a–2b): the resident's own completed tasks and cookies in all households.
  app.get(
    "/api/me/history",
    requireResident,
    handle(async (req) => ({ history: await history.myHistory(meId(req)) }))
  );
}

module.exports = { registerHouseholdEndpoints };
