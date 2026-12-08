const { verifyToken } = require("@clerk/backend");
const { auth: authConfig } = require("../config");

class AuthError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getAuthorizationToken(req) {
  const authorizationHeader = req.headers.authorization;

  if (!authorizationHeader || typeof authorizationHeader !== "string") {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
  return match ? match[1].trim() : null;
}

function isAuthConfigured(config = authConfig) {
  return Boolean(config.jwtKey || config.secretKey);
}

async function verifySessionToken(token, config = authConfig) {
  if (!token) {
    throw new AuthError(401, "unauthorized", "Authentication required");
  }

  if (!isAuthConfigured(config)) {
    throw new AuthError(401, "unauthorized", "Authentication is not configured on the server");
  }

  let claims;
  try {
    claims = await verifyToken(token, {
      ...(config.jwtKey ? { jwtKey: config.jwtKey } : { secretKey: config.secretKey }),
      ...(config.authorizedParties.length > 0 ? { authorizedParties: config.authorizedParties } : {})
    });
  } catch (error) {
    throw new AuthError(401, "unauthorized", `Invalid session token${error?.reason ? ` (${error.reason})` : ""}`);
  }

  if (!claims?.sub) {
    throw new AuthError(401, "unauthorized", "Session token has no user");
  }

  return {
    userId: String(claims.sub),
    sessionId: claims.sid ? String(claims.sid) : null,
    claims
  };
}

async function authenticateRequest(req) {
  if (!req.auth) {
    req.auth = await verifySessionToken(getAuthorizationToken(req));
  }
  return req.auth;
}

function sendAuthError(res, error) {
  return res.status(error.status).json({
    ok: false,
    code: error.code,
    error: error.message
  });
}

async function requireAuth(req, res, next) {
  try {
    await authenticateRequest(req);
    return next();
  } catch (error) {
    if (error instanceof AuthError) {
      return sendAuthError(res, error);
    }
    return next(error);
  }
}

module.exports = {
  AuthError,
  getAuthorizationToken,
  isAuthConfigured,
  verifySessionToken,
  authenticateRequest,
  requireAuth
};
