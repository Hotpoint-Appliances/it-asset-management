import type { IssueFormAccessory } from "@/types/issueForm";

/** A form's accessories as one line: "Charger × 2 (65W; S/N CH-1, CH-2), Mouse × 1", or
 * "None". Serials appear only for items that have one. The PDF passes "x": its font has no
 * multiplication sign. */
export function formatIssueFormAccessories(
  accessories: IssueFormAccessory[],
  times: "×" | "x" = "×",
): string {
  if (accessories.length === 0) return "None";
  return accessories
    .map((a) => {
      const extra = [
        a.notes,
        a.serialNumbers?.length ? `S/N ${a.serialNumbers.join(", ")}` : null,
      ].filter(Boolean);
      const base = `${a.name} ${times} ${a.quantity}`;
      return extra.length ? `${base} (${extra.join("; ")})` : base;
    })
    .join(", ");
}
