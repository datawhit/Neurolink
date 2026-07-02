"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Primary navigation. The Clients/Records labels are tenant-configured and passed in
 * from the server layout (e.g. "Patients"/"Cases" for a dental tenant), so this stays a
 * lightweight client component with no data fetching.
 */
export function Sidebar({
  clientsLabel,
  recordsLabel,
}: {
  clientsLabel: string;
  recordsLabel: string;
}) {
  const pathname = usePathname();

  const links = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/clients", label: clientsLabel },
    { href: "/records", label: recordsLabel },
    { href: "/pipeline", label: "Pipeline" },
    { href: "/risk", label: "Risk" },
    { href: "/settings", label: "Settings" },
  ];

  return (
    <nav className="flex h-full w-56 flex-col gap-1 border-r border-black/10 bg-zinc-50 p-3 dark:border-white/10 dark:bg-zinc-950">
      <div className="px-2 py-3 text-lg font-bold tracking-tight">Cortex</div>
      {links.map((link) => {
        const active =
          pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-black/10 text-black dark:bg-white/15 dark:text-white"
                : "text-zinc-600 hover:bg-black/5 dark:text-zinc-400 dark:hover:bg-white/10"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
