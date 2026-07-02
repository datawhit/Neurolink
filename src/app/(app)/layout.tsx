import { Sidebar } from "@/components/app-shell/Sidebar";
import { TopBar } from "@/components/app-shell/TopBar";
import { labelFor } from "@/lib/labels";
import { getTenantContext } from "@/server/config";

// Depends on the authenticated Clerk session + tenant DB lookup — never static.
export const dynamic = "force-dynamic";

/**
 * Tenant-aware application shell. Resolves the active tenant (name + labels) on the
 * server and frames every /(app) route with the sidebar and top bar.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { tenant, labels } = await getTenantContext();

  return (
    <div className="flex h-screen w-full">
      <Sidebar
        clientsLabel={labelFor(labels, "clients", "plural")}
        recordsLabel={labelFor(labels, "records", "plural")}
      />
      <div className="flex flex-1 flex-col">
        <TopBar tenantName={tenant.name} />
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
