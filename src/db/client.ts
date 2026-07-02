import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { schema } from "./schema";

/**
 * Tenant-scoped database access.
 *
 * The ONLY supported way to read or write tenant data is `withTenant(tenantId, fn)`.
 * It opens a transaction, sets the `app.tenant_id` session GUC *local to that
 * transaction*, and runs every query inside it. Postgres RLS policies
 * (see drizzle/migrations/0001_tenant_rls.sql) then restrict every row to the active
 * tenant. Because `set_config(..., true)` is transaction-local, nothing leaks across
 * pooled connections.
 *
 * Fail-closed: an absent or malformed tenantId throws *before* any query runs, so we
 * never execute an unscoped query by accident. (RLS itself also fails closed: with no
 * GUC set, the policy predicate is NULL and zero rows are visible.)
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Database = PostgresJsDatabase<typeof schema>;
export type TenantTx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface TenantDb {
  /** Underlying drizzle instance. Do NOT use directly for tenant data — use withTenant. */
  db: Database;
  /** Raw postgres-js client (for migrations / admin tasks / teardown). */
  client: postgres.Sql;
  /** Run `fn` inside a transaction scoped to `tenantId` via the app.tenant_id GUC. */
  withTenant: <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) => Promise<T>;
  /**
   * Map a Clerk organization id to its tenant id, or null if none is provisioned.
   * Uses the SECURITY DEFINER function `cortex_resolve_tenant_id` so it works before any
   * tenant context exists (RLS on `tenants` would otherwise hide the row). This is the
   * one lookup that legitimately runs outside a tenant scope.
   */
  resolveTenantByOrg: (clerkOrgId: string) => Promise<string | null>;
  /** Close the connection pool. */
  close: () => Promise<void>;
}

export function createTenantDb(
  connectionString: string,
  opts: { max?: number } = {},
): TenantDb {
  const client = postgres(connectionString, { max: opts.max ?? 10 });
  const db = drizzle(client, { schema });

  async function withTenant<T>(
    tenantId: string,
    fn: (tx: TenantTx) => Promise<T>,
  ): Promise<T> {
    if (!tenantId || !UUID_RE.test(tenantId)) {
      throw new Error(
        "withTenant: missing or invalid tenantId — refusing to run an unscoped query (fail closed)",
      );
    }
    return db.transaction(async (tx) => {
      // is_local = true → the setting is reset at transaction end, so it cannot leak
      // onto the next request that reuses this pooled connection.
      await tx.execute(
        sql`select set_config('app.tenant_id', ${tenantId}, true)`,
      );
      return fn(tx);
    });
  }

  async function resolveTenantByOrg(clerkOrgId: string): Promise<string | null> {
    const rows = await db.execute<{ id: string | null }>(
      sql`select cortex_resolve_tenant_id(${clerkOrgId}) as id`,
    );
    return rows[0]?.id ?? null;
  }

  return { db, client, withTenant, resolveTenantByOrg, close: () => client.end() };
}

// ── App-wide singleton bound to DATABASE_URL (pooled connection) ──────────────
let appDb: TenantDb | undefined;

function getTenantDb(): TenantDb {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set — add it to .env.local before querying the database.",
    );
  }
  appDb ??= createTenantDb(url);
  return appDb;
}

/**
 * Run `fn` against the database scoped to `tenantId`. This is the entry point
 * server code should use for all tenant data access.
 */
export function withTenant<T>(
  tenantId: string,
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  return getTenantDb().withTenant(tenantId, fn);
}

/** Map a Clerk organization id to its tenant id (or null). See TenantDb.resolveTenantByOrg. */
export function resolveTenantByOrg(clerkOrgId: string): Promise<string | null> {
  return getTenantDb().resolveTenantByOrg(clerkOrgId);
}
