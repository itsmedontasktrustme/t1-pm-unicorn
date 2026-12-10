const { requireAuth } = require("../logic/auth");
const { handle } = require("../logic/errors");
const membership = require("../logic/membership");
const { ensureResident, requireResident, updateNickname } = require("../logic/residents");

function registerResidentEndpoints(app) {
  // HK-55 / HK-58: called after every Google sign-in. Creates the resident on the first one.
  // Identity comes from the verified token; the body only carries the Clerk profile (name, e-mail).
  app.post(
    "/api/me",
    requireAuth,
    handle(async (req) => {
      const { name, email } = req.body || {};
      return { resident: await ensureResident(req.auth.userId, { name, email }) };
    })
  );

  app.get(
    "/api/me",
    requireResident,
    handle(async (req) => ({ resident: req.resident }))
  );

  // HK-129 / HK-280 (BR-RES-05): the resident changes their nickname. Name and e-mail are not editable.
  app.patch(
    "/api/me",
    requireResident,
    handle(async (req) => ({ resident: await updateNickname(Number(req.resident.id), req.body?.nickname) }))
  );

  // HK-278 (BR-RES-08 … 11): what deleting the account would do, shown before confirming.
  app.get(
    "/api/me/deletion",
    requireResident,
    handle(async (req) => ({ deletion: await membership.accountDeletionPreview(Number(req.resident.id)) }))
  );

  // HK-278 (BR-RES-08 … 12): delete the account. Signing in again creates a new, empty account.
  app.delete(
    "/api/me",
    requireResident,
    handle(async (req) => {
      await membership.deleteAccount(Number(req.resident.id));
      return {};
    })
  );
}

module.exports = { registerResidentEndpoints };
