import {
  BarcodeIcon,
  DesktopIcon,
  DeviceMobileIcon,
  DeviceTabletIcon,
  HardDrivesIcon,
  HeadsetIcon,
  KeyboardIcon,
  LaptopIcon,
  MonitorIcon,
  MouseIcon,
  PrinterIcon,
  WifiHighIcon,
} from "@phosphor-icons/react/ssr";

/** One tile: two staggered rows of six, so the repeat reads as a scatter rather than a grid. */
const TILE_W = 312;
const TILE_H = 104;
const SIZE = 24;
const rows = [
  [
    LaptopIcon,
    PrinterIcon,
    DeviceMobileIcon,
    KeyboardIcon,
    BarcodeIcon,
    MonitorIcon,
  ],
  [
    HardDrivesIcon,
    MouseIcon,
    DesktopIcon,
    WifiHighIcon,
    DeviceTabletIcon,
    HeadsetIcon,
  ],
];
const STEP = TILE_W / rows[0].length;

/** Faint, tiled IT-equipment outlines behind the sign-in intro panel. Drawn in `currentColor`
 * (the foreground at low opacity), so it follows the theme. The parent must be `relative isolate`. */
export function IconPattern() {
  return (
    <svg
      aria-hidden="true"
      className="text-foreground pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-[0.07] dark:opacity-[0.08]"
    >
      <defs>
        <pattern
          id="auth-icon-pattern"
          width={TILE_W}
          height={TILE_H}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-12)"
        >
          {rows.map((icons, r) =>
            icons.map((Icon, i) => (
              <Icon
                key={`${r}-${i}`}
                // The second row shifts half a step; both rows stay inside the tile, which clips.
                x={i * STEP + 2 + (r * STEP) / 2}
                y={r * (TILE_H / 2) + (TILE_H / 2 - SIZE) / 2}
                width={SIZE}
                height={SIZE}
                weight="light"
              />
            )),
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#auth-icon-pattern)" />
    </svg>
  );
}
