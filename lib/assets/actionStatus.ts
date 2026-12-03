import { statusKey } from "@/lib/badgeVariants";

/** Statuses the Transfer and Change condition dialogs can't set alongside their own change:
 * disposed only comes from the dispose action (it needs a disposal record), and lost/stolen need
 * the note that only Change status asks for. Shared by those dialogs and their API routes. */
const NOT_ALONGSIDE = new Set(["disposed", "lost", "stolen"]);

export function canSetStatusAlongside(name: string): boolean {
  return !NOT_ALONGSIDE.has(statusKey(name));
}

/** Why `name` can't be set from Transfer or Change condition, or null if it can. */
export function statusAlongsideError(name: string): string | null {
  const key = statusKey(name);
  if (key === "disposed") return "Use Dispose to mark an asset as disposed";
  if (NOT_ALONGSIDE.has(key)) {
    return `Use Change status to mark an asset ${name.replace(/_/g, " ")}: it needs a note`;
  }
  return null;
}
