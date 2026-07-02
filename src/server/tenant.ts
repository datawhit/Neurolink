import { auth } from "@clerk/nextjs/server";
import { resolveTenantByOrg, withTenant, type TenantTx } from "@/db/client";

/**
 * Server-side tenant resolution.
 *
 * The tenant is derived ONLY from the authenticated Clerk session's active
 * organization — never from anything the client sends. A request cannot choose or
 * spoof its tenant: it is a function of who is signed in and which org is active.
 *
 * This module must only be imported from server components, route handlers, or server
 * actions (it calls Clerk's server `auth()` and the database).
 */

export class TenantResolutionError extends Error {
  constructor(
    message: string,
    readonly code:
      | "UNAUTHENTICATED"
      | "NO_ACTIVE_ORG"
      | "NO_TENANT_FOR_ORG",
  ) {
    super(message);
    this.name = "TenantResolutionError";
  }
}

/**
 * Resolve the active tenant id for the current request.
 * @throws TenantResolutionError if unauthenticated, no active org, or the org has no tenant.
 */
export async function getCurrentTenantId(): Promise<string> {
  const { userId, orgId } = await auth();

  if (!userId) {
    throw new TenantResolutionError(
      "No authenticated user.",
      "UNAUTHENTICATED",
    );
  }
  if (!orgId) {
    throw new TenantResolutionError(
      "No active Clerk organization. Select an organization to choose a tenant.",
      "NO_ACTIVE_ORG",
    );
  }

  const tenantId = await resolveTenantByOrg(orgId);
  if (!tenantId) {
    throw new TenantResolutionError(
      `No tenant is provisioned for Clerk organization "${orgId}".`,
      "NO_TENANT_FOR_ORG",
    );
  }
  return tenantId;
}

/**
 * Resolve the current tenant from Clerk and run `fn` scoped to it (transaction + RLS GUC).
 * This is the primary entry point for server code that touches tenant data.
 */
export async function withCurrentTenant<T>(
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  const tenantId = await getCurrentTenantId();
  return withTenant(tenantId, fn);
}
