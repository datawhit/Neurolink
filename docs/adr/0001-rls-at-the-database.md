# ADR-0001: Enforce tenant isolation with Postgres Row-Level Security

- **Status:** Accepted
- **Date:** 2026-06-07
- **Deciders:** Cortex core team

## Context

Cortex is multi-tenant: a single database holds data for many tenants (e.g. NYU College
of Dentistry as the anchor tenant), and no tenant may ever read or write another
tenant's rows. We must decide where tenant isolation is enforced.

Two broad options:

1. **Application-level filtering** — every query includes `WHERE tenant_id = $current`,
   added by application code or an ORM convention.
2. **Database Row-Level Security (RLS)** — Postgres policies restrict every row access to
   the current tenant, derived from a session variable, regardless of the query.

Application-level filtering puts the security boundary in the hottest, most-edited layer
of the codebase. A single forgotten `WHERE` clause — in a new endpoint, a background
job, an ad-hoc query, or a raw SQL escape hatch — silently leaks data across tenants.
The failure mode is invisible until exploited, and the surface area grows with every
feature.

## Decision

**Tenant isolation is enforced at the database with Postgres Row-Level Security, not by
application-level filtering.**

- Every tenant-scoped table has RLS enabled and `FORCE`d.
- Policies key off a session setting (e.g. `app.current_tenant_id`) established per
  request from the authenticated Clerk session.
- Application and ORM (Drizzle, in a later sprint) issue queries **without** trusting any
  client-supplied tenant id; the database is the enforcement point.
- The connection role used by the app cannot bypass RLS; migrations and admin tasks use a
  separate, explicitly-privileged role.

## Consequences

**Positive**

- Isolation holds even when application code forgets a filter — the default is deny.
- The security boundary lives in one auditable place (the policies), not scattered across
  every query.
- Raw SQL, background jobs, and future services all inherit the same guarantee.

**Negative / costs**

- Every request must set the tenant session variable correctly; getting this wrong (e.g.
  pooled connections leaking state) is now the critical path. Connection handling must set
  and reset the variable per transaction.
- RLS policies add cognitive overhead and must be covered by tests, including negative
  tests proving cross-tenant access is denied.
- Some queries become harder to reason about for performance; policies must be designed
  with indexes on `tenant_id`.

## Alternatives considered

- **Application-level filtering only** — rejected: too easy to bypass by omission, and the
  blast radius of a single mistake is a cross-tenant data leak.
- **Database-per-tenant** — rejected for now: strongest isolation, but operationally heavy
  at our expected tenant count and incompatible with cross-tenant Core tooling. May be
  revisited for tenants with hard data-residency requirements.
- **Schema-per-tenant** — rejected: migration and connection complexity grows with tenant
  count without the airtight guarantee RLS gives within a shared schema.
