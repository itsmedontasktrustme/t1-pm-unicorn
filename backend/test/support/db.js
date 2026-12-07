/*
 * Tests that need the database. DATABASE_* must point at an isolated database with the
 * schema and migrations applied. Never silently skip these tests when that setup is missing.
 */
const database = require("../../src/database");

async function databaseAvailable() {
  try {
    await database.raw("select 1");
    return true;
  } catch (error) {
    error.message = `Required test database is unavailable: ${error.message}`;
    throw error;
  }
}

/** Call inside describe(): fail the suite when its required database is unavailable. */
function requireDatabase() {
  before(databaseAvailable);
}

/** A Clerk user id that is unique for this test run. */
function uniqueUserId(label = "user") {
  return `test_${label}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

module.exports = { database, requireDatabase, uniqueUserId };
