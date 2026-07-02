-- Sprint 1C: resolve a Clerk organization id to a tenant id.
--
-- The tenants table has RLS enabled + FORCED, so a row is visible only when
-- app.tenant_id already equals its id. But when a request arrives we know only the
-- Clerk org id, not the tenant id yet — a chicken-and-egg lookup.
--
-- This SECURITY DEFINER function performs that one narrow lookup, running as its owner
-- so it is not blocked by RLS. It returns ONLY the tenant id for the given org id (which
-- the authenticated caller already implicitly knows), so it leaks nothing cross-tenant.
--
-- NOTE: the function owner must be a role that is not subject to RLS on tenants (a
-- superuser, a BYPASSRLS role, or — on Supabase — the `postgres` role). Apply this
-- migration as such a role.

CREATE OR REPLACE FUNCTION cortex_resolve_tenant_id(p_clerk_org_id text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM tenants WHERE clerk_org_id = p_clerk_org_id;
$$;--> statement-breakpoint

-- Callable by the application role; it cannot enumerate tenants, only map a known org id.
GRANT EXECUTE ON FUNCTION cortex_resolve_tenant_id(text) TO PUBLIC;
