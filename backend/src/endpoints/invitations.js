const { handle } = require("../logic/errors");
const { requireResident } = require("../logic/residents");
const invitations = require("../logic/invitations");

/* Invitation codes: 7 days, single use, joining makes a housemate straight away (Business Rules 1.3, HK-273). */
function registerInvitationEndpoints(app) {
  const meId = (req) => Number(req.resident.id);

  // Owner: the household's valid code with its expiry date (null when there is none).
  app.get(
    "/api/households/:householdId/invitation",
    requireResident,
    handle(async (req) => invitations.getInvitationState(req.params.householdId, meId(req)))
  );

  // Owner: a new code, valid 7 days; it replaces the previous one.
  app.post(
    "/api/households/:householdId/invitation",
    requireResident,
    handle(async (req) => ({ invitation: await invitations.createInvitation(req.params.householdId, meId(req)) }))
  );

  // Resident: what the code is for (before joining).
  app.get(
    "/api/invitations/:code",
    requireResident,
    handle(async (req) => ({ invitation: await invitations.previewInvitation(req.params.code) }))
  );

  // Resident: join with the code; they become a housemate straight away.
  app.post(
    "/api/invitations/join",
    requireResident,
    handle(async (req) => ({ household: await invitations.joinWithCode(req.body?.code, meId(req)) }))
  );
}

module.exports = { registerInvitationEndpoints };
