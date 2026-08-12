# INTERVIEW_GUIDE.md

A study guide for defending **ProjectFlow** in a technical interview. This is not
marketing copy — every claim here is checked against the actual code in this repo.
Where something is a limitation, it says so.

---

## 1. Project Overview

**What it does.** ProjectFlow is a Jira-style issue tracker. Users register, create
projects, invite teammates to those projects with a role (Admin, Project Manager,
Developer), and manage issues within each project: create, assign, comment on, label,
and move through a status workflow (`TODO → IN_PROGRESS → IN_REVIEW → DONE`). There's a
dashboard that aggregates issue counts across all the projects a user belongs to.

**Why it was built.** As a portfolio project to demonstrate full-stack engineering:
schema design, REST API design, authentication/authorization (the two are handled very
differently on purpose — see Section 7), automated testing, and basic DevOps (Docker,
CI). It's deliberately scoped like a real internal tool, not a toy CRUD demo — the
distinguishing pieces are the authorization model and the activity/audit trail.

**Who would use it.** Small engineering teams that want lightweight issue tracking
without the overhead of a heavyweight tool — the same audience as Linear or a
self-hosted Jira alternative.

**What problem it solves.** Centralizing "what needs to be done, who's doing it, and
what state is it in" for a team, with an audit trail of what changed and when.

---

## 2. Architecture

```
User
  ↓
React frontend (Vite, client-side routed)
  ↓  (HTTP + JSON, JWT in Authorization header)
REST API (Express)
  ↓
Controllers  →  Services (business logic)
  ↓
Prisma (typed query builder / ORM)
  ↓
PostgreSQL
```

**Why this separation exists, layer by layer:**

- **Frontend / Backend split** — the frontend has zero knowledge of SQL, Prisma, or how
  authorization is enforced internally; it only knows REST endpoints and JSON shapes.
  This means the backend could be swapped for a different language entirely without
  touching the frontend, and vice versa. It's also what makes the app deployable as two
  independent services (this project is in fact deployed as two separate services — a
  Railway web service for the API, a Vercel static deployment for the frontend).
- **Routes vs. Controllers vs. Services** — routes only declare *what* HTTP method/path
  maps to *what* handler, plus request validation rules. Controllers translate an HTTP
  request into a plain function call and a plain function result into an HTTP response
  (status code + JSON) — they contain no business logic. Services contain the actual
  business logic and are the only layer that talks to Prisma. This means: (a) the
  business logic is testable without spinning up HTTP at all if you wanted unit tests,
  and (b) if the API framework changed (Express → Fastify, say), only the routes and
  controllers would need to change, not the logic itself.
- **Prisma as its own layer** — the schema (`backend/prisma/schema.prisma`) is the
  single source of truth for the data model. Services never write raw SQL; they call
  typed Prisma methods (`prisma.issue.findMany(...)`), which means a typo in a field
  name is a compile-time-ish error (caught by the generated client), not a runtime SQL
  syntax error discovered in production.

---

## 3. Frontend

Stack: **React 18 + Vite + react-router-dom v6 + axios**, plain JavaScript/JSX (no
TypeScript), plain CSS (no UI framework).

- **Component structure** — `frontend/src/pages/` holds one component per route
  (`Login`, `Register`, `Dashboard`, `ProjectList`, `ProjectDetail`, `IssueDetail`,
  `NotFound`). `frontend/src/components/` holds reusable, presentation-focused pieces
  (`IssueCard`, `StatusBadge`, `PriorityBadge`, `FilterBar`, `Pagination`, `CommentList`,
  `CommentForm`, `ActivityFeed`, `MemberManagement`, `RoleGate`). *Why:* pages own data
  fetching and layout; components are largely props-in, JSX-out, which makes them easy
  to unit test in isolation (see `IssueCard.test.jsx`).
  - *"Why did you split it this way?"* — Because pages change when routes/features
    change, but components like `StatusBadge` are reused across three different pages
    (issue board, issue detail, dashboard recent-activity feed). Keeping them separate
    avoids duplicating the same badge-rendering logic three times.

- **React Router** — `frontend/src/App.jsx` defines the route tree; protected routes
  are wrapped in `frontend/src/routes/ProtectedRoute.jsx`, which reads auth state and
  either renders its children or `<Navigate to="/login" />`.

- **State management** — no Redux/Zustand/etc. Auth state lives in
  `frontend/src/context/AuthContext.jsx` (React Context + `useState`), because it's
  global, low-frequency-changing state (log in once, stays valid for the session).
  Everything else (issue lists, filters, dashboard numbers) is local `useState`/`useMemo`
  inside the page that owns it, fetched via custom hooks (`useIssues`, `useProjects`,
  `useDashboard` in `frontend/src/hooks/`).
  - *"Why not Redux?"* — There's no cross-cutting state that many unrelated components
    need simultaneously except auth. Introducing a global store for page-local data
    (an issue list that only `ProjectDetail` cares about) would add indirection with no
    payoff at this scale.

- **API service layer** — `frontend/src/services/apiClient.js` is a single configured
  axios instance: base URL from `VITE_API_URL`, a request interceptor that attaches
  `Authorization: Bearer <token>`, and a response interceptor that redirects to
  `/login` on a 401. Every resource gets its own thin module (`authApi.js`,
  `projectsApi.js`, `issuesApi.js`, `commentsApi.js`, `labelsApi.js`, `dashboardApi.js`)
  that wraps `apiClient` calls. *Why:* no component ever imports axios directly or
  hardcodes a URL string — if an endpoint's path or payload shape changes, there's
  exactly one place to update it, and the interceptors (auth header, 401 handling) are
  applied uniformly with no chance of a component forgetting to attach a token.

- **Authentication state** — `AuthContext` holds `{ user, token, isAuthenticated }`,
  persisted to `localStorage` so a page refresh doesn't log the user out. `login` /
  `register` call the API, store the returned user+token, and `logout` clears both
  (see Section 6 for the full flow).

- **Forms** — `IssueForm`, `CommentForm`, `MemberManagement`'s add-member form, `Login`,
  `Register` all follow the same pattern: local state per field, a `submitting` boolean
  to disable the button and show a loading state during the request, and a caught error
  rendered in a `form-error-banner` element using the API's `{error:{message}}` shape
  directly — the backend's validation message is what the user sees, so there's no
  duplicated validation logic between client and server for the error *text* (though
  basic required-field checks do run client-side first for instant feedback).

- **Error / loading / empty states** — every data-fetching page distinguishes three
  states explicitly: `loading` (fetch in flight → "Loading…"), an empty result (e.g. "No
  issues match your filters"), and a fetch error (caught and displayed, not silently
  swallowed).

---

## 4. Backend

Stack: **Node.js + Express 4 + Prisma 5**, plain CommonJS JavaScript.

- **Routes** (`backend/src/routes/*.js`) — declare the HTTP verb, path,
  `express-validator` rules, which middleware guards the route (`authenticate`,
  `requireRole`, `requireProjectRole`), and which controller function handles it. Example
  from `issueRoutes.js`:
  ```js
  router.post(
    '/projects/:projectId/issues',
    authenticate,
    [ body('title').isString().trim().notEmpty(), /* ...more validators... */ ],
    validate,
    requireProjectRole(),
    issueController.createIssue
  );
  ```
  Reading top to bottom, that line *is* the endpoint's contract: must be logged in,
  body must have a valid title, validation errors short-circuit to a 400, caller must be
  a member of the target project, then (and only then) `createIssue` runs.

- **Controllers** (`backend/src/controllers/*.js`) — thin. A controller pulls values off
  `req`, calls exactly one service function, and maps the result to a status code:
  ```js
  const createIssue = asyncHandler(async (req, res) => {
    const issue = await issueService.createIssue(req.params.projectId, req.user.id, req.body);
    res.status(201).json(issue);
  });
  ```
  `asyncHandler` (`backend/src/utils/asyncHandler.js`) wraps the handler so a thrown/
  rejected promise is forwarded to Express's error middleware instead of crashing the
  process or needing a `try/catch` in every single controller.

- **Services** (`backend/src/services/*.js`) — own the business logic and are the only
  layer allowed to import the Prisma client. This is where "is this actually allowed"
  business rules live (e.g. `projectService` rejecting removal of a project's last ADMIN
  with a 409), where multi-step operations are wrapped in `prisma.$transaction(...)` so
  they're atomic (creating an issue *and* writing its "created" Activity row together —
  see `issueService.createIssue`), and where response shaping happens (`serializeIssue`
  strips Prisma's internal `_count` wrapper into a flat `commentCount` field).

- **Middleware** (`backend/src/middleware/*.js`) —
  - `auth.js`: `authenticate` (verifies the JWT), `requireRole(...roles)` (platform-role
    gate), `requireProjectRole(...roles)` (project-membership gate — see Section 7).
  - `validate.js`: turns accumulated `express-validator` errors into a single 400 with a
    `details` array, so every route gets consistent validation-error formatting for free.
  - `errorHandler.js`: the single place that turns a thrown `AppError` (or an unexpected
    Prisma error code like `P2002` unique-constraint) into the final JSON response.
  - `rateLimiter.js`: `authLimiter` (10 requests/15min, shared across
    `/api/auth/login` and `/api/auth/register`) and a lighter `apiLimiter` on `/api`
    generally.

- **Validation** — `express-validator` at the route layer (structural checks: is this a
  string, is this one of the allowed enum values, is this required). Business-rule
  validation (e.g. "does this `labelId` actually belong to this project") happens in the
  service layer, because it requires a database lookup and doesn't belong in route
  declarations.

- **Error handling** — every expected failure is a thrown `AppError(status, message,
  code, details?)`. There is exactly one `catch`-equivalent for the whole app: the
  centralized `errorHandler` middleware, mounted last in `app.js`. Nothing else in the
  codebase writes `res.status(...).json({error...})` directly except that one file —
  which is what "centralized" actually means here, not just "there's an error handler
  somewhere."

- **REST API design** — resource-oriented URLs (`/api/projects/:id`,
  `/api/issues/:id/comments`), HTTP verbs mapped to CRUD intent (see Section 9's table
  for the full list and the reasoning per verb).

---

## 5. Database

Schema lives in `backend/prisma/schema.prisma`. Eight models:

### `User`
- **Purpose:** an account. Holds the platform-wide `role` enum (`ADMIN`,
  `PROJECT_MANAGER`, `DEVELOPER`) used for a small number of platform-level checks —
  most authorization is actually project-scoped (see Section 7).
- **PK:** `id` (UUID). **Unique:** `email`.
- **Relations:** one-to-many to `ProjectMember` (memberships), `Issue` (twice — as
  reporter and as assignee, via two named relations `"Reporter"`/`"Assignee"` since a
  single table can't infer which FK means what), `Comment`, `Activity`.
- **Never leaked:** the bcrypt `password` hash never appears in any API response — every
  path back to the client goes through an explicit field whitelist (`{id, email, name,
  role}`), not a raw Prisma object dump.

### `Project`
- **Purpose:** a container for issues and members.
- **PK:** `id` (UUID). **Relations:** one-to-many to `ProjectMember`, `Issue`, `Label`.

### `ProjectMember`
- **Purpose:** the join table that makes membership — and per-project role — explicit.
  This is the single most important table in the schema; see Section 7 for why.
- **PK:** `id`. **FKs:** `userId → User`, `projectId → Project`, both `onDelete:
  Cascade` (deleting a user or project cleans up its memberships automatically —
  no orphaned rows).
- **Constraint:** `@@unique([userId, projectId])` — a user can only have *one* role per
  project, enforced at the database level, not just in application code.
- **Index:** `@@index([projectId])`, `@@index([userId])` — both directions of the
  membership lookup are queried constantly (project's member list; a user's project
  list), so both get an index rather than relying on the composite unique alone.

### `Issue`
- **Purpose:** the core work item.
- **PK:** `id`. **FKs:** `projectId → Project` (Cascade — deleting a project deletes its
  issues), `assigneeId → User` nullable (`onDelete: SetNull` — deleting a user doesn't
  delete their assigned issues, it just unassigns them), `reporterId → User`
  (`onDelete: Restrict` — deliberately *cannot* delete a user who has reported issues,
  since an issue must always have a reporter; this is a real constraint choice, not an
  oversight).
- **Enums:** `status` (`TODO`/`IN_PROGRESS`/`IN_REVIEW`/`DONE`, default `TODO`),
  `priority` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`, default `MEDIUM`).
- **Indexes:** `projectId`, `assigneeId`, `reporterId`, `status`, `priority`, plus
  composite `[projectId, createdAt]` and `[projectId, updatedAt]` — the composites exist
  because the issue-list endpoint's default query is "all issues in project X, sorted by
  createdAt/updatedAt," which a composite index serves directly instead of index-then-sort.

### `Comment`
- **Purpose:** a threaded note on an issue. **FKs:** `issueId` (Cascade), `authorId`
  (Cascade). **Index:** `issueId`, `authorId`.

### `Label`
- **Purpose:** a project-scoped tag (e.g. "bug", "ux"). **Constraint:**
  `@@unique([projectId, name])` — the same label name can exist in two different
  projects but not twice in one.

### `IssueLabel`
- **Purpose:** the many-to-many join table between `Issue` and `Label` — an issue can
  have several labels, a label can be attached to several issues. **PK:** a composite
  `@@id([issueId, labelId])`, not a synthetic `id` — there's no reason for a join row to
  need its own identity beyond the pair it joins.

### `Activity`
- **Purpose:** an append-only audit log entry ("Alice changed status from TODO to
  IN_PROGRESS"). **FKs:** `issueId`, `userId` (both Cascade). **Field:** `details` is a
  `Json` column — its shape varies per `action` (e.g. `{from, to}` for a status change,
  `{added, removed}` for a label change), which is why it's untyped JSON rather than a
  rigid column set.

### How these interact when a user creates an issue

1. Frontend calls `POST /api/projects/:projectId/issues` with `{title, priority?,
   assigneeId?, labelIds?}`.
2. `authenticate` middleware verifies the JWT → `req.user`. `requireProjectRole()`
   queries `ProjectMember` for `(req.user.id, projectId)` — no row, no access, regardless
   of the caller's platform `role`.
3. `issueService.createIssue` validates `assigneeId` (must be a real `User`) and
   `labelIds` (must all be `Label` rows belonging to *this* `projectId` — you can't
   attach another project's label).
4. A single `prisma.$transaction` does two writes atomically: creates the `Issue` row
   (with `status: 'TODO'` implicit default, `reporterId` forced to `req.user.id` — never
   trusted from the request body), and if `labelIds` were given, creates the
   corresponding `IssueLabel` join rows in the same `create` call via a nested write.
5. Still inside the transaction, `activityService.recordActivity` writes one `Activity`
   row (`action: 'created'`).
6. If any step fails, the whole transaction rolls back — you never end up with an issue
   that has no activity record, or a half-attached label set.

---

## 6. Authentication

Step-by-step, matching `backend/src/services/authService.js`,
`backend/src/middleware/auth.js`, and `frontend/src/context/AuthContext.jsx` exactly:

1. **User submits credentials** — `Login.jsx` calls `authApi.login({email, password})`.
2. **Server finds the user** — `authService.login` does
   `prisma.user.findUnique({where:{email}})`. If no match, respond 401 immediately
   (deliberately the *same* generic message as a wrong password — see Section 10 on why).
3. **Password is verified** — `bcrypt.compare(plainPassword, user.password)`. The stored
   value is never the plaintext password, and bcrypt's comparison is what actually
   matters: it re-hashes the input with the same salt embedded in the stored hash and
   compares in constant time.
4. **JWT is generated** — `jwt.sign({sub: user.id, role: user.role}, JWT_SECRET,
   {expiresIn: JWT_EXPIRES_IN})`. The payload is intentionally minimal: just enough to
   identify the user and their platform role, not the whole user object (a JWT payload
   is base64-encoded, not encrypted — anyone can decode and read it, so nothing
   sensitive goes in it).
5. **Client stores/uses the auth state** — `AuthContext.login` receives `{user, token}`
   from the API, calls `persist()`, which writes both to `localStorage` and updates
   React state. `isAuthenticated` becomes `Boolean(token)`.
6. **Client sends credentials with protected requests** — `apiClient.js`'s axios request
   interceptor reads the token from `AuthContext`/storage and sets
   `Authorization: Bearer <token>` on every outgoing request automatically; no component
   manually attaches it.
7. **Backend middleware verifies the JWT** — `authenticate` in `auth.js` splits the
   header, requires the `Bearer` scheme, calls `jwt.verify(token, JWT_SECRET)`. On
   success it attaches `req.user = {id: payload.sub, role: payload.role}`; on any
   failure (missing header, malformed token, expired token, wrong signature) it responds
   401 uniformly.
8. **Request proceeds to the protected route** — only after `authenticate` calls
   `next()` does the route's own authorization middleware (`requireRole`/
   `requireProjectRole`) or controller run.

**Logout** is intentionally simple: `POST /api/auth/logout` returns `{success:true}` and
does nothing server-side, because the JWT is stateless — there's no server-side session
to invalidate. The actual logout is the client discarding the token
(`AuthContext.logout` clears `localStorage`). *The honest limitation:* a token remains
valid until it expires even after "logout," since there's no server-side revocation list.
This is a real, known tradeoff of stateless JWTs — see Section 15.

---

## 7. Authorization

**Authentication answers "who are you." Authorization answers "what are you allowed to
do."** They're deliberately separate middleware layers in this codebase —
`authenticate` never makes an allow/deny decision beyond "is this a valid token,"
and every authorization check happens in middleware or services that run *after* it.

- **Admin / Project Manager / Developer** — this is `User.role`, the *platform* role.
  It's checked in exactly one place that matters at platform scope: nothing, actually —
  by design, almost nothing in this app is gated purely by platform role, because
  platform role alone doesn't tell you whether someone should touch *this specific
  project*. (It exists for future platform-level admin tooling, and is returned to the
  client for UI purposes, but the real authorization workhorse is project membership.)

- **Project membership is the real authorization boundary.** The `ProjectMember` table
  is (userId, projectId, role) — the *same* three role names (Admin/PM/Developer), but
  scoped to one project. A user can be a Developer on Project A and an Admin on Project
  B simultaneously. `requireProjectRole(...roles)` middleware:
  1. Resolves the target project id from the route params.
  2. Looks up `ProjectMember` for `(req.user.id, projectId)`.
  3. No row → not a member → **403** (or **404** if the project itself doesn't exist —
     see the war story in Section 14 about this exact distinction).
  4. Row exists but its `role` isn't in the allowed list → **403**.
  5. Called with *no* role arguments (`requireProjectRole()`) → membership alone is
     sufficient, any project role passes — used for actions any teammate should be able
     to do (view the project, create an issue, comment, add a label).
  6. Called with roles (`requireProjectRole('ADMIN', 'PROJECT_MANAGER')`) — used for
     destructive/managerial actions (delete a project, remove a member, delete a label).

- **Why frontend-only permission checks are not secure.** The frontend *does* hide UI
  it doesn't think the user should see (`RoleGate` conditionally renders the
  delete-project button, the member-management form, etc.) — but that is UX polish, not
  security. Anyone can open browser devtools, or just use `curl`/Postman directly
  against the API with a valid token, completely bypassing every React component. The
  backend re-checks every single authorization rule independently of what the frontend
  sent or rendered — nothing about a request's legitimacy is ever inferred from the
  client. Concretely: `PATCH /api/projects/:id` doesn't trust a `role` field in the
  request body at all; it looks up the *caller's actual* `ProjectMember` row from the
  database using the JWT-verified `req.user.id`, every single time.

---

## 8. Issue Lifecycle

1. **Create** — `IssueForm` (frontend) → `POST /api/projects/:id/issues` → membership
   check → `issueService.createIssue` → transaction writes `Issue` + `Activity('created')`
   → Prisma → Postgres. Response flows back and the new issue appears in the board.
2. **Assign** — `PATCH /api/issues/:id` with `{assigneeId}`. `issueService.updateIssue`
   diffs the *current* assignee against the requested one; if different, validates the
   new assignee is a real user, updates the row, and writes
   `Activity('assignee_changed', {from, to})`. If the value didn't actually change, no
   activity row is written — the diff logic (Section 4/5) exists specifically to avoid a
   noisy audit trail of no-op writes.
3. **Change status** — same `PATCH` endpoint, `{status}`. Diffed the same way, writes
   `Activity('status_changed', {from, to})`. There's no separate state-machine
   validation restricting which status transitions are legal (e.g. nothing stops
   `DONE → TODO`) — every enum value is a legal target from every other. That's a
   conscious scope decision, not an oversight; see Section 16 for what a stricter
   workflow engine would add.
4. **Add a comment** — `POST /api/issues/:id/comments`, any project member (not just the
   reporter/assignee) can comment. This does **not** write an `Activity` row through the
   generic diff path — the comment creation itself is its own event.
5. **Change priority** — identical mechanism to status: diffed, `Activity('priority_changed', ...)`.
6. **Complete the issue** — mechanically identical to any other status change
   (`PATCH {status: 'DONE'}`); it's not a special endpoint. The dashboard's
   `completedIssues`/`openIssues` counters are a live `COUNT(*) WHERE status = 'DONE'`
   query, not a separately maintained counter, so there's no risk of them drifting out
   of sync with the issues table.

Every one of these touches all four layers: **frontend** (form/optimistic UI + API
call) → **API** (route validation + auth middleware) → **backend** (service business
logic + activity diffing, wrapped in a transaction) → **database** (the `Issue` row and
one or more `Activity` rows, atomically).

---

## 9. REST API

| Method | Endpoint | Purpose | Auth required? | Authorization required? |
|---|---|---|---|---|
| POST | `/api/auth/register` | Create an account | No | No |
| POST | `/api/auth/login` | Get a JWT | No | No |
| POST | `/api/auth/logout` | Client-side token discard (no-op server-side) | Yes | No |
| GET | `/api/auth/me` | Current user's profile | Yes | No |
| GET | `/api/projects` | List projects the caller belongs to | Yes | Implicit (query scoped to caller's memberships) |
| POST | `/api/projects` | Create a project (creator becomes Admin) | Yes | No (any authenticated user can create) |
| GET | `/api/projects/:id` | Project detail | Yes | Must be a member (any role) |
| PATCH | `/api/projects/:id` | Update name/description | Yes | Member with Admin/PM role |
| DELETE | `/api/projects/:id` | Delete a project | Yes | Member with Admin role |
| POST | `/api/projects/:id/members` | Add a member | Yes | Member with Admin/PM role |
| DELETE | `/api/projects/:id/members/:userId` | Remove a member | Yes | Member with Admin/PM role |
| GET | `/api/projects/:projectId/issues` | List/filter/search/sort/paginate issues | Yes | Must be a member (any role) |
| POST | `/api/projects/:projectId/issues` | Create an issue | Yes | Must be a member (any role) |
| GET | `/api/issues/:id` | Issue detail (comments, labels, activity refs) | Yes | Must be a member of the issue's project |
| PATCH | `/api/issues/:id` | Edit any issue field | Yes | Must be a member of the issue's project |
| DELETE | `/api/issues/:id` | Delete an issue | Yes | Reporter, or member with Admin/PM role |
| GET | `/api/issues/:id/comments` | List comments (paginated) | Yes | Must be a member |
| POST | `/api/issues/:id/comments` | Add a comment | Yes | Must be a member |
| GET | `/api/issues/:id/activity` | Issue's audit trail | Yes | Must be a member |
| GET | `/api/projects/:projectId/labels` | List labels | Yes | Must be a member (any role) |
| POST | `/api/projects/:projectId/labels` | Create a label | Yes | Must be a member (any role) |
| DELETE | `/api/projects/:projectId/labels/:id` | Delete a label | Yes | Member with Admin/PM role |
| GET | `/api/dashboard` | Aggregated stats across caller's projects | Yes | Implicit (scoped to caller's memberships) |

**Why each verb:** `GET` for anything that only reads and is safe to cache/retry.
`POST` for creating a new resource (and for `login`/`logout`/`register`, which don't map
cleanly to a resource but do cause a state change, which rules out `GET`). `PATCH` (not
`PUT`) for updates, because every update endpoint accepts a *partial* body — you send
only the fields you're changing, not the full resource — which is exactly what `PATCH`
means and `PUT` (full replacement) doesn't. `DELETE` for removal, always returning
`204 No Content` on success (nothing meaningful to return once the resource is gone).

---

## 10. Security

**bcrypt** — passwords are hashed with bcrypt (`backend/src/utils/hash.js`) before ever
touching the database; the plaintext password exists only for the instant it's in
memory during registration/login. bcrypt is deliberately slow (it's designed to be
computationally expensive), which makes brute-forcing a stolen hash database
impractical compared to a fast hash like SHA-256.

**JWT** — stateless bearer tokens, signed (not encrypted) with `JWT_SECRET`, expiring
after `JWT_EXPIRES_IN` (default `1d`). Signing prevents tampering (change one byte of
the payload and the signature no longer verifies) but does **not** hide the payload's
contents from anyone holding the token — which is why only `{sub, role}` goes in it, per
Section 6.

**Password security** — never logged, never returned in any API response (whitelisted
serialization, not a blocklist), minimum-length validated at registration via
`express-validator`.

**Authorization** — see Section 7. The short version for an interviewer: every mutating
endpoint re-derives the caller's permissions from the database on every request; nothing
is cached or trusted from a previous request or from the client.

**Validation** — `express-validator` at the route boundary rejects malformed input
before it reaches business logic (see Section 4). This is also a security control, not
just a correctness one: it's the first line of defense against malformed/oversized
payloads.

**Rate limiting** — `express-rate-limit` on `/api/auth/login` and `/api/auth/register`
specifically (10 requests / 15 minutes / IP, shared across both endpoints so an attacker
can't dodge the login limiter by hammering register instead). This blunts, not
eliminates, credential-stuffing and brute-force attacks — it's per-IP, so a distributed
attack from many IPs isn't stopped by this alone. A lighter global limiter (300
req/15min) sits on `/api/` as defense-in-depth.

**CORS** — configured via the `cors` package, restricted to `FRONTEND_URL` from the
environment rather than left wide open, so an arbitrary third-party site's JavaScript
can't make authenticated requests against this API using a user's browser session.

**Environment variables** — `JWT_SECRET`, `DATABASE_URL`, and all other secrets live in
`.env` files that are git-ignored (`.gitignore` excludes `.env` and `.env.*`, explicitly
allowlisting only the `.env.example`/`.env.test.example` templates). Nothing sensitive
is hardcoded in source.

**SQL injection** — Prisma parameterizes every query it builds; there is no raw string
concatenation of user input into SQL anywhere in this codebase (no `$queryRawUnsafe` is
used). This isn't a manually-added protection so much as a property of not writing raw
SQL at all.

**XSS** — React escapes all interpolated content by default (`{issue.title}` in JSX is
text, not `innerHTML`); the codebase does not use `dangerouslySetInnerHTML` anywhere, so
there's no path for stored issue/comment text to execute as script in another user's
browser.

**CSRF** — low practical risk here specifically *because* auth is a bearer token in a
custom header (`Authorization`), not a cookie. CSRF exploits the browser's automatic
cookie-attachment behavior; since this app doesn't rely on cookies for auth, a
malicious site can't "ride" an authenticated request the way it could with
cookie-based sessions. (If this app switched to cookie-based auth for XSS-hardening
reasons, CSRF tokens would then become necessary — the two defenses trade off against
each other, which is worth knowing even though it doesn't apply to the current design.)

**What this app does *not* protect against, honestly:** no email verification on
registration, no password-reset flow, no 2FA, no token revocation/blocklist (a "leaked
but not expired" token stays valid — see Section 15's JWT-vs-sessions discussion), no
audit logging of failed auth attempts beyond what the rate limiter counts, no
distributed rate limiting (in-memory counter, per-process — resets if the server
restarts, and doesn't share state across horizontally scaled instances). These are
reasonable, explicit scope cuts for a portfolio project, not blind spots you should
pretend don't exist in an interview.

---

## 11. Testing

**What was tested and why:** the backend test suite (Jest + Supertest, 90 tests across
6 files in `backend/tests/`) hits real HTTP endpoints against a real (disposable)
Postgres database — these are integration tests, not mocked unit tests, because the
thing most likely to break in this app is the *interaction* between auth middleware,
authorization checks, and business logic, which a mocked test would hide.

- `auth.test.js` — registration (success, duplicate email → 409, missing fields → 400),
  login (correct/wrong password, unknown email), that a password hash never appears in
  a response body, `GET /me`, and every JWT-failure mode (missing/malformed/wrong-secret/
  missing-Bearer-scheme token) → 401.
- `projects.test.js` — CRUD, that only Admin/PM roles can update/delete, that a
  Developer is forbidden (403) from doing so, member add/remove, and the 404-vs-403
  distinction for nonexistent vs. forbidden projects.
- `issues.test.js` — creation (default status/priority, explicit priority/assignee),
  filtering by status/priority, and validation/authorization failure paths.
- `comments.test.js` — creation by any member (not just the reporter), 403 for
  non-members, 404 for a nonexistent issue.
- `labels.test.js` — creation, the 409 duplicate-name-within-project case, 403 for
  non-members, list, delete.
- `dashboard.test.js` — that aggregate counts are correctly scoped to the caller's own
  projects and exclude issues from projects they don't belong to.

**Why these matter more than "does the getter return the field":** every one of these
is testing a *decision* the system makes (is this person allowed to do this? did
changing this field write the audit record it should have? does a duplicate get
rejected?), not just that data round-trips through the ORM correctly.

**Frontend tests** (Vitest + React Testing Library, 18 tests across 4 files in
`frontend/src/`) cover the highest-value interactive flows: `Login` (form render, error
display on rejected login, correct payload sent, successful-login navigation),
`ProtectedRoute` (redirect when unauthenticated, render children when authenticated),
`IssueCard` (correct rendering of title/status/priority/assignee), and
`MemberManagement` (role-gating, add/remove payloads, the 409-error-surfaced case).
These mock the API service layer rather than hitting a real backend, since the backend
already has its own much deeper integration coverage — the frontend tests exist to catch
UI-layer regressions (a broken prop, a missing null-check), not to re-prove business
logic.

**Commands:**
```sh
cd backend && npm test          # 90 integration tests (needs DATABASE_URL pointed at a disposable DB)
cd frontend && npx vitest run   # 18 component/flow tests
```

---

## 12. Docker

**Why Docker** — "works on my machine" is a real problem when the app has a hard
runtime dependency (Postgres) that needs to match a specific major version and be
network-reachable. Docker removes "did you install and configure Postgres correctly"
from the list of things that can go wrong for a new contributor or in CI.

**`docker-compose.yml`** defines three services: `postgres` (official `postgres:16-alpine`
image, with a healthcheck so dependents wait for it to actually be ready, not just for
the container to start), `backend` (built from `backend/Dockerfile`), and `frontend`
(built from `frontend/Dockerfile`, serving the production Vite build via a static file
server). `backend` declares `depends_on: postgres: condition: service_healthy`, so it
won't start trying to connect before Postgres can accept connections.

**How Postgres runs locally** — `docker compose up -d postgres` starts just the
database, leaving the developer free to run the backend/frontend directly with
`npm run dev` for fast reload during development, or bring up the full stack with
`docker compose up` for an end-to-end check. (One real detail worth being able to speak
to: this project's `docker-compose.yml` maps Postgres to host port `5442`, not the
default `5432` — chosen deliberately because the development machine already had two
other unrelated Postgres containers bound to `5432` and `5433`. This is exactly the
kind of "works in isolation, breaks next to other projects" issue Docker is supposed to
prevent, and the fix — a configurable host port plus a `DATABASE_URL` in `.env` that
matches it — is the correct one rather than fighting with other processes for a port.)

**Why this helps reproduce the environment** — a new developer (or a CI runner) gets an
identical Postgres major version, identical default credentials, and an identical empty
starting state, every time, without needing Postgres installed on their host OS at all.

---

## 13. CI/CD

**What it does** — `.github/workflows/ci.yml` defines two jobs: `backend-test` and
`frontend-build`.

- `backend-test` spins up a `postgres:16-alpine` **service container** (GitHub Actions'
  built-in way to run a sidecar container alongside the job, with a healthcheck), then:
  installs dependencies, runs `prisma generate`, applies the schema
  (`prisma migrate deploy`, falling back to `prisma db push --accept-data-loss` if no
  migration history exists yet — safe because a CI test database is disposable), and
  runs the full 90-test suite.
- `frontend-build` installs dependencies and runs `npm run build` (the production Vite
  build) — this catches import errors, syntax errors, and build-time misconfiguration
  that `npm run dev` might not surface.

**When it runs** — on every `push` to `main` and every `pull_request` targeting `main`.

**Why automated testing here matters** — this is what actually enforces "you cannot
merge code that breaks authentication, authorization, or the production build." Without
CI, that enforcement depends on every contributor remembering to run tests locally
before pushing, which doesn't scale past one person and isn't reliable even for one
person.

---

## 14. Difficult Problems

**Problem 1 — an authorization bug that only showed up when two independently-built
pieces met.**
*What was difficult:* `requireProjectRole(...roles)` is called two ways in this
codebase: with specific roles (`requireProjectRole('ADMIN', 'PROJECT_MANAGER')` for
manager-only actions) and with *no* arguments at all (`requireProjectRole()`, intended
to mean "any project member is fine, just check membership"). The middleware's
implementation checked `roles.includes(membership.role)` — and `[].includes(anything)`
is *always* `false`. So `requireProjectRole()` was silently rejecting every legitimate
member, including the project's own Admin, from viewing their own project.
*Approach:* found by running the integration test suite, not by manual testing — a test
asserting "a member can `GET` their own project" returned 403 instead of 200. Fixed by
special-casing an empty roles list to mean "membership alone is sufficient":
`roles.length === 0 || roles.includes(membership.role)`.
*Tradeoff:* the alternative was to never allow a no-args call and instead require every
call site to spell out all three roles explicitly (`requireProjectRole('ADMIN',
'PROJECT_MANAGER', 'DEVELOPER')`) — more verbose, and easy to typo/forget a role when
adding a new endpoint, whereas the empty-list convention makes "any member" the
obviously-named default case.
*Interview answer:* "I found a real authorization bug — a helper that was supposed to
mean 'any project member' was actually written so that argument-less form always denied
access, because checking membership against an empty allow-list is vacuously false in
JavaScript. My integration test suite caught it before it shipped, which is exactly the
scenario integration tests are for — a unit test of the middleware in isolation might
have tested it with explicit roles and never exercised the no-args case at all."

**Problem 2 — 404 vs. 403 without leaking information or doubling every query.**
*What was difficult:* when a caller isn't authorized to see a project, should the API
say "403 forbidden" (implying it exists but you can't see it) or "404 not found"
(hiding whether it exists at all)? And separately: what should it say when the project
genuinely doesn't exist? Collapsing both cases into the same status code is defensible
either way, but this app wanted 404 for genuinely-missing resources and 403 for
exists-but-forbidden, which requires knowing which case you're in.
*Approach:* the membership-check middleware only does a *second* query (does this
project exist at all) on the failure path — if membership succeeds, no extra query
ever runs. So the common case (an authorized member) pays zero extra cost, and only the
denied-access case pays one extra lookup.
*Tradeoff:* the simpler alternative (always 403 on any denial, existent or not) avoids
the second query entirely and arguably leaks less information (an attacker enumerating
project IDs can't tell real ones from fake ones by response code). The current app
favors developer/API-consumer ergonomics over that specific enumeration-resistance
property, which is a reasonable choice for an internal tool but would be reconsidered
for a multi-tenant SaaS product with untrusted external users probing the API.
*Interview answer:* "I made a deliberate choice to distinguish 404 from 403 rather than
collapsing them, because it's more useful for API consumers — but I only pay for that
distinction's extra database query on the failure path, not on every request."

**Problem 3 — designing an activity/audit trail that doesn't spam noise.**
*What was difficult:* naively, every `PATCH /api/issues/:id` could just write one
generic "issue updated" activity row. That's nearly useless as an audit trail — it
doesn't say *what* changed. But writing one row per changed field, only when the value
actually changed (not just because the field was present in the request body), requires
diffing the current DB state against the incoming patch before deciding what to write.
*Approach:* `issueService.updateIssue` loads the current row first, then for each
patchable field, compares old vs. new and only stages a DB write and an activity entry
if they actually differ; labels get their own added/removed diff (since they're a
many-to-many set, not a scalar). Everything — the issue update and however many activity
rows result — happens in one `prisma.$transaction`, so a partial write can't happen.
*Tradeoff:* this is more code than "just write one row per PATCH call," and it means the
service has to fetch the row twice conceptually (once to diff, implicitly again via the
final re-fetch for the response) — a small cost for a much more useful audit trail.
*Interview answer:* "I diff the incoming patch against the current row so the activity
log records specific field-level changes with before/after values, not just 'something
changed' — and I only write an activity row when a value actually changed, so a
no-op PATCH doesn't pollute the history."

**Problem 4 — pagination, filtering, search, and sorting on the same endpoint without
it turning into an unmaintainable pile of conditionals.**
*What was difficult:* `GET /api/projects/:projectId/issues` supports free-text search
(title/description), filtering by status/priority/assignee/label, sorting by
createdAt/updatedAt in either direction, and page/limit pagination — all optional, all
composable simultaneously.
*Approach:* build a Prisma `where` object incrementally — start with the mandatory
`{projectId}`, and only add a key for each filter that was actually supplied in the
query string (`if (query.status) where.status = query.status`). Search becomes an `OR`
of two `contains`/`insensitive` clauses. Sorting whitelists the allowed field names
against a constant array before trusting user input (`SORTABLE_FIELDS.includes(...)`)
rather than passing a raw query param straight into `orderBy`, which would let a client
sort by an arbitrary (or nonexistent) column name. Pagination is parsed and bounded in
one shared utility (`parsePagination`, capping `limit` at 100) so no endpoint can be
asked for an unbounded result set.
*Tradeoff:* offset-based pagination (`skip`/`take`) was chosen over cursor-based
pagination for simplicity — it's easier to implement and to reason about ("page 3 of
5"), but degrades in performance on very large offsets and can skip/duplicate rows if
data is being inserted concurrently while paging. Fine at this scale; a real concern
past a few hundred thousand rows per project (see Section 16).
*Interview answer:* "I build the Prisma `where` clause incrementally so each filter is
independent and optional, and I whitelist sortable fields rather than trusting a raw
column name from the query string, since that's a real injection-adjacent risk even
through an ORM — Prisma would happily order by whatever field name you hand it."

**Problem 5 — local development port conflicts on a machine running several unrelated
projects' Docker containers.**
*What was difficult:* the default Postgres port `5432` was already bound by a native
Postgres install on the development machine, and the next obvious fallback, `5433`, was
already taken by a *different* project's Docker container. Silent connection failures
(wrong credentials, because the connection was actually reaching a different, unrelated
database) were the first symptom, not an obviously "port in use" error.
*Approach:* diagnosed by checking what process actually owned the port
(`netstat`/`Get-Process`) rather than assuming Docker's port mapping was broken, then
remapped this project's `docker-compose.yml` to an unused port (`5442`) and made sure
every place that referenced the connection string (`.env.example`,
`backend/.env.test.example`, `backend/prisma/README.md`) was updated consistently.
*Tradeoff:* hardcoding *any* specific port is inherently fragile on a shared
development machine; a more robust fix would let Docker assign a random free host port
and read it back programmatically, but that adds complexity for a problem that, in
practice, is solved well enough by "pick a port that's actually free and document it."
*Interview answer:* "I hit a real port conflict where three different Postgres
instances — a native install and two other projects' containers — were all competing
for the standard ports, and the failure mode was misleading (looked like a bad
password, was actually the wrong database entirely). I traced it by checking which
process actually owned the port, not by guessing at the connection string."

---

## 15. Important Tradeoffs

1. **PostgreSQL vs. MongoDB.** This data is inherently relational — issues belong to
   projects, have an assignee and reporter (both `User` foreign keys), many-to-many
   labels, and a project's authorization depends on a join through `ProjectMember`.
   Modeling that in MongoDB means either deeply nested documents (which duplicate data
   and make "does this user have access to this issue" a multi-hop lookup) or manual
   application-level joins with none of the referential-integrity guarantees Postgres
   gives for free (`onDelete: Cascade`/`Restrict`, unique constraints). Postgres is the
   right fit for this shape of data.

2. **Prisma vs. raw SQL/query builder (e.g. Knex).** Prisma's generated client is typed
   against the actual schema, catches field-name typos, and its migration system keeps
   schema history versioned and reproducible. The tradeoff is less control over exact
   generated SQL and some overhead learning Prisma's specific query/transaction API —
   worth it here since the queries in this app aren't exotic enough to need hand-tuned
   SQL, and the productivity/safety win is large.

3. **REST vs. GraphQL.** REST was chosen because the client's data-fetching needs here
   are simple and page-shaped (the issue board wants a list of issues; the dashboard
   wants a fixed aggregate shape) rather than requiring arbitrary, client-specified
   field selection across deeply nested relations. GraphQL's main advantages —
   avoiding over-fetching and letting the client shape the response — matter most when
   you have many different client types with very different data needs (web, mobile,
   third-party integrations) hitting the same API; this app has one client.

4. **JWT vs. server-side sessions.** JWT was chosen for statelessness — any backend
   instance can verify a token without a shared session store, which matters for
   horizontal scaling (Section 16). The real cost, and it's a real one: a JWT can't be
   revoked before it expires without adding back a server-side blocklist (which
   reintroduces the exact state-sharing problem JWTs were chosen to avoid). This app
   accepts that tradeoff with a short-ish expiry (`1d`) as the mitigation, which is a
   reasonable middle ground, not a solved problem — a "logout everywhere" or "force
   password-change invalidates existing sessions" feature would require adding
   server-side state back in.

5. **React local/context state vs. a global store (Redux/Zustand).** Covered in
   Section 3 — the app has exactly one piece of genuinely global, cross-cutting state
   (auth), which Context handles fine. A global store earns its complexity when many
   unrelated parts of the UI need to read *and write* shared state; introducing one here
   preemptively would be solving a problem the app doesn't have.

6. **Monolithic backend vs. microservices.** One Express service handles auth,
   projects, issues, comments, labels, and the dashboard. At this scale (a handful of
   related resources, one team, one deploy target), microservices would add network
   calls, distributed-transaction complexity (the atomic issue+activity write in
   Section 4 becomes much harder across service boundaries), and operational overhead
   for no corresponding benefit — there's no part of this domain with different scaling
   characteristics or a different team boundary that would justify splitting it.

---

## 16. Scalability

Honest baseline: this app currently runs as one backend instance and one Postgres
instance, with no caching layer, no background job queue, and no CDN. Here's what
would actually need to change at each order of magnitude — described as what
*would* be added, not implied to already exist.

**100 → 10,000 users:**
- The existing indexes (Section 5) already cover the query patterns that would start to
  hurt first (issue list filtering/sorting, membership lookups) — this is why they were
  added up front rather than reactively.
- The backend is already stateless (JWT auth, no server-side session/in-memory state
  tied to a specific instance) *except* for the rate limiter, which currently keeps its
  counters in-process. Running more than one backend instance behind a load balancer at
  this stage would need the rate limiter's counters moved to a shared store (Redis) so
  limits are enforced consistently across instances rather than resetting per-instance.
- Connection pooling to Postgres (e.g. PgBouncer) becomes worth adding once concurrent
  request volume starts approaching Postgres's default max-connections ceiling.

**10,000 → 1,000,000 users:**
- **Caching** — the dashboard aggregation (Section 5's `groupBy` queries) is the first
  candidate: it's read-heavy, computed from data that changes less often than it's
  viewed, and currently recomputed from scratch on every request. A Redis cache with a
  short TTL (or invalidated on issue writes) would remove that recompute cost from the
  hot path.
- **Database read replicas** — most traffic here is reads (viewing issues, dashboards,
  project lists); routing reads to one or more replicas while keeping writes on the
  primary is the standard next step once a single Postgres instance's read capacity
  becomes the bottleneck.
- **Horizontal scaling / load balancing** — multiple backend instances behind a load
  balancer, which the stateless-JWT design already supports architecturally (Section
  15) — this is exactly the payoff of that earlier tradeoff.
- **Background jobs** — nothing in this app currently needs them (no email sending, no
  heavy computation), but at this scale, things like "notify all project members when
  an issue is assigned" would move to a queue (e.g. BullMQ/Redis or SQS) rather than
  happening synchronously inside the request that triggers them, so a slow notification
  provider can't slow down the API response.

**1,000,000+ users:**
- **Database sharding/partitioning** — likely by a tenant/organization boundary if this
  evolved into a multi-tenant product, since `Project` is the natural partition key
  (most queries are already scoped to a project or a user's set of projects).
- **Object storage + CDN** — not currently applicable (no file uploads/attachments
  exist in this app), but issue attachments would be the obvious feature that
  introduces this need — files go to S3/equivalent, served through a CDN, never
  through the application server.
- **Search** — free-text issue search (Section 4/14) currently uses Postgres
  `ILIKE`/`contains`, which is adequate at moderate scale but doesn't rank relevance
  and gets slow on very large text corpora; a dedicated search index
  (Elasticsearch/Postgres full-text search with proper `tsvector` columns) would
  replace it.

---

## 17. Interview Questions

### Beginner

**Q1: What does REST mean and how does this API follow it?**
A: Representational State Transfer — resources are addressed by URL, and HTTP verbs
express the action (GET=read, POST=create, PATCH=partial update, DELETE=remove). E.g.
`/api/projects/:id/issues` treats issues as a sub-resource of a project, and the same
URL responds differently based on verb.

**Q2: Why bcrypt instead of storing plain-text passwords, or just using SHA-256?**
A: Plain text is catastrophic if the database ever leaks. Fast hashes like SHA-256 are
*designed* to be fast, which makes brute-forcing billions of guesses per second
practical on stolen hashes. bcrypt is deliberately slow and includes a per-password
salt, making both rainbow-table attacks and brute force impractical at scale.

**Q3: What's the difference between authentication and authorization in this app?**
A: Authentication (the `authenticate` middleware) verifies *who* is making the request
by validating their JWT. Authorization (`requireRole`/`requireProjectRole`) decides
*what that verified identity is allowed to do* — they're separate middleware that
always run in that order.

**Q4: Why is `password` never included in an API response?**
A: Every response that includes a user goes through an explicit whitelist
(`{id, email, name, role}`), not a raw database object — so there's no risk of a new
field added to the `User` model accidentally leaking in a future response.

**Q5: What's a foreign key and give an example from this schema.**
A: A column that references another table's primary key, enforcing that the referenced
row actually exists. `Issue.projectId` references `Project.id` — you cannot create an
issue pointing at a project that doesn't exist; Postgres rejects it.

**Q6: What does `npm test` actually do here?**
A: Runs the Jest test suite (`backend/tests/*.test.js`) against a real, disposable test
database — 90 integration tests that spin up the Express app in-process (via Supertest)
and make real HTTP requests to it.

**Q7: Why is there a separate frontend and backend instead of one combined app?**
A: Separation of concerns — the frontend only knows REST/JSON, the backend owns all
data access and business rules. They can be deployed, scaled, and iterated on
independently (and in this project, actually are — two separate deployments).

**Q8: What is JSON Web Token (JWT) at a basic level?**
A: A signed (not encrypted) string with three parts — header, payload, signature —
that lets a server verify a claim (like "this is user X") without looking anything up,
as long as it trusts the signature.

**Q9: What HTTP status code does a validation failure return, and why that one?**
A: 400 Bad Request — the client sent a malformed request; nothing on the server side
went wrong, so it's not a 500, and it's not a permissions issue, so it's not 401/403.

**Q10: What's the purpose of `.env` files and why are they git-ignored?**
A: They hold environment-specific configuration and secrets (database credentials, JWT
secret). Git-ignoring them prevents secrets from ending up in source control history,
where they'd be visible to anyone with repo access indefinitely, even after being
"removed" in a later commit.

### Intermediate

**Q11: Walk me through what happens, end to end, when a user clicks "create issue."**
A: See Section 8, item 1 — form submit → `POST` with the JWT attached automatically by
the axios interceptor → `authenticate` verifies the token → `requireProjectRole()`
confirms membership → service validates assignee/labels → one DB transaction creates
the `Issue` row and an `Activity('created')` row → response flows back and the UI
updates.

**Q12: How does this app prevent a Developer role from deleting a project?**
A: `DELETE /api/projects/:id` is gated by `requireProjectRole('ADMIN')` — the
middleware looks up the caller's actual `ProjectMember` row for that project and
rejects with 403 if its `role` isn't `ADMIN`. This is enforced server-side regardless
of what the frontend does or doesn't show.

**Q13: Explain the `ProjectMember` table and why it's not just a `role` column on `User`.**
A: Authorization here is project-scoped, not global — the same user can be an Admin on
one project and a Developer on another. A single `role` column on `User` couldn't
express that; `ProjectMember` is the join table that makes per-project role explicit,
with `@@unique([userId, projectId])` ensuring exactly one role per user per project.

**Q14: What happens if two users try to add the same label name to the same project at
the same time?**
A: The `@@unique([projectId, name])` constraint on `Label` is enforced at the database
level, not just in application code — whichever request's `INSERT` reaches Postgres
second gets a unique-constraint violation, which the centralized error handler maps
(Prisma error code `P2002`) to a 409 Conflict response.

**Q15: Why does `updateIssue` wrap its work in a Prisma transaction?**
A: A single PATCH can change the issue row itself *and* the label join table *and*
write multiple activity rows. Without a transaction, a crash or error partway through
could leave the issue updated but the activity log incomplete (or vice versa) — the
transaction guarantees all of it commits together or none of it does.

**Q16: How would you test that a non-member can't view a project's issues?**
A: Exactly as `projects.test.js`/`issues.test.js` do — create two users and a project
owned by one of them, authenticate as the *other* user (who was never added as a
member), call the endpoint, and assert a 403 response.

**Q17: What's the difference between `requireRole` and `requireProjectRole` in this
codebase, and when would you use each?**
A: `requireRole` checks the caller's *platform-wide* `User.role`. `requireProjectRole`
checks their role within the *specific project* in the URL, by looking up
`ProjectMember`. Almost everything in this app uses the latter, because "can this user
touch this project" depends on project membership, not platform role.

**Q18: How does the dashboard avoid running a separate query for every single stat?**
A: `dashboardService.getDashboard` runs its independent queries (`totalIssues`,
`completedIssues`, `assignedToMe`, priority `groupBy`, status `groupBy`, recent
activity) concurrently via `Promise.all`, rather than sequentially awaiting each one —
same total query count, but they overlap in wall-clock time instead of stacking.

**Q19: What would happen if `JWT_SECRET` leaked?**
A: An attacker could forge a valid token for *any* user ID and role, completely
bypassing authentication — this is why it's a long random value stored only in
environment variables/deployment secrets, never committed, and rotating it would
immediately invalidate every existing token (since old tokens would fail signature
verification against the new secret).

**Q20: Why is pagination capped at a maximum `limit` of 100?**
A: To prevent a client (malicious or just buggy) from requesting an unbounded result
set in one request, which could return an enormous payload and put unnecessary load on
both the database and the response payload size — `parsePagination` clamps any
requested limit above 100 back down to 100.

### Advanced

**Q21: Describe the actual bug you found in `requireProjectRole` and how you'd prevent
that class of bug in the future.**
A: See Section 14, Problem 1. To prevent the class of bug: either write unit tests for
the middleware itself covering the no-args case explicitly, or redesign the API so
"any member" isn't expressed as a falsy-looking empty array at all (e.g. a separate,
explicitly-named `requireProjectMembership()` function instead of overloading
`requireProjectRole()`'s variadic-args form to mean two different things).

**Q22: This app returns 404 instead of 403 for a genuinely nonexistent project, but
403 for one that exists but the user can't access. What's the security tradeoff, and
when would you make the opposite choice?**
A: See Section 14, Problem 2. The current choice slightly favors API ergonomics over
enumeration-resistance (an attacker can distinguish "doesn't exist" from "exists, no
access" by status code). For a multi-tenant SaaS with untrusted/adversarial external
users, I'd collapse both to 403 (or even 404-for-both) to avoid confirming resource
existence to someone who shouldn't have access to begin with.

**Q23: If you needed to support "log out of all devices," what would you have to
change, given the current stateless-JWT design?**
A: You'd need to reintroduce server-side state — either a token blocklist (checked on
every `authenticate` call, which reintroduces a shared-state dependency across
instances) or a `tokenVersion`/`sessionVersion` column on `User` that gets embedded in
the JWT payload and bumped on logout-everywhere, invalidating all previously issued
tokens for that user without needing to track them individually.

**Q24: How would you change the schema/API to support issue attachments (file
uploads)?**
A: Add an `Attachment` model (`id, issueId, uploaderId, url, filename, sizeBytes,
createdAt`) with a FK to `Issue`. Files themselves would go to object storage (S3 or
equivalent), not the database — the DB only stores metadata and the storage URL/key.
The upload endpoint would generate a pre-signed upload URL rather than proxying the
file bytes through the Express server.

**Q25: Why use `groupBy` for the dashboard's byStatus/byPriority counts instead of
fetching all issues and counting them in JavaScript?**
A: `groupBy` pushes the aggregation into Postgres, which returns only 4-5 summary rows
(one per status/priority value) instead of every issue row in the caller's projects —
far less data transferred and far less work done in the Node.js process, and it scales
with the number of distinct enum values, not the number of issues.

**Q26: The issue list endpoint whitelists sortable fields (`createdAt`/`updatedAt`)
instead of taking a raw column name. What could go wrong if it didn't?**
A: An unvalidated `sortBy` passed straight into Prisma's `orderBy` could let a client
request sorting by an internal/sensitive field, cause a Prisma error on a nonexistent
column (a minor DoS/error-noise vector), or in a raw-SQL (non-Prisma) implementation,
open a genuine SQL injection path if the column name were ever string-concatenated
into a query.

**Q27: How would you add real-time updates (e.g. "someone else just changed this
issue's status while you were looking at it")?**
A: WebSockets (or Server-Sent Events) alongside the REST API — the backend would emit
an event when `updateIssue` commits, and connected clients viewing that issue would
receive a push and refresh, rather than relying on polling. This is not implemented
currently; the current UI's "freshness" is only as good as the last fetch/refetch.

**Q28: What's the N+1 query risk in this codebase, and where does it get avoided?**
A: N+1 happens when fetching a list of parents, then issuing one more query per parent
for related data. `issueService.listIssues` avoids it by using Prisma's `include` on the
list query itself (`issueInclude`, pulling reporter/assignee/labels/comment-count in
the *same* query batch via Prisma's query planner), rather than fetching issues and
then looping to fetch each one's labels separately.

**Q29: Why does `reporterId` use `onDelete: Restrict` while `assigneeId` uses
`onDelete: SetNull`?**
A: Different real-world semantics: an issue must always have *someone* who reported
it — deleting that user without resolving their reported issues first would leave data
in an invalid state, so the database actively prevents it. An issue being unassigned
(no assignee) is a perfectly normal, valid state, so deleting the assignee just clears
the field rather than blocking the deletion.

**Q30: If this needed to become multi-tenant (many separate organizations, data
must never cross between them), what would you change?**
A: Add an `Organization` model that `Project` (and likely `User`, if users don't span
orgs) belongs to, add `organizationId` to the relevant `where` clauses throughout every
service (or, more robustly, enforce it at the database layer with Postgres row-level
security so a missing `where` clause in application code *can't* leak cross-tenant
data), and make `organizationId` part of the JWT payload so it's available for
authorization checks without an extra lookup on every request.

---

## 18. 60-Second Explanation

"ProjectFlow is a Jira-style issue tracker I built full-stack — React frontend, Node/
Express REST API, PostgreSQL with Prisma as the ORM. Users create projects, invite
teammates with a role scoped to that specific project — Admin, Project Manager, or
Developer — and manage issues through a status workflow with comments, labels, and
assignment. The part I'd highlight is the authorization model: almost every permission
check is scoped to project membership, not just a global user role, because a real team
tool needs 'is this person on *this* project' to matter more than 'what's their title
platform-wide.' Every one of those checks happens server-side and gets re-verified on
every request — the frontend hides UI it thinks you shouldn't see, but that's just
polish, since the backend never trusts anything the client claims about who's allowed to
do what. I also built a full audit trail — every field change on an issue writes a
structured activity record with before/after values — and backed the whole thing with
90 backend integration tests and Docker/CI so it's actually reproducible and verified,
not just something that ran once on my machine."

---

## 19. 2-Minute Technical Explanation

"ProjectFlow is a full-stack issue tracker — think a scoped-down Jira. The stack is
React with Vite on the frontend, Express and Prisma on the backend, PostgreSQL for
storage, deployed as two separate services — the API on Railway with its own managed
Postgres, the frontend as a static build on Vercel.

The schema has eight models. The two worth understanding are `ProjectMember` and
`Activity`. `ProjectMember` is the join table between `User` and `Project` that carries
a per-project role — a user can be an Admin on one project and a Developer on another
simultaneously, which is the actual authorization boundary for almost every mutating
endpoint in the API. `Activity` is an append-only audit log — every meaningful change to
an issue (status, priority, assignee, labels) gets diffed against its previous value and
written as a structured `{from, to}` record inside the same database transaction as the
change itself, so the audit trail can never end up out of sync with the data it's
describing.

On the backend, I kept routes, controllers, and services strictly separated — routes
declare validation rules and which middleware guards them, controllers translate HTTP to
function calls and back, and services own all business logic and are the only layer
that touches Prisma. Authentication is JWT-based and stateless; authorization is a
separate middleware layer that runs after it and is checked against the database on
every request — nothing about who's allowed to do what is ever inferred from the
client or cached from a previous request.

I found and fixed a real bug during integration testing: a piece of authorization
middleware meant to accept 'any project member' was actually implemented so that its
no-argument form always denied access, because checking a role against an empty
allow-list is vacuously false. My 90-test integration suite — which hits real HTTP
endpoints against a real Postgres database, not mocks — caught it before it would have
shipped. That's also roughly the whole philosophy behind the test suite: test the
actual authorization decisions the system makes, not just that data round-trips through
the ORM."

---

## 20. Resume Bullet Explanation

I don't have your actual resume text, so here's how to defend the claims a project like
this typically appears as. Match these to whatever wording you actually used, and be
ready for the follow-up question in parentheses.

- **"Built a full-stack issue-tracking application with React, Node.js, Express, and
  PostgreSQL."** — Be ready to name the actual libraries beyond the headline stack:
  react-router-dom for routing, axios for HTTP, Prisma as the ORM, bcrypt/jsonwebtoken
  for auth, express-validator for input validation. (Follow-up: "walk me through the
  request lifecycle of one endpoint" — use Section 8/Q11.)

- **"Designed a normalized relational database schema with Prisma."** — Be able to name
  all 8 models, explain at least two FK `onDelete` choices and *why* they differ
  (Section 5, `Restrict` vs `SetNull`), and explain one composite index and what query
  pattern it serves. (Follow-up: "why not MongoDB" — Section 15, #1.)

- **"Implemented JWT-based authentication and role-based authorization."** — Be ready to
  explain, unprompted, that authentication and authorization are two separate concerns
  in your implementation (Section 7), and the specific mechanism of project-scoped
  authorization via `ProjectMember`, not just "there's a role field." (Follow-up: "what
  happens if the JWT secret leaks" — Q19.)

- **"Wrote automated tests covering business logic and authorization rules."** — Know
  the real number (90 backend integration tests + 18 frontend tests) and be able to
  describe *what kind* of test they are (Supertest hitting real HTTP endpoints against a
  real disposable database, not mocked). Have one concrete example ready of a test that
  caught a real bug (Section 14, Problem 1 — this is your best story, use it).

- **"Containerized the application with Docker and set up CI/CD with GitHub Actions."**
  — Be able to describe what the CI pipeline actually does step by step (Section 13),
  not just that "there's a CI file." Have the port-conflict story ready (Section 14,
  Problem 5) as a concrete "real DevOps problem I solved," not a hypothetical.

- **"Deployed a production full-stack application."** — Be ready to say exactly what's
  deployed where (Railway for the API + managed Postgres, Vercel for the static
  frontend build) and why that split (Section 2 — independent scaling/deployment of
  frontend vs. backend), and be honest about what a "real" production deployment would
  still need beyond this (Section 16 — no caching layer, no read replicas, in-memory
  rate limiting that wouldn't survive horizontal scaling as-is).

**General interview advice for this project:** the strongest material you have is the
authorization bug you found via your own test suite (Section 14, Problem 1) and the 404
vs. 403 design decision (Problem 2) — both are concrete, specific, and show judgment
rather than just "I followed a tutorial." Lead with those when asked for "a challenging
part of a project you worked on."
