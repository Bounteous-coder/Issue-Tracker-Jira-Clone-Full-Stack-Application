/**
 * Jest configuration for the ProjectFlow backend integration test suite.
 *
 * These tests exercise the HTTP API end-to-end with Supertest against the
 * Express app object (see tests/setup.js for the exact contract this
 * assumes about backend/src/app.js) and a real disposable Postgres
 * database via Prisma. They intentionally do not mock Prisma or the
 * database — see backend/tests/setup.js and backend/.env.test.example
 * for the expected test-database setup.
 */
module.exports = {
  testEnvironment: "node",
  rootDir: __dirname,
  testMatch: ["<rootDir>/tests/**/*.test.js"],
  setupFilesAfterEnv: ["<rootDir>/tests/setup.js"],
  testTimeout: 15000,
  // jest --runInBand (see package.json "test" script) runs test files
  // serially in one process/connection pool, which keeps the shared test
  // database deterministic between files.
  clearMocks: true,
  verbose: true,
};
