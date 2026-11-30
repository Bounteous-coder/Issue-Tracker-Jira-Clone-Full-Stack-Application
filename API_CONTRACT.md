# API Contract — ProjectFlow

This is the shared source of truth for the four parallel work lanes (db-auth, backend,
frontend, tests/CI). Treat it as fixed. If a lane needs a change, update this file first
so other lanes stay in sync.

Canonical data model: `backend/prisma/schema.prisma`.

## Enums

- `Role`: `ADMIN` | `PROJECT_MANAGER` | `DEVELOPER`
- `IssueStatus`: `TODO` | `IN_PROGRESS` | `IN_REVIEW` | `DONE`
- `IssuePriority`: `LOW` | `MEDIUM` | `HIGH` | `CRITICAL`

## Auth

- JWT bearer token in `Authorization: Bearer <token>` header.
- Access token payload: `{ sub: userId, role: Role }`.
- Passwords hashed with bcrypt, never returned in any response.
- Global `Role` on `User` is the platform role; `ProjectMember.role` is per-project and
  governs project-scoped authorization (e.g. only ADMIN/PROJECT_MANAGER can delete a
  project or remove members).

### `POST /api/auth/register`
Body: `{ email, password, name }` → 201 `{ user: {id,email,name,role}, token }`

### `POST /api/auth/login`
Body: `{ email, password }` → 200 `{ user: {id,email,name,role}, token }`

### `POST /api/auth/logout`
Client-side token discard; 200 `{ success: true }` (stateless JWT, no server session).

### `GET /api/auth/me`
Auth required → 200 `{ id, email, name, role }`

### `POST /api/auth/forgot-password`
Body: `{ email }` → 200 `{ message }`. Always the same message whether or not the email
is registered (no account enumeration). If it is, emails a single-use link to
`${FRONTEND_URL}/reset-password?token=<token>`, valid for 1 hour; requesting a new link
invalidates older ones. Rate limited to 5 req/15min per IP (shared with reset-password).

### `POST /api/auth/reset-password`
Body: `{ token, password }` (password min 8 chars) → 200 `{ message }`.
400 `INVALID_RESET_TOKEN` if the token is unknown, already used, or expired.
Tokens are stored as SHA-256 hashes in `PasswordResetToken` (additive table, cascades
on user delete). Already-issued JWTs stay valid until they expire.

## Projects

### `GET /api/projects`
Auth required. Returns projects the user is a member of. Supports `?page&limit`.

### `POST /api/projects`
Body: `{ name, description? }`. Creator becomes ADMIN `ProjectMember`.

### `GET /api/projects/:id`
Must be a project member.

### `PATCH /api/projects/:id`
Body: subset of `{ name, description }`. Requires ADMIN/PROJECT_MANAGER project role.

### `DELETE /api/projects/:id`
Requires ADMIN project role.

### `POST /api/projects/:id/members`
Body: `{ userId, role }`. Requires ADMIN/PROJECT_MANAGER.

### `DELETE /api/projects/:id/members/:userId`
Requires ADMIN/PROJECT_MANAGER.

## Issues

### `GET /api/projects/:projectId/issues`
Query params: `search, status, priority, assigneeId, labelId, sortBy(createdAt|updatedAt), sortDir(asc|desc), page, limit`.

### `POST /api/projects/:projectId/issues`
Body: `{ title, description?, priority?, assigneeId?, dueDate?, labelIds? }`.
`reporterId` = current user. Default `status = TODO`, `priority = MEDIUM`.

### `GET /api/issues/:id`
Includes comments, labels, reporter, assignee.

### `PATCH /api/issues/:id`
Body: subset of `{ title, description, status, priority, assigneeId, dueDate, labelIds }`.
Any field change writes an `Activity` row.

### `DELETE /api/issues/:id`
Requires ADMIN/PROJECT_MANAGER project role, or the reporter.

### `POST /api/issues/:id/comments`
Body: `{ content }`.

### `GET /api/issues/:id/comments`
Paginated.

### `GET /api/issues/:id/activity`
Issue history feed, newest first.

## Labels

### `GET /api/projects/:projectId/labels`
Must be a project member. Returns `{ data: Label[] }`, alphabetical by name.

### `POST /api/projects/:projectId/labels`
Body: `{ name, color? }`. Must be a project member. `color` defaults to `#999999`
if omitted; when provided must be a `#RRGGBB` hex string. 409 on a duplicate
`name` within the project (`@@unique([projectId, name])`).

### `DELETE /api/projects/:projectId/labels/:id`
Requires ADMIN/PROJECT_MANAGER project role (same as project update/delete —
deleting a label is a shared, destructive change since it detaches from every
issue that references it).

## Dashboard

### `GET /api/dashboard`
Auth required. Aggregates across the current user's projects:
`{ totalIssues, openIssues, completedIssues, byPriority: {LOW,MEDIUM,HIGH,CRITICAL}, byStatus: {...}, assignedToMe, recentActivity: Activity[] }`

## Error shape

All errors: `{ error: { message, code?, details? } }` with correct HTTP status
(400 validation, 401 unauthenticated, 403 unauthorized, 404 not found, 409 conflict, 500).

## Folder conventions

Backend (`backend/src/`): `routes/`, `controllers/`, `services/`, `middleware/`,
`config/`, `utils/`. Routes parse/delegate only; controllers orchestrate; services hold
business logic and Prisma calls.

Frontend (`frontend/src/`): `pages/`, `components/`, `hooks/`, `services/` (API client
per resource), `context/` (auth state), `routes/` (protected route wrapper).

## Env vars (see `.env.example`)

`DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`, `FRONTEND_URL`.
Optional, for password reset emails: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`,
`SMTP_PASS`, `MAIL_FROM`. Without `SMTP_HOST`, emails are printed to the backend console.
