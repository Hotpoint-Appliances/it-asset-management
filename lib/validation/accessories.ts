import { requireString, optionalString, optionalNumber } from "./helpers";
import { MAX_ACCESSORY_QUANTITY } from "@/lib/assetAccessories";
import { todayIso } from "@/lib/format";
import type {
  AccessoryItemUpdate,
  AccessoryTypeInput,
  AssetAccessoryInput,
  ReceiveAccessoriesInput,
} from "@/types/accessory";

export type AccessoryTypeValidationResult =
  | { success: true; data: AccessoryTypeInput }
  | { success: false; error: string };

export function validateAccessoryTypeInput(
  body: unknown,
): AccessoryTypeValidationResult {
  if (typeof body !== "object" || body === null) {
    return { success: false, error: "Invalid request body" };
  }
  const b = body as Record<string, unknown>;

  const name = requireString(b.name, "Name");
  if (!name.ok) return { success: false, error: name.error };
  if (name.value.length > 100) {
    return { success: false, error: "Name must be 100 characters or fewer" };
  }

  const description = optionalString(b.description);
  if (description === undefined) {
    return { success: false, error: "description must be a string or null" };
  }

  if (b.isActive !== undefined && typeof b.isActive !== "boolean") {
    return { success: false, error: "isActive must be a boolean" };
  }

  const sortOrder = optionalNumber(b.sortOrder);
  if (sortOrder === undefined) {
    return { success: false, error: "sortOrder must be a number" };
  }

  const reorderLevel = optionalNumber(b.reorderLevel);
  if (
    reorderLevel === undefined ||
    (reorderLevel !== null &&
      (!Number.isInteger(reorderLevel) || reorderLevel < 0))
  ) {
    return {
      success: false,
      error: "Reorder level must be a whole number, 0 or more",
    };
  }

  return {
    success: true,
    data: {
      name: name.value,
      description,
      isActive: b.isActive ?? true,
      sortOrder: sortOrder ?? 0,
      reorderLevel,
    },
  };
}

export type AssetAccessoriesValidationResult =
  | { success: true; data: AssetAccessoryInput[] }
  | { success: false; error: string };

/** An asset's full accessory list, as submitted by the asset form (inside its multipart body)
 * and the detail page's Accessories tab (JSON). Each accessory may appear once. */
export function validateAssetAccessories(
  value: unknown,
): AssetAccessoriesValidationResult {
  if (!Array.isArray(value)) {
    return { success: false, error: "accessories must be an array" };
  }
  const seen = new Set<number>();
  const data: AssetAccessoryInput[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      return { success: false, error: "Invalid accessory entry" };
    }
    const { accessoryId, quantity, notes } = item as Record<string, unknown>;
    if (!Number.isInteger(accessoryId)) {
      return { success: false, error: "Select an accessory for every row" };
    }
    if (seen.has(accessoryId as number)) {
      return { success: false, error: "Each accessory can only be added once" };
    }
    seen.add(accessoryId as number);
    if (
      !Number.isInteger(quantity) ||
      (quantity as number) < 1 ||
      (quantity as number) > MAX_ACCESSORY_QUANTITY
    ) {
      return {
        success: false,
        error: `Accessory quantity must be a whole number from 1 to ${MAX_ACCESSORY_QUANTITY}`,
      };
    }
    const note = optionalString(notes);
    if (note === undefined) {
      return { success: false, error: "Accessory notes must be a string" };
    }
    data.push({
      accessoryId: accessoryId as number,
      quantity: quantity as number,
      notes: note,
    });
  }
  return { success: true, data };
}

/** The asset form posts its accessory list as a JSON string field of the multipart body. null
 * means the field wasn't sent, which leaves an existing asset's accessories untouched. */
export function assetAccessoriesFromFormData(
  formData: FormData,
): AssetAccessoriesValidationResult | null {
  const raw = formData.get("accessories");
  if (raw === null) return null;
  if (typeof raw !== "string") {
    return { success: false, error: "accessories must be a JSON string" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { success: false, error: "accessories must be valid JSON" };
  }
  return validateAssetAccessories(parsed);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Most items one asset can carry, a sanity bound for the editor's PUT. */
export const MAX_ASSET_ITEMS = 200;

/** A list of item ids: the asset Accessories editor's PUT (every item that should be on the
 * asset), or a lost / stolen report's items still in hand. */
export function validateAssetAccessoryItems(
  value: unknown,
  field = "itemIds",
): { success: true; data: string[] } | { success: false; error: string } {
  if (!Array.isArray(value)) {
    return { success: false, error: `${field} must be an array` };
  }
  if (value.length > MAX_ASSET_ITEMS) {
    return {
      success: false,
      error: `An asset can carry at most ${MAX_ASSET_ITEMS} accessories`,
    };
  }
  const ids = new Set<string>();
  for (const id of value) {
    if (typeof id !== "string" || !UUID.test(id)) {
      return { success: false, error: "Invalid accessory id" };
    }
    ids.add(id.toLowerCase());
  }
  return { success: true, data: [...ids] };
}

/** Most items one Receive stock creates: one delivery, not a migration (that's the import). */
export const MAX_RECEIVE_QUANTITY = 200;

type Fail = { success: false; error: string };

function fail(error: string): Fail {
  return { success: false, error };
}

/** "YYYY-MM-DD" that is a real calendar date. */
function isDateOnly(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** The purchase and vendor fields Receive stock and Edit share. */
function purchaseFields(b: Record<string, unknown>):
  | Fail
  | {
      success: true;
      data: Omit<
        ReceiveAccessoriesInput,
        "typeId" | "quantity" | "serialNumbers"
      >;
    } {
  if (!Number.isInteger(b.conditionId)) return fail("Select a condition");
  if (b.vendorId != null && !Number.isInteger(b.vendorId)) {
    return fail("Select a vendor from the list");
  }
  const strings: Record<string, string | null> = {};
  for (const [key, label, max] of [
    ["invoiceNumber", "Invoice number", 100],
    ["purchaseDate", "Purchase date", 10],
    ["warrantyExpiry", "Warranty expiry", 10],
    ["notes", "Notes", 2000],
  ] as const) {
    const value = optionalString(b[key]);
    if (value === undefined) return fail(`${label} must be text`);
    if (value !== null && value.length > max) {
      return fail(`${label} must be ${max} characters or fewer`);
    }
    strings[key] = value;
  }
  if (strings.purchaseDate !== null) {
    if (!isDateOnly(strings.purchaseDate))
      return fail("Purchase date must be a valid date");
    if (strings.purchaseDate > todayIso())
      return fail("Purchase date can't be in the future");
  }
  if (strings.warrantyExpiry !== null && !isDateOnly(strings.warrantyExpiry)) {
    return fail("Warranty expiry must be a valid date");
  }
  const cost = optionalNumber(b.purchaseCost);
  if (cost === undefined || (cost !== null && (cost < 0 || cost > 1e10))) {
    return fail("Unit cost must be a number, 0 or more");
  }
  return {
    success: true,
    data: {
      conditionId: b.conditionId as number,
      vendorId: (b.vendorId as number | null | undefined) ?? null,
      invoiceNumber: strings.invoiceNumber,
      purchaseDate: strings.purchaseDate,
      purchaseCost: cost === null ? null : Math.round(cost * 100) / 100,
      warrantyExpiry: strings.warrantyExpiry,
      notes: strings.notes,
    },
  };
}

function serial(value: unknown): string | null | undefined {
  const s = optionalString(value);
  if (s === undefined || (s !== null && s.length > 100)) return undefined;
  return s;
}

export function validateReceiveAccessories(
  body: unknown,
): { success: true; data: ReceiveAccessoriesInput } | Fail {
  if (typeof body !== "object" || body === null)
    return fail("Invalid request body");
  const b = body as Record<string, unknown>;
  if (!Number.isInteger(b.typeId)) return fail("Select an accessory type");
  const quantity = b.quantity;
  if (
    !Number.isInteger(quantity) ||
    (quantity as number) < 1 ||
    (quantity as number) > MAX_RECEIVE_QUANTITY
  ) {
    return fail(
      `Quantity must be a whole number from 1 to ${MAX_RECEIVE_QUANTITY}`,
    );
  }
  const raw = b.serialNumbers ?? [];
  if (!Array.isArray(raw)) return fail("Serial numbers must be a list");
  const serialNumbers: string[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    const s = serial(value);
    if (s === undefined)
      return fail("Each serial number must be text of 100 characters or fewer");
    if (s === null) continue;
    if (seen.has(s.toLowerCase()))
      return fail(`Serial number ${s} is listed twice`);
    seen.add(s.toLowerCase());
    serialNumbers.push(s);
  }
  if (serialNumbers.length > (quantity as number)) {
    return fail(
      `${serialNumbers.length} serial numbers for ${quantity} item${quantity === 1 ? "" : "s"}: enter one per item, or raise the quantity`,
    );
  }
  const purchase = purchaseFields(b);
  if (!purchase.success) return purchase;
  return {
    success: true,
    data: {
      typeId: b.typeId as number,
      quantity: quantity as number,
      serialNumbers,
      ...purchase.data,
    },
  };
}

export function validateAccessoryItemUpdate(
  body: unknown,
): { success: true; data: AccessoryItemUpdate } | Fail {
  if (typeof body !== "object" || body === null)
    return fail("Invalid request body");
  const b = body as Record<string, unknown>;
  const serialNumber = serial(b.serialNumber);
  if (serialNumber === undefined) {
    return fail("Serial number must be text of 100 characters or fewer");
  }
  if (!Number.isInteger(b.statusId)) return fail("Select a status");
  const purchase = purchaseFields(b);
  if (!purchase.success) return purchase;
  return {
    success: true,
    data: { serialNumber, statusId: b.statusId as number, ...purchase.data },
  };
}
