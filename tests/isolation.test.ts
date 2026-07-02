import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTenantDb, type TenantDb } from "@/db/client";
import { clients, tenants } from "@/db/schema";

/**
 * Cross-tenant isolation test for Postgres RLS + the app.tenant_id session GUC.
 *
 * Requires TEST_DATABASE_URL pointing at a migrated database, connecting as a
 * NON-superuser, non-BYPASSRLS role (otherwise RLS is bypassed and the test is
 * meaningless — we assert this in beforeAll). We deliberately use TEST_DATABASE_URL,
 * not DATABASE_URL, so a stray `pnpm test` can never touch a production database.
 *
 * Without TEST_DATABASE_URL the suite is skipped (e.g. local dev with no test DB).
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("tenant isolation (RLS via app.tenant_id)", () => {
  let db: TenantDb;
  const nyuId = randomUUID();
  const demoId = randomUUID();
  const short = (id: string) => id.slice(0, 8);

  beforeAll(async () => {
    db = createTenantDb(url as string, { max: 1 });

    // Guard: RLS is bypassed by superuser / BYPASSRLS roles. Fail loudly rather than
    // report a false pass.
    const guard = await db.db.execute<{ superuser: boolean; bypassrls: boolean }>(sql`
      select
        (current_setting('is_superuser') = 'on') as superuser,
        coalesce((select rolbypassrls from pg_roles where rolname = current_user), false) as bypassrls
    `);
    const { superuser, bypassrls } = guard[0];
    if (superuser || bypassrls) {
      throw new Error(
        "TEST_DATABASE_URL must connect as a NON-superuser, non-BYPASSRLS role for RLS to take effect.",
      );
    }

    // Seed two tenants, each with one client, each inside its own tenant scope.
    await db.withTenant(nyuId, async (tx) => {
      await tx.insert(tenants).values({
        id: nyuId,
        clerkOrgId: `org_test_nyu_${short(nyuId)}`,
        name: "NYU",
        slug: `nyu-${short(nyuId)}`,
      });
      await tx.insert(clients).values({ tenantId: nyuId, name: "NYU Patient A" });
    });

    await db.withTenant(demoId, async (tx) => {
      await tx.insert(tenants).values({
        id: demoId,
        clerkOrgId: `org_test_demo_${short(demoId)}`,
        name: "Demo",
        slug: `demo-${short(demoId)}`,
      });
      await tx.insert(clients).values({ tenantId: demoId, name: "Demo Client A" });
    });
  });

  afterAll(async () => {
    if (!db) return;
    // Best-effort cleanup, each delete scoped to its tenant.
    await db.withTenant(nyuId, async (tx) => {
      await tx.delete(clients);
      await tx.delete(tenants);
    });
    await db.withTenant(demoId, async (tx) => {
      await tx.delete(clients);
      await tx.delete(tenants);
    });
    await db.close();
  });

  it("NYU context sees only NYU rows", async () => {
    const rows = await db.withTenant(nyuId, (tx) => tx.select().from(clients));
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("NYU Patient A");
  });

  it("Demo context sees only Demo rows", async () => {
    const rows = await db.withTenant(demoId, (tx) => tx.select().from(clients));
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Demo Client A");
  });

  it("NYU context returns zero Demo rows", async () => {
    const rows = await db.withTenant(nyuId, (tx) =>
      tx.select().from(clients).where(eq(clients.name, "Demo Client A")),
    );
    expect(rows).toHaveLength(0);
  });

  it("Demo context returns zero NYU rows", async () => {
    const rows = await db.withTenant(demoId, (tx) =>
      tx.select().from(clients).where(eq(clients.name, "NYU Patient A")),
    );
    expect(rows).toHaveLength(0);
  });

  it("no tenant context returns zero rows (fail closed)", async () => {
    // Bypass withTenant entirely: no app.tenant_id is set, so RLS must hide every row.
    const rows = await db.db.execute(sql`select id from clients`);
    expect(rows).toHaveLength(0);
  });

  it("the active tenant only sees its own tenants-table row", async () => {
    const rows = await db.withTenant(nyuId, (tx) => tx.select().from(tenants));
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(nyuId);
  });
});
