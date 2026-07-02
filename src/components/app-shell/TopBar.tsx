"use client";

import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";

/**
 * Top bar: active tenant name (resolved server-side and passed in), plus Clerk's
 * OrganizationSwitcher (switching org switches tenant) and UserButton.
 */
export function TopBar({ tenantName }: { tenantName: string }) {
  return (
    <header className="flex h-14 items-center justify-between border-b border-black/10 px-4 dark:border-white/10">
      <div className="flex items-center gap-2">
        <span className="text-sm text-zinc-500">Tenant</span>
        <span className="text-sm font-semibold">{tenantName}</span>
      </div>
      <div className="flex items-center gap-3">
        <OrganizationSwitcher hidePersonal />
        <UserButton />
      </div>
    </header>
  );
}
