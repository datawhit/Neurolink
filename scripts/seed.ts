/**
 * Seed two tenants: NYU (dental labels) and Demo (generic labels).
 *
 * Run:  pnpm db:seed  [--nyu-org=org_xxx] [--demo-org=org_yyy]
 *
 * Clerk organization ids are resolved in this order:
 *   1. CLI args   --nyu-org / --demo-org
 *   2. Env        NYU_CLERK_ORG_ID / DEMO_CLERK_ORG_ID
 *   3. If CLERK_SECRET_KEY is set, look up existing orgs by name via the Clerk backend SDK
 * If an id still can't be found, the script explains exactly what to create in Clerk and
 * exits without writing partial data.
 *
 * Seeding runs under RLS: for each tenant we set app.tenant_id to the tenant's own id
 * so the INSERT ... WITH CHECK policies pass without needing BYPASSRLS. Idempotent:
 * existing tenants (matched by clerk_org_id via cortex_resolve_tenant_id) are updated.
 *
 * Self-contained (raw SQL via postgres-js) so it runs under plain `node` without bundler
 * path resolution.
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";

interface SeedSpec {
  name: string;
  slug: string;
  argFlag: string;
  orgEnv: string;
  labels: Record<string, { singular: string; plural: string }>;
}

const SEEDS: SeedSpec[] = [
  {
    name: "NYU",
    slug: "nyu",
    argFlag: "--nyu-org",
    orgEnv: "NYU_CLERK_ORG_ID",
    labels: {
      clients: { singular: "Patient", plural: "Patients" },
      records: { singular: "Case", plural: "Cases" },
      transactions: { singular: "Charge", plural: "Charges" },
    },
  },
  {
    name: "Demo",
    slug: "demo",
    argFlag: "--demo-org",
    orgEnv: "DEMO_CLERK_ORG_ID",
    labels: {
      clients: { singular: "Client", plural: "Clients" },
      records: { singular: "Record", plural: "Records" },
      transactions: { singular: "Transaction", plural: "Transactions" },
    },
  },
];

function argValue(flag: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${flag}=`));
  return hit ? hit.slice(flag.length + 1) : undefined;
}

/** Best-effort: find a Clerk org id by name using the backend SDK (only if a key is set). */
async function lookupOrgIdByName(name: string): Promise<string | undefined> {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) return undefined;
  try {
    // Optional dependency: @clerk/backend ships transitively with @clerk/nextjs but is
    // not a direct dependency, so it may not resolve. Import via a variable specifier so
    // this stays a runtime-only, best-effort path (falls back to env/args if unavailable).
    const backendModule = "@clerk/backend";
    const { createClerkClient } = await import(backendModule);
    const clerk = createClerkClient({ secretKey });
    const list = await clerk.organizations.getOrganizationList({ limit: 100 });
    return list.data.find((o: { id: string; name: string }) => o.name === name)?.id;
  } catch (err) {
    console.warn(
      `  ! Clerk lookup for "${name}" failed (${(err as Error).message}); falling back to env/args.`,
    );
    return undefined;
  }
}

async function resolveOrgId(spec: SeedSpec): Promise<string | undefined> {
  return (
    argValue(spec.argFlag) ??
    process.env[spec.orgEnv] ??
    (await lookupOrgIdByName(spec.name))
  );
}

async function main() {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) {
    console.error(
      "✗ Cannot seed: neither DIRECT_URL nor DATABASE_URL is set.\n" +
        "  Add them to .env.local (see .env.example) and run migrations first:\n" +
        "    pnpm db:migrate\n" +
        "    pnpm db:seed",
    );
    process.exit(1);
  }

  // Resolve every org id up front; refuse to seed if any is missing.
  const resolved: { spec: SeedSpec; orgId: string }[] = [];
  const missing: SeedSpec[] = [];
  for (const spec of SEEDS) {
    const orgId = await resolveOrgId(spec);
    if (orgId) resolved.push({ spec, orgId });
    else missing.push(spec);
  }

  if (missing.length > 0) {
    console.error(
      "✗ Missing Clerk organization id(s) for: " +
        missing.map((s) => s.name).join(", ") +
        "\n\n  ACTION REQUIRED — create these organizations in the Clerk dashboard,\n" +
        "  then pass their ids (or set the env vars) and re-run `pnpm db:seed`:\n" +
        missing
          .map(
            (s) => `    • ${s.name}: set ${s.orgEnv}=org_... (or ${s.argFlag}=org_...)`,
          )
          .join("\n"),
    );
    process.exit(1);
  }

  const sql = postgres(url, { max: 1 });
  try {
    for (const { spec, orgId } of resolved) {
      const [{ id: existing }] = await sql<{ id: string | null }[]>`
        select cortex_resolve_tenant_id(${orgId}) as id
      `;
      const id = existing ?? randomUUID();

      await sql.begin(async (tx) => {
        // Set tenant context so RLS WITH CHECK passes for these inserts.
        await tx`select set_config('app.tenant_id', ${id}, true)`;
        if (!existing) {
          await tx`
            insert into tenants (id, clerk_org_id, name, slug)
            values (${id}, ${orgId}, ${spec.name}, ${spec.slug})
          `;
        }
        await tx`
          insert into tenant_config (tenant_id, labels)
          values (${id}, ${sql.json(spec.labels)})
          on conflict (tenant_id)
          do update set labels = excluded.labels, updated_at = now()
        `;
      });

      console.log(
        `  ✓ ${existing ? "updated" : "created"} tenant ${spec.name} (${id}) → org ${orgId}`,
      );
    }
    console.log("Seed complete.");
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
