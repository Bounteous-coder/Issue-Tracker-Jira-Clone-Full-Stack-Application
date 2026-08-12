# Database — migrations & seed

This folder owns the Prisma schema, migrations, and demo seed data for the
`db-auth` lane. See `../../API_CONTRACT.md` for the full data model contract.

## Prerequisites

1. A reachable Postgres instance. The repo's `docker-compose.yml` spins one up:
   ```sh
   docker compose up -d postgres
   ```
2. A `backend/.env` file (copy `.env.example` from the repo root) with at least:
   ```
   DATABASE_URL=postgresql://projectflow:projectflow@localhost:5432/projectflow
   JWT_SECRET=change-me-in-production
   JWT_EXPIRES_IN=1d
   ```
3. Dependencies installed:
   ```sh
   cd backend
   npm install
   ```

## Running migrations

From `backend/`:

```sh
npx prisma migrate dev --name init
```

This creates the `prisma/migrations/` history (not currently checked in — no
live database was reachable in the environment this schema was authored in)
and applies it to `DATABASE_URL`. Re-run `npx prisma migrate dev` after any
future schema change to generate a follow-up migration.

To just regenerate the Prisma Client without touching the database:

```sh
npm run prisma:generate
```

To validate the schema compiles without a database connection:

```sh
npx prisma validate
```

## Seeding demo data

```sh
npm run seed
```

`prisma/seed.js` wipes existing rows (in FK-safe order) and inserts:

- 6 users covering all three `Role`s (ADMIN, PROJECT_MANAGER, DEVELOPER).
  All seeded users share the password **`Password123!`** so the demo is easy
  to log into (e.g. `alice@projectflow.dev` / `Password123!`).
- 2 projects ("Project Apollo", "Project Nova") with overlapping
  `ProjectMember` rows so you can exercise per-project roles.
- 9 issues spread across every `IssueStatus` and `IssuePriority` value.
- A handful of `Label`/`IssueLabel` rows per project.
- A few `Comment`s and `Activity` entries so the issue detail/activity feed
  and dashboard aggregates have something to show.

The seed script is idempotent — re-running it clears and reinserts the same
data, so it's safe to use for local development and manual QA.

## Notes for other lanes

- The Prisma Client singleton lives at `backend/src/config/prisma.js` —
  `require('../config/prisma')` (adjust relative path) rather than
  instantiating your own `new PrismaClient()`, to avoid exhausting the
  connection pool.
- Schema field names, relations, and enums are unchanged from the fixed
  contract; only additional `@@index` directives were added to support the
  query patterns implied by `API_CONTRACT.md` (project-scoped issue
  listing/sorting, label lookups, per-user activity/comment queries).
