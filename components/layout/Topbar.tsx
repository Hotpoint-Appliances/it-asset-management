"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { CaretLeftIcon, ListIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/Button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/Sheet";
import { ThemeToggle } from "./ThemeToggle";
import { SidebarNav } from "./SidebarNav";
import { UserMenu } from "./UserMenu";
import { QuickActions } from "./QuickActions";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useUIStore } from "@/store";
import { cn } from "@/lib/utils";
import { AppLogo } from "@/components/shared/AppLogo";
import {
  SidebarCollapsedIcon,
  SidebarExpandedIcon,
} from "@/components/shared/SidebarIcons";

/** Mirrors `--breakpoint-nav` in globals.css, where the persistent sidebar takes over from the
 * drawer. */
const NAV_BREAKPOINT_QUERY = "(min-width: 75rem)";

export function Topbar({
  className,
  defaultCollapsed = false,
}: {
  className?: string;
  defaultCollapsed?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const mobileNavOpen = useUIStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUIStore((s) => s.setMobileNavOpen);
  const stored = useUIStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useUIStore((s) => s.setSidebarCollapsed);
  const collapsed = stored ?? defaultCollapsed;

  // Widening past the breakpoint hides the hamburger but not an already-open drawer (it's a
  // portal, outside the `nav:hidden` trigger), so close it rather than leave it over the sidebar.
  React.useEffect(() => {
    const mql = window.matchMedia(NAV_BREAKPOINT_QUERY);
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileNavOpen(false);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [setMobileNavOpen]);

  // The drawer stays open while a nav link's navigation is pending and closes once the new page
  // has rendered.
  React.useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname, setMobileNavOpen]);

  return (
    <header
      className={cn(
        "border-border bg-background/95 nav:border-b relative z-40 flex h-16 shrink-0 items-center gap-2 px-4 supports-backdrop-filter:backdrop-blur",
        // Below `nav` (full-bleed shell) the dividing line is a ╭──╮ hanging under the bar: a
        // radius-tall, top-rounded outline whose sides end where the curve turns vertical, so the
        // line bends down at both edges and stops. From `nav` up it's the plain `border-b` divider
        // inside the inset panel.
        "after:border-border nav:after:hidden after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-3.5 after:rounded-t-xl after:border-x after:border-t",
        className,
      )}
    >
      {/* Below `nav`: the area outside that curve, filled like the bar so content scrolling under
          it reads as clipped to the curve (globals.css .corner-mask). The ::after line draws on top. */}
      <span
        aria-hidden
        className="corner-mask corner-mask-tl nav:hidden top-full left-0"
      />
      <span
        aria-hidden
        className="corner-mask corner-mask-tr nav:hidden top-full right-0"
      />
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="nav:hidden"
            aria-label="Open navigation"
          >
            <ListIcon weight="bold" className="h-6 w-6" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left">
          <SheetTitle className="flex items-center gap-2">
            <AppLogo />
            IT Asset Manager
          </SheetTitle>
          <SidebarNav onCurrentPageClick={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>

      <Button
        variant="ghost"
        size="icon"
        // The sidebar resizes instantly, so the button jumps with it; without `transition-none`
        // its hover background would fade in or out at the new spot.
        className="nav:inline-flex hidden transition-none"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        onClick={() => setSidebarCollapsed(!collapsed)}
      >
        {collapsed ? <SidebarCollapsedIcon /> : <SidebarExpandedIcon />}
      </Button>

      <div className="flex flex-1 justify-center">
        <QuickActions />
      </div>

      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Go back"
          onClick={() => router.back()}
        >
          <CaretLeftIcon weight="bold" className="h-5 w-5" />
        </Button>
        <NotificationBell />
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
}
