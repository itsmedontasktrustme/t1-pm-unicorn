const fs = require("fs");

const readFileSync = filename => fs.readFileSync(filename).toString("utf8").trim();

const readList = value =>
  (value || "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);

module.exports = {
  database: {
    host: process.env.DATABASE_HOST || "localhost",
    port: Number(process.env.DATABASE_PORT || 3306),
    database: process.env.DATABASE_DB || "homekeeper",
    user: process.env.DATABASE_USER || "root",
    password: process.env.DATABASE_PASSWORD
      ? readFileSync(process.env.DATABASE_PASSWORD)
      : process.env.DATABASE_PASSWORD_VALUE || null
  },
  auth: {
    secretKey: process.env.CLERK_SECRET_KEY || null,
    jwtKey: process.env.CLERK_JWT_KEY_FILE
      ? readFileSync(process.env.CLERK_JWT_KEY_FILE).trim()
      : process.env.CLERK_JWT_KEY
        ? process.env.CLERK_JWT_KEY.replace(/\\n/g, "\n")
        : null,
    authorizedParties: readList(process.env.CLERK_AUTHORIZED_PARTIES)
  },
  port: process.env.PORT || 82
};
