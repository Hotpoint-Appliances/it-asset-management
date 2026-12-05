import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { Footer } from "./Footer";
import { LogoutOverlay } from "./LogoutOverlay";
import { ShellScrollArea } from "./ShellScrollArea";

/** One mask per panel corner, laid over the panel's 1px border (see `.corner-mask`). */
const PANEL_CORNERS = [
  "corner-mask-tl -top-px -left-px",
  "corner-mask-tr -top-px -right-px",
  "corner-mask-bl -bottom-px -left-px",
  "corner-mask-br -right-px -bottom-px",
];

export function AppShell({
  children,
  sidebarCollapsed,
}: {
  children: ReactNode;
  sidebarCollapsed?: boolean;
}) {
  return (
    <div className="nav:bg-canvas flex h-dvh overflow-hidden print:block print:h-auto print:overflow-visible print:bg-transparent">
      <LogoutOverlay />
      <Sidebar defaultCollapsed={sidebarCollapsed} className="print:hidden" />
      {/* Inset content panel from `nav` up, offset from the canvas on top/right/bottom. Its corners
          are clipped by canvas-coloured masks (globals.css .corner-mask) laid over the corner and
          its border, above the top bar and the scroll area. The panel keeps the same radius so its
          border and shadow follow the curve, but no overflow clip: that would cut the masks off at
          the border's inner edge. Full-bleed below `nav` (drawer mode). */}
      <div className="nav:relative nav:my-2 nav:mr-2 nav:rounded-xl nav:border nav:border-border nav:bg-background nav:shadow-sm flex min-h-0 min-w-0 flex-1 flex-col print:m-0 print:min-h-0 print:rounded-none print:border-0 print:shadow-none">
        {PANEL_CORNERS.map((corner) => (
          <span
            key={corner}
            aria-hidden
            className={`corner-mask ${corner} nav:block z-45 hidden [--corner-fill:var(--canvas)] [--corner-line:var(--border)] print:hidden`}
          />
        ))}
        <Topbar defaultCollapsed={sidebarCollapsed} className="print:hidden" />
        {/* `relative` makes this the containing block for absolute descendants (sr-only spans,
            Select's hidden native <select>). Without it they resolve against the viewport, overflow
            <html>, and Next's scrollIntoView on navigation scrolls <html> itself, pushing the
            Topbar off-screen and leaving a gap at the bottom. */}
        <ShellScrollArea className="scroll-area shell-scroller relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain print:h-auto print:overflow-visible">
          <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 overflow-x-clip p-4 sm:p-6 print:max-w-none print:p-0">
            {children}
          </main>
          <Footer className="print:hidden" />
        </ShellScrollArea>
      </div>
    </div>
  );
}
