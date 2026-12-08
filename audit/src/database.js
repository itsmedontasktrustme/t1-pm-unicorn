const knex = require("knex");
const { database } = require("./config");

module.exports = knex({
  client: "mysql2",
  connection: {
    host: database.host,
    port: Number(database.port),
    database: database.database,
    user: database.user,
    password: database.password
  },
  pool: {
    min: 0,
    max: 5
  }
});
