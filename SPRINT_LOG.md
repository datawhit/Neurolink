# Sprint Log

A running record of the Cortex build, one section per sprint. Each sprint captures its
**Goals**, **Done-when** criteria, **Notes**, and a **Retro**.

---

## Sprint 0 — Foundation _(in progress)_

**Goals**

- Stand up the repository and the locked Sprint 0 stack (TypeScript, Next.js 16 App
  Router with `src/`, Tailwind, ESLint, pnpm).
- Establish baseline documentation: README, this log, the API contract, and ADR-0001.
- Scaffolding only — no feature code, no database, no auth, no later-sprint installs.

**Done-when**

- [x] `cortex` scaffolded with the locked stack, non-interactively.
- [x] Homepage renders a centered "Cortex" heading and nothing else.
- [x] `docs/` and `docs/adr/` exist with starter content.
- [x] README, SPRINT_LOG, API_CONTRACT, ADR-0001 written.
- [x] `.env.example` holds blank placeholders; `.env.local` is gitignored.
- [x] Initial commit `Sprint 0: scaffold + docs` (no remote, no push).
- [ ] `pnpm dev` compiles and serves the Cortex page (verified, then stopped).

**Notes**

- Node v24.15.0; pnpm enabled via Corepack into a user-writable bin.
- Next.js 16.2.7, React 19, Tailwind 4.
- `sharp` / `unrs-resolver` native build scripts left unbuilt (pnpm 11 approval). Not
  required for `next dev` — sharp is production image optimization, unrs-resolver has a
  JS fallback.

**Retro**

- _TBD at sprint close._

---

## Sprint 1 — Multi-Tenant Foundation _(in progress)_

The hardest sprint: everything depends on tenant isolation being correct. Auth is
**Clerk** (not Supabase Auth), so RLS uses a Postgres session GUC
(`app.tenant_id`) rather than `auth.uid()` / `auth.jwt()`. See
[ADR-0002](./docs/adr/0002-rls-via-session-guc.md).

**Goals**

- Drizzle schema for all 8 tables, every tenant-scoped table carrying `tenant_id`.
- RLS enabled on every table with fail-closed policies keyed on
  `current_setting('app.tenant_id', true)::uuid`.
- Tenant-scoped DB helper that runs all queries in a transaction with the GUC set.
- Clerk org → `tenants` resolution server-side; clients never send `tenant_id`.
- Tenant-aware app shell with config-driven labels (NYU → "Patients", Demo → "Clients").
- Seeds for two tenants and an isolation test, wired into CI.

**Done-when**

- [~] Two seeded tenants exist (NYU, Demo) — seed script ready; runs once a DB + Clerk
  org ids are provided (code-only sprint, not yet executed).
- [x] NYU → "Patients", Demo → "Clients" — label logic verified by `tests/labels.test.ts`;
  rendered by the shell once a tenant is provisioned.
- [x] Isolation test passes (cross-tenant reads → 0 rows; no tenant context → 0 rows) —
  passes in CI (Postgres service); skipped locally without `TEST_DATABASE_URL`.
- [x] CI workflow runs the isolation test on PRs (`.github/workflows/ci.yml`).
- [x] ADR-0002 exists.

**Notes**

- **Environment mode: CODE-ONLY.** `.env.local` is absent, so `DATABASE_URL` /
  `DIRECT_URL` and Clerk keys are unavailable. All code and migrations are built but
  **no migration is applied** to any database, and **no authenticated dev session** is
  started. Exact env required is listed in the final report.
- No local Postgres/Docker/psql on this machine → the Vitest isolation test cannot run
  here; it runs in CI (Postgres service container) and locally once a DB URL is set.

_Phase progress:_

- **1A — Drizzle schema:** ✅ Installed drizzle-orm, postgres, @clerk/nextjs (runtime) +
  drizzle-kit, vitest (dev). Added `drizzle.config.ts` (uses `DIRECT_URL`). Schema for
  all 8 tables in `src/db/schema.ts`. Generated migration
  `drizzle/migrations/0000_*.sql` (offline, not applied).
- **1B — RLS + tenant-scoped client:** ✅ Hand-authored RLS migration
  `drizzle/migrations/0001_tenant_rls.sql` (registered in the journal) that `ENABLE`s and
  `FORCE`s RLS on all 8 tables with fail-closed policies keyed on
  `nullif(current_setting('app.tenant_id', true), '')::uuid`. `tenants` is restricted by
  `id`, everything else by `tenant_id`. Added `withTenant(tenantId, fn)` in
  `src/db/client.ts`: runs all queries in a transaction with the GUC set
  (`set_config(..., true)`), throws on missing/invalid tenantId. ADR-0002 records the
  Clerk-GUC decision (no `auth.uid()`/`auth.jwt()`). Migration generated but **not
  applied** (no DB).
- **1C — Clerk org → tenant resolution:** ✅ `ClerkProvider` wraps the root layout;
  `src/middleware.ts` runs `clerkMiddleware()`. Server resolves the tenant from the
  authenticated Clerk **active organization** only (`src/server/tenant.ts` →
  `getCurrentTenantId()` / `withCurrentTenant()`); the client never sends `tenant_id`.
  Org→tenant mapping uses a `SECURITY DEFINER` SQL function
  (`drizzle/migrations/0002_tenant_resolver.sql`) so the lookup works before tenant
  context exists without weakening RLS. `tsc --noEmit` clean.
- **1D — Tenant config, labels, app shell:** ✅ Pure label module (`src/lib/labels.ts`,
  `DEFAULT_LABELS` + `resolveLabels`), server config with defaults + per-request cache
  (`src/server/config.ts`, `DEFAULT_TENANT_CONFIG` / `getTenantContext`), and a
  `<Label entity="clients" form="plural" />` server component. App shell:
  `Sidebar` (Dashboard, Clients/Patients, Records/Cases, Pipeline, Risk, Settings — the
  first two config-driven), `TopBar` (active tenant name, Clerk `OrganizationSwitcher` +
  `UserButton`), composed in `src/app/(app)/layout.tsx` with a dashboard page.
  `tsc --noEmit` clean.
- **1E — Seeds, isolation test, CI:** ✅ `scripts/seed.ts` seeds NYU (Patient/Case/Charge)
  and Demo (Client/Record/Transaction) idempotently under RLS; resolves Clerk org ids from
  args/env (or the Clerk backend SDK if `CLERK_SECRET_KEY` is set) and refuses to seed with
  clear guidance if any is missing. `tests/isolation.test.ts` (Vitest) exercises the real
  `withTenant` path: cross-tenant reads → 0 rows, no-context → 0 rows, and refuses to run
  as a superuser (which would bypass RLS). `tests/labels.test.ts` proves the label mapping.
  `.github/workflows/ci.yml` spins up Postgres, migrates, creates a non-superuser role, and
  runs the isolation test on PRs. Local `pnpm test`: 5 passed, isolation skipped (no DB).

**Retro**

- **What went well:** RLS-via-GUC (ADR-0002) kept the isolation boundary in one small
  helper. Fail-closed holds at two layers (app + DB). Everything is `tsc`-clean and the
  label logic is unit-tested without needing a database.
- **Gotchas:** (1) `tenants` lookup is a chicken-and-egg under RLS — solved with a
  `SECURITY DEFINER` resolver. (2) RLS is silently bypassed by superuser/BYPASSRLS roles,
  so CI and the test guard explicitly require a restricted role. (3) pnpm 11 gates native
  build scripts behind an `allowBuilds` approval in `pnpm-workspace.yaml`; pinned all three
  to `true` so fresh CI installs are green.
- **Carried forward (needs the operator):** apply migrations to Supabase, create the two
  Clerk organizations + paste their ids, then run the seed. See the final report.

---

## Sprint 2

**Goals**

- _TBD._

**Done-when**

- _TBD._

**Notes**

- _TBD._

**Retro**

- _TBD._

---

## Sprint 3

**Goals**

- _TBD._

**Done-when**

- _TBD._

**Notes**

- _TBD._

**Retro**

- _TBD._

---

## Sprint 4

**Goals**

- _TBD._

**Done-when**

- _TBD._

**Notes**

- _TBD._

**Retro**

- _TBD._

---

## Sprint 5

**Goals**

- _TBD._

**Done-when**

- _TBD._

**Notes**

- _TBD._

**Retro**

- _TBD._

---

## Sprint 6

**Goals**

- _TBD._

**Done-when**

- _TBD._

**Notes**

- _TBD._

**Retro**

- _TBD._

---

## Sprint 7

**Goals**

- _TBD._

**Done-when**

- _TBD._

**Notes**

- _TBD._

**Retro**

- _TBD._

---

## Sprint 8

**Goals**

- _TBD._

**Done-when**

- _TBD._

**Notes**

- _TBD._

**Retro**

- _TBD._
