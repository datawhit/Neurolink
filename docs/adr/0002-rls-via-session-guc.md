# ADR-0002: Enforce tenant RLS via a Postgres session GUC (not Supabase Auth JWT)

- **Status:** Accepted
- **Date:** 2026-06-07
- **Supersedes / refines:** [ADR-0001](./0001-rls-at-the-database.md) (which established
  that tenant isolation is enforced at the database with RLS)
- **Deciders:** Cortex core team

## Context

ADR-0001 committed us to enforcing tenant isolation with Postgres Row-Level Security
rather than application-level filtering. That ADR did not pin down *how* the active
tenant is communicated to the database.

The common Supabase pattern keys RLS policies off the authenticated JWT, e.g.
`auth.uid()` or `auth.jwt() ->> 'org_id'`. That pattern assumes **Supabase Auth** issues
the JWT and that PostgREST/Supabase injects it into the database session.

**Cortex uses Clerk for authentication, not Supabase Auth.** There is no Supabase-issued
JWT in the database session, so `auth.uid()` / `auth.jwt()` are unavailable and must not
be used. We need a Clerk-compatible mechanism to carry tenant context into Postgres.

## Decision

**Tenant context is carried by a custom Postgres session GUC, `app.tenant_id`, set per
transaction by trusted server code. RLS policies key off it. We do not use
`auth.uid()` / `auth.jwt()`.**

Concretely:

1. Every tenant-scoped table has `tenant_id uuid NOT NULL`, RLS `ENABLE`d and `FORCE`d.
2. Policies use the predicate:

   ```sql
   tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
   ```

   - The `true` second argument to `current_setting` means "missing_ok": when the GUC is
     unset it returns `NULL` instead of erroring.
   - `nullif(…, '')` guards against an accidental empty string casting to `uuid`.
   - `tenants` is special-cased: a tenant row is visible only where
     `id = current_setting('app.tenant_id')`.
3. The server resolves `tenantId` from the **authenticated Clerk organization** by
   matching `clerk_org_id` to a `tenants` row. The client never sends `tenant_id`.
4. All tenant-scoped queries run inside a transaction. At its start the server runs:

   ```sql
   select set_config('app.tenant_id', <tenantId>, true);
   ```

   `is_local = true` scopes the setting to the transaction, so it is reset on
   commit/rollback and cannot leak across pooled connections.

This logic lives in one place: `withTenant(tenantId, fn)` in
[`src/db/client.ts`](../../src/db/client.ts), which fails closed if `tenantId` is absent
or malformed.

## Fail-closed guarantee

Two independent layers must both be bypassed for a leak to occur:

1. **Application:** `withTenant` throws before running any query if `tenantId` is
   missing/invalid, so we never issue an unscoped query by accident.
2. **Database:** if no GUC is set, `current_setting('app.tenant_id', true)` is `NULL`, the
   policy predicate `col = NULL` evaluates to `NULL` (not `true`), and **zero rows** are
   visible. The default is deny.

## Consequences

**Positive**

- Works with Clerk with no dependency on Supabase Auth or PostgREST.
- Same airtight database-level guarantee as ADR-0001; a forgotten `WHERE` cannot leak data.
- The enforcement mechanism is one small, testable helper plus declarative SQL policies.

**Negative / costs**

- Correctness depends on *every* tenant query going through `withTenant` so the GUC is set.
  Raw connections that skip it simply see zero rows (fail closed), which is the safe
  failure, but is a footgun to debug. This is mitigated by making `withTenant` the only
  exported query path.
- **RLS is bypassed by superuser and `BYPASSRLS` roles.** The application and tests must
  connect as a *non-superuser* role for policies to take effect. Migrations may run as the
  owner (RLS is `FORCE`d so even the owner is constrained for data queries); the runtime
  and the isolation test use a restricted role.
- Connection poolers must not carry session state between requests. `set_config(..., true)`
  (transaction-local) handles this; we must never use the `false` (session-level) form.

## Alternatives considered

- **`auth.uid()` / `auth.jwt()` (Supabase Auth):** rejected — we use Clerk; there is no
  Supabase JWT in the session.
- **Application-level `WHERE tenant_id = $1` only:** rejected in ADR-0001 — too easy to
  bypass by omission.
- **A signed Clerk JWT verified inside Postgres (pgjwt):** rejected for now — adds an
  extension and crypto in the database for no benefit over a server-set GUC, given the
  server is already the trusted boundary that resolves the Clerk org.
