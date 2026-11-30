/**
 * Shared Jest setup for the backend integration test suite.
 *
 * Loaded via `setupFilesAfterEnv` in jest.config.js, so the beforeAll /
 * afterEach / afterAll hooks below run for every *.test.js file
 * automatically. Test files additionally `require('./setup')` to pull in
 * the `prisma` client and the fixture helpers (createUser, signToken,
 * createProject, ...).
 *
 * ---------------------------------------------------------------------
 * ASSUMPTIONS these tests make about the backend/src implementation
 * (documented here because backend/src doesn't exist yet in this
 * worktree — the tests are the acceptance criteria for the other lanes):
 *
 * 1. `backend/src/app.js` exports a configured Express `app` (routes +
 *    middleware wired up) WITHOUT calling `app.listen()`. `backend/src/
 *    server.js` is expected to `require('./app')` and call `.listen()`
 *    on it. This is the standard split that lets Supertest drive the
 *    app in-process without binding a real port. If the backend lane
 *    only exports a listening server from server.js, `require('../src/
 *    app')` in the test files will need to be pointed at that instead.
 *
 * 2. List endpoints (GET /api/projects, GET /api/projects/:id/issues,
 *    GET /api/issues/:id/comments, GET /api/issues/:id/activity) return
 *    either a bare JSON array, or an object with a `data` array field
 *    (e.g. `{ data, total, page, limit }`). Tests accept both shapes
 *    via `Array.isArray(body) ? body : body.data`.
 *
 * 3. A non-member trying to read/act on a project or one of its issues
 *    gets 403 (authorization failure on an existing resource), not 404.
 *
 * 4. Successful DELETE returns 200 or 204 (tests accept either).
 *
 * 5. JWT payload is exactly `{ sub: userId, role }` per API_CONTRACT.md,
 *    signed with `JWT_SECRET` / `JWT_EXPIRES_IN` from the environment.
 * ---------------------------------------------------------------------
 */

const path = require("path");
const dotenv = require("dotenv");

// Prefer a local .env.test (see .env.test.example), then fall back to
// whatever the process/CI environment already provides (never overriding
// values that are already set, e.g. by GitHub Actions job `env:`).
dotenv.config({ path: path.resolve(__dirname, "..", ".env.test") });
dotenv.config();

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is not set. Copy backend/.env.test.example to " +
      "backend/.env.test (pointing at a disposable test database) or " +
      "export DATABASE_URL before running `npm test`."
  );
}
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = "test-secret-do-not-use-in-production";
}
if (!process.env.JWT_EXPIRES_IN) {
  process.env.JWT_EXPIRES_IN = "1d";
}

const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const prisma = new PrismaClient();

// Tables in an order that would be FK-safe even without CASCADE; TRUNCATE
// ... CASCADE below makes the exact order irrelevant, but keeping it
// leaf-to-root documents the dependency graph from schema.prisma.
const TABLES = [
  "PasswordResetToken",
  "Activity",
  "IssueLabel",
  "Comment",
  "Issue",
  "Label",
  "ProjectMember",
  "Project",
  "User",
];

async function resetDb() {
  const quoted = TABLES.map((t) => `"${t}"`).join(", ");
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`
  );
}

let emailCounter = 0;
function uniqueEmail(prefix = "user") {
  emailCounter += 1;
  return `${prefix}-${Date.now()}-${emailCounter}@example.test`;
}

async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

/** Creates a user directly via Prisma (bypassing the register endpoint). */
async function createUser({
  email = uniqueEmail("user"),
  password = "Password123!",
  name = "Test User",
  role = "DEVELOPER",
} = {}) {
  const hashed = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, password: hashed, name, role },
  });
  return { ...user, plainPassword: password };
}

/** Signs a JWT matching the contract's `{ sub, role }` payload shape. */
function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });
}

function authHeader(user) {
  return `Bearer ${signToken(user)}`;
}

/** Creates a project and, if ownerId is given, an ADMIN ProjectMember for it. */
async function createProject({ name = "Test Project", description = null, ownerId } = {}) {
  const project = await prisma.project.create({ data: { name, description } });
  if (ownerId) {
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: ownerId, role: "ADMIN" },
    });
  }
  return project;
}

async function addMember(projectId, userId, role = "DEVELOPER") {
  return prisma.projectMember.create({ data: { projectId, userId, role } });
}

async function createIssue({
  projectId,
  reporterId,
  assigneeId = null,
  title = "Test issue",
  description = null,
  status = "TODO",
  priority = "MEDIUM",
}) {
  return prisma.issue.create({
    data: { projectId, reporterId, assigneeId, title, description, status, priority },
  });
}

beforeAll(async () => {
  await prisma.$connect();
});

afterEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await prisma.$disconnect();
});

module.exports = {
  prisma,
  resetDb,
  uniqueEmail,
  hashPassword,
  createUser,
  signToken,
  authHeader,
  createProject,
  addMember,
  createIssue,
};
