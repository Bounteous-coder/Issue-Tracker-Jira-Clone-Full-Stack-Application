# ProjectFlow

ProjectFlow is a full-stack issue tracker in the spirit of Jira: teams organize
work into projects, projects contain issues, issues move through a
workflow (`TODO` → `IN_PROGRESS` → `IN_REVIEW` → `DONE`), and every change is
recorded to an activity feed. It's built as a React single-page app backed by
an Express/PostgreSQL API with JWT authentication and per-project
role-based authorization.

## Live Demo

- **App:** https://projectflow-frontend-five.vercel.app
- **API:** https://backend-production-92ec.up.railway.app
- **Demo login:** `numansalahuddin@yahoo.com` / `Password123!` (or
  `alice@projectflow.dev`, `bob@projectflow.dev`, etc. — see
  `backend/prisma/seed.js` for the full seeded roster; every seeded user
  shares the same password)

Frontend is deployed on Vercel, the API + PostgreSQL on Railway.

## Features

- **Auth** — email/password registration and login, JWT bearer tokens,
  bcrypt-hashed passwords.
- **Projects** — create, view, update, delete; manage per-project membership.
- **Issues** — create, view, update (title, description, status, priority,
  assignee, due date, labels), delete; search and filter by status, priority,
  assignee, and label; sort and paginate.
- **Comments** — threaded discussion on each issue.
- **Activity feed** — every field change on an issue is recorded and surfaced
  as a newest-first history feed.
- **Labels** — per-project, colored, many-to-many with issues.
- **Dashboard** — aggregate counts (total/open/completed issues, breakdowns
  by status and priority, issues assigned to the current user, recent
  activity) across every project the current user belongs to.
- **Role-based authorization** — platform-level roles (`ADMIN`,
  `PROJECT_MANAGER`, `DEVELOPER`) plus a separate, per-project role on each
  membership that actually governs what a user can do inside that project.

## Architecture

```
┌──────────────────┐        HTTPS / JSON        ┌───────────────────┐        SQL        ┌─────────────┐
│   React (Vite)    │ ─────────────────────────▶ │  Express REST API  │ ────────────────▶ │  PostgreSQL  │
│  frontend/src/     │ ◀───────────────────────── │   backend/src/      │ ◀──────────────── │  (via Prisma) │
└──────────────────┘        JWT bearer token     └───────────────────┘                    └─────────────┘
```

- **Frontend** (`frontend/src/`): `pages/`, `components/`, `hooks/`,
  `services/` (one API client module per resource), `context/` (auth state),
  `routes/` (protected-route wrapper that redirects unauthenticated users).
- **Backend** (`backend/src/`): a layered Express app —
  `routes/` (parse the request and delegate, no logic) →
  `controllers/` (orchestrate a request/response) →
  `services/` (business logic and all Prisma/database calls) — plus
  `middleware/` (auth, error handling, validation), `config/`, and `utils/`.
- **Database**: PostgreSQL, accessed through the Prisma ORM. The schema in
  `backend/prisma/schema.prisma` is the single source of truth for the data
  model across all four work lanes.
- **Contract**: [`API_CONTRACT.md`](./API_CONTRACT.md) is the fixed,
  shared source of truth for every route, request/response shape, and enum.

## Tech stack

| Layer          | Technology                                              |
| -------------- | -------------------------------------------------------- |
| Frontend       | React 18, React Router, Axios, Vite                       |
| Frontend tests | Vitest, @testing-library/react                             |
| Backend        | Node.js, Express, express-validator, jsonwebtoken, bcrypt  |
| Backend tests  | Jest, Supertest                                            |
| Database       | PostgreSQL 16, Prisma ORM                                  |
| Containers     | Docker, docker-compose                                     |
| CI             | GitHub Actions                                              |

## Database design

Defined in [`backend/prisma/schema.prisma`](./backend/prisma/schema.prisma).

- **User** — `id, email (unique), password (bcrypt hash), name, role
  (Role, default DEVELOPER)`. Has many `ProjectMember` rows, reported
  issues, assigned issues, comments, and activity entries.
- **Project** — `id, name, description?`. Has many `ProjectMember`,
  `Issue`, and `Label` rows.
- **ProjectMember** — join table between `User` and `Project`, unique on
  `(userId, projectId)`, carrying a **per-project** `role` (`Role`). This is
  what authorization checks on project/issue mutations actually consult —
  it is independent of the user's global `User.role`.
- **Issue** — belongs to a `Project`; has an optional `assignee` (`User`,
  `SetNull` on delete) and a required `reporter` (`User`, `Restrict` on
  delete, so a user can't be deleted while they still have reported
  issues); `status` (`IssueStatus`), `priority` (`IssuePriority`), optional
  `dueDate`. Has many `Comment`, `IssueLabel`, and `Activity` rows.
- **Comment** — belongs to an `Issue` and an `author` (`User`).
- **Label** — belongs to a `Project`, unique on `(projectId, name)`,
  connected to issues through the `IssueLabel` join table.
- **Activity** — belongs to an `Issue` and the `User` who made the change;
  `action` (string) plus an optional `details` JSON blob. Written on every
  field change to an issue, per `API_CONTRACT.md`.

Enums: `Role` (`ADMIN | PROJECT_MANAGER | DEVELOPER`),
`IssueStatus` (`TODO | IN_PROGRESS | IN_REVIEW | DONE`),
`IssuePriority` (`LOW | MEDIUM | HIGH | CRITICAL`).

## API overview

Full details, request/response shapes, and status codes are in
[`API_CONTRACT.md`](./API_CONTRACT.md). Summary:

| Resource  | Endpoints |
| --------- | --------- |
| Auth      | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Projects  | `GET/POST /api/projects`, `GET/PATCH/DELETE /api/projects/:id`, `POST /api/projects/:id/members`, `DELETE /api/projects/:id/members/:userId` |
| Issues    | `GET/POST /api/projects/:projectId/issues`, `GET/PATCH/DELETE /api/issues/:id`, `GET /api/issues/:id/activity` |
| Comments  | `GET/POST /api/issues/:id/comments` |
| Dashboard | `GET /api/dashboard` |

All error responses use the shape `{ error: { message, code?, details? } }`
with the matching HTTP status: `400` validation, `401` unauthenticated,
`403` unauthorized, `404` not found, `409` conflict, `500` server error.

## Authentication approach

- Stateless JWTs. `POST /api/auth/register` and `POST /api/auth/login` both
  return `{ user, token }`; the client stores the token and sends it as
  `Authorization: Bearer <token>` on every subsequent request.
- The access token payload is `{ sub: userId, role: Role }`.
- Passwords are hashed with bcrypt before storage and are never included in
  any API response.
- `POST /api/auth/logout` is a client-side token discard — there is no
  server-side session to invalidate — it exists so the client has a single
  consistent place to trigger cleanup (clearing local storage/context,
  etc.).

## Authorization approach

Two layers, both enforced server-side:

1. **Platform role** (`User.role`) — the coarse-grained role a user has
   platform-wide, embedded in their JWT.
2. **Project role** (`ProjectMember.role`) — a per-project role that is the
   actual source of truth for what a user can do *inside a given project*
   (e.g. only a project's `ADMIN` may delete it; `ADMIN` or
   `PROJECT_MANAGER` may edit it or manage members; issue deletion is
   allowed for `ADMIN`/`PROJECT_MANAGER` or the issue's own reporter).

A request to a project- or issue-scoped route first confirms the caller is
a member of that project at all (otherwise `403`), then checks whether
their `ProjectMember.role` satisfies the action's required role(s).

## Running locally

### Option A — Docker Compose (recommended)

```bash
cp .env.example .env      # adjust JWT_SECRET etc. as needed
docker-compose up --build
```

This starts three services: `postgres` (Postgres 16, with a healthcheck),
`backend` (Express API on `:4000`), and `frontend` (static Vite build served
on `:5173`). The backend container's `DATABASE_URL` is wired to the
`postgres` service automatically; run migrations/seed inside the backend
container as needed, e.g.:

```bash
docker-compose exec backend npx prisma migrate deploy
docker-compose exec backend npm run seed
```

### Option B — npm workspaces, without Docker

Requires a local (or remote) PostgreSQL instance.

```bash
npm install                       # installs both workspaces (backend, frontend)
cp .env.example backend/.env      # backend reads DATABASE_URL, JWT_SECRET, etc. from here
npm run dev:backend               # from the repo root; runs nodemon in backend/
npm run dev:frontend               # in a second terminal; runs the Vite dev server
```

Root-level convenience scripts (see `package.json`):

```bash
npm run dev:backend      # nodemon src/server.js
npm run dev:frontend     # vite dev server
npm run test:backend     # backend Jest/Supertest suite
npm run build:frontend   # vite build
```

## Environment variables

See [`.env.example`](./.env.example) at the repo root (used by Docker
Compose) and [`backend/.env.test.example`](./backend/.env.test.example)
(used by the backend test suite).

| Variable         | Description                                                        | Example                                                        |
| ---------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`   | Postgres connection string used by Prisma                            | `postgresql://projectflow:projectflow@localhost:5432/projectflow` |
| `JWT_SECRET`     | Secret used to sign/verify access tokens                             | `change-me-in-production`                                        |
| `JWT_EXPIRES_IN` | Access token lifetime                                                 | `1d`                                                              |
| `PORT`           | Port the backend Express server listens on                            | `4000`                                                            |
| `FRONTEND_URL`   | Origin allowed by the backend's CORS config                           | `http://localhost:5173`                                          |

## Testing

The backend integration test suite (`backend/tests/`) uses Jest + Supertest
to exercise the HTTP API end-to-end against a real, disposable PostgreSQL
database via Prisma — it does not mock the database. Coverage includes:
registration/login (including duplicate-email and wrong-password cases),
JWT-protected routes rejecting missing/invalid tokens, role-based
authorization (e.g. a `DEVELOPER` project member being forbidden from
deleting a project), project CRUD, issue creation/update/status
transitions/permission checks, comment creation, validation (`400`) errors,
and `404`s for missing resources.

```bash
cp backend/.env.test.example backend/.env.test   # point DATABASE_URL at a disposable test DB
npm run test:backend                              # from the repo root, or `npm test` in backend/
```

`backend/tests/setup.js` truncates every table between tests (via a single
`TRUNCATE ... CASCADE`), so the suite is order-independent and can run
against a real Postgres instance repeatedly without manual cleanup. The
same DB is convenient to spin up with `docker-compose up postgres` — just
point `DATABASE_URL` at a different database name (e.g.
`.../projectflow_test`) than your dev database so tests never touch dev
data.

> **Note for integrators:** these tests were written against
> `API_CONTRACT.md` in a lane where `backend/src/` does not yet exist, so
> they can't run standalone until the backend implementation lane's code is
> merged in. They assume `backend/src/app.js` exports the configured
> Express app (without calling `.listen()`) separately from
> `backend/src/server.js`, so Supertest can drive it in-process — see the
> comment at the top of `backend/tests/setup.js` for the full list of
> assumptions made about response shapes and status codes where the
> contract was ambiguous.

Frontend unit/component tests use Vitest + Testing Library
(`npm run test --workspace frontend` / `vitest run`).

CI (`.github/workflows/ci.yml`) runs both suites on every push/PR to
`main`: a `backend-test` job spins up a `postgres:16-alpine` service
container and runs `npm ci`, `prisma generate`, `prisma migrate deploy`
(falling back to `prisma db push` if no migrations exist yet), then
`npm test`; a `frontend-build` job runs `npm ci` and `npm run build`.

## Deployment notes

- Both `backend/Dockerfile` and `frontend/Dockerfile` are multi-stage:
  a `builder` stage installs dependencies and builds (running
  `prisma generate` for the backend, `vite build` for the frontend), and a
  slim runtime stage carries only what's needed to run — `node
  src/server.js` for the backend, a static file server (`serve`) for the
  frontend's `dist/`.
- `docker-compose.yml` at the repo root wires up `postgres` + `backend` +
  `frontend` for local/staging use; for production, prefer running
  migrations (`prisma migrate deploy`) as an explicit release step rather
  than automatically on container start, and set a strong, unique
  `JWT_SECRET` and a properly-provisioned managed Postgres instance rather
  than the bundled `postgres` container.
- The backend is stateless (JWT auth, no server-side sessions), so it can
  be scaled horizontally behind a load balancer without sticky sessions.

## Future improvements

- Refresh tokens / token revocation (current JWTs are stateless and simply
  expire; there's no server-side logout).
- Real-time updates (WebSocket/SSE) for issue and comment changes instead
  of client polling.
- File attachments on issues/comments.
- Rate limiting and audit logging on auth endpoints.
- E2E tests (e.g. Playwright) covering full user flows across the deployed
  frontend + backend, complementing the backend integration tests and
  frontend component tests.
- OpenAPI/Swagger generation from `API_CONTRACT.md` for interactive API
  docs.
