"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { RoleName } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/session-context";
import { cn } from "@/lib/utils";

/** The dashboard's views. Each is its own route, so a tab loads only its own queries and can be
 * linked to; `roles` mirrors each page's own requireRole, hiding a tab is convenience only. */
const TABS: { label: string; href: string; roles?: RoleName[] }[] = [
  { label: "Assets", href: "/" },
  { label: "Specifications", href: "/dashboard/specifications" },
  { label: "Categories", href: "/dashboard/categories" },
  {
    label: "Issue forms",
    href: "/dashboard/issue-forms",
    roles: ["admin", "asset_manager"],
  },
  {
    label: "Accessories",
    href: "/dashboard/accessories",
    roles: ["admin", "asset_manager"],
  },
];

/** Link tabs under the dashboard header, styled like components/ui/Tabs. Renders nothing when the
 * role can see only one view. Reads the role from
 * the session context, so the loading skeletons can render the real bar and nothing shifts. */
export function DashboardTabs() {
  const pathname = usePathname();
  const roleName = useSession()?.roleName;
  const tabs = TABS.filter(
    (t) => !t.roles || (roleName && t.roles.includes(roleName)),
  );
  if (tabs.length < 2) return null;
  return (
    <nav
      aria-label="Dashboard views"
      className="border-border scroll-area-thin flex gap-1 overflow-x-auto border-b"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "text-muted-foreground flex min-h-11 shrink-0 items-center border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap",
              "hover:text-foreground focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
              active && "border-primary text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
