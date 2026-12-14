import {
  requireString,
  optionalString,
  optionalNumber,
  requireNumber,
} from "./helpers";
import type { AssetInput } from "@/types/asset";
import { isAcquisitionType } from "@/lib/acquisition";
import { SPECIFICATIONS_MAX_LENGTH } from "@/lib/issueForms/rules";
import { todayIso } from "@/lib/format";
import { SPEC_KINDS, type SpecKind } from "@/lib/specifications";

export type AssetValidationResult =
  { success: true; data: AssetInput } | { success: false; error: string };

// Straight line is the only supported method (phase 6 depreciation report); anything else is
// rejected rather than stored, so no row can carry a method the app can't compute.
const DEPRECIATION_METHODS = new Set(["straight_line"]);

/** assets.invoice_number is VARCHAR(100); checked here so an over-long value is a 400, not a 500. */
export const INVOICE_NUMBER_MAX_LENGTH = 100;
/** assets.staff_number is VARCHAR(50), the same as an issue form's payroll number. */
export const STAFF_NUMBER_MAX_LENGTH = 50;
export { SPECIFICATIONS_MAX_LENGTH };

/** Why a date assigned ("YYYY-MM-DD") can't be stored, or null if it can. Shared with the import. */
export function dateAssignedError(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = match && new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  if (
    !match ||
    !date ||
    date.getUTCMonth() !== +match[2] - 1 ||
    date.getUTCDate() !== +match[3]
  ) {
    return "Date assigned must be a valid date";
  }
  if (value > todayIso()) return "Date assigned can't be in the future";
  return null;
}

export function validateAssetInput(body: unknown): AssetValidationResult {
  if (typeof body !== "object" || body === null) {
    return { success: false, error: "Invalid request body" };
  }
  const b = body as Record<string, unknown>;

  const assetTag = requireString(b.assetTag, "Asset tag");
  if (!assetTag.ok) return { success: false, error: assetTag.error };
  const name = requireString(b.name, "Name");
  if (!name.ok) return { success: false, error: name.error };

  const categoryId = requireNumber(b.categoryId);
  if (categoryId === undefined)
    return { success: false, error: "Category is required" };
  const locationId = requireNumber(b.locationId);
  if (locationId === undefined)
    return { success: false, error: "Location is required" };
  const departmentId = requireNumber(b.departmentId);
  if (departmentId === undefined)
    return { success: false, error: "Department is required" };
  const conditionId = requireNumber(b.conditionId);
  if (conditionId === undefined)
    return { success: false, error: "Condition is required" };
  const statusId = requireNumber(b.statusId);
  if (statusId === undefined)
    return { success: false, error: "Status is required" };

  const modelNumber = optionalString(b.modelNumber);
  if (modelNumber === undefined) {
    return { success: false, error: "modelNumber must be a string or null" };
  }
  const serialNumber = requireString(b.serialNumber, "Serial number");
  if (!serialNumber.ok) return { success: false, error: serialNumber.error };

  const assignedUserId = optionalString(b.assignedUserId);
  if (assignedUserId === undefined) {
    return { success: false, error: "assignedUserId must be a string or null" };
  }
  const ownerName = optionalString(b.ownerName);
  if (ownerName === undefined) {
    return { success: false, error: "ownerName must be a string or null" };
  }
  const ownerEmail = optionalString(b.ownerEmail);
  if (ownerEmail === undefined) {
    return { success: false, error: "ownerEmail must be a string or null" };
  }
  const staffNumber = optionalString(b.staffNumber);
  if (staffNumber === undefined) {
    return { success: false, error: "staffNumber must be a string or null" };
  }
  if (staffNumber && staffNumber.length > STAFF_NUMBER_MAX_LENGTH) {
    return {
      success: false,
      error: `Staff number must be at most ${STAFF_NUMBER_MAX_LENGTH} characters`,
    };
  }
  const dateAssigned = optionalString(b.dateAssigned);
  if (dateAssigned === undefined) {
    return { success: false, error: "dateAssigned must be a string or null" };
  }
  if (dateAssigned) {
    const error = dateAssignedError(dateAssigned);
    if (error) return { success: false, error };
  }
  const specifications = optionalString(b.specifications);
  if (specifications === undefined) {
    return { success: false, error: "specifications must be a string or null" };
  }
  if (specifications && specifications.length > SPECIFICATIONS_MAX_LENGTH) {
    return {
      success: false,
      error: `Other details must be at most ${SPECIFICATIONS_MAX_LENGTH} characters`,
    };
  }
  // Settings → Specifications ids; lib/db/assets.ts checks each is an option of its kind.
  const specOptionIds: Record<SpecKind, number | null> = {
    ram: null,
    storage: null,
    processor: null,
    os: null,
  };
  for (const kind of SPEC_KINDS) {
    const key = `${kind}OptionId`;
    const id = optionalNumber(b[key]);
    if (id === undefined || (id !== null && !Number.isInteger(id))) {
      return { success: false, error: `${key} must be a whole number or null` };
    }
    specOptionIds[kind] = id;
  }
  // chk_asset_owner: at least one of assigned_user_id / owner_name must be set, enforced here
  // too so the caller gets a clean 400 instead of a raw DB constraint failure.
  if (!assignedUserId && !ownerName) {
    return {
      success: false,
      error: "Either an assigned user or an owner name is required",
    };
  }

  const vendorId = optionalNumber(b.vendorId);
  if (vendorId === undefined)
    return { success: false, error: "vendorId must be a number or null" };

  const invoiceNumberRaw = optionalString(b.invoiceNumber);
  if (invoiceNumberRaw === undefined) {
    return { success: false, error: "invoiceNumber must be a string or null" };
  }
  // Whitespace-only trims to "", which means none was given.
  const invoiceNumber = invoiceNumberRaw || null;
  if (invoiceNumber && invoiceNumber.length > INVOICE_NUMBER_MAX_LENGTH) {
    return {
      success: false,
      error: `Invoice number must be at most ${INVOICE_NUMBER_MAX_LENGTH} characters`,
    };
  }

  const purchaseDate = optionalString(b.purchaseDate);
  if (purchaseDate === undefined) {
    return { success: false, error: "purchaseDate must be a string or null" };
  }
  const purchaseCost = optionalNumber(b.purchaseCost);
  if (purchaseCost === undefined) {
    return { success: false, error: "purchaseCost must be a number or null" };
  }
  const warrantyExpiry = optionalString(b.warrantyExpiry);
  if (warrantyExpiry === undefined) {
    return { success: false, error: "warrantyExpiry must be a string or null" };
  }

  const acquisitionType = optionalString(b.acquisitionType);
  if (
    acquisitionType === undefined ||
    (acquisitionType !== null && !isAcquisitionType(acquisitionType))
  ) {
    return {
      success: false,
      error: "Acquired as must be new, refurbished or empty",
    };
  }

  const depreciationMethodRaw = optionalString(b.depreciationMethod);
  if (depreciationMethodRaw === undefined) {
    return {
      success: false,
      error: "depreciationMethod must be a string or null",
    };
  }
  if (
    depreciationMethodRaw &&
    !DEPRECIATION_METHODS.has(depreciationMethodRaw)
  ) {
    return {
      success: false,
      error: "depreciationMethod must be straight_line or empty",
    };
  }
  const usefulLifeMonths = optionalNumber(b.usefulLifeMonths);
  if (usefulLifeMonths === undefined) {
    return {
      success: false,
      error: "usefulLifeMonths must be a number or null",
    };
  }
  const salvageValue = optionalNumber(b.salvageValue);
  if (salvageValue === undefined) {
    return { success: false, error: "salvageValue must be a number or null" };
  }

  const notes = optionalString(b.notes);
  if (notes === undefined)
    return { success: false, error: "notes must be a string or null" };

  return {
    success: true,
    data: {
      assetTag: assetTag.value,
      name: name.value,
      categoryId,
      modelNumber,
      serialNumber: serialNumber.value,
      locationId,
      departmentId,
      assignedUserId,
      ownerName,
      ownerEmail,
      staffNumber: staffNumber || null,
      dateAssigned: dateAssigned || null,
      ramOptionId: specOptionIds.ram,
      storageOptionId: specOptionIds.storage,
      processorOptionId: specOptionIds.processor,
      osOptionId: specOptionIds.os,
      specifications: specifications || null,
      conditionId,
      statusId,
      acquisitionType,
      vendorId,
      invoiceNumber,
      purchaseDate,
      purchaseCost,
      warrantyExpiry,
      depreciationMethod: (depreciationMethodRaw ||
        null) as AssetInput["depreciationMethod"],
      usefulLifeMonths,
      salvageValue,
      notes,
    },
  };
}

/** The create/edit form posts multipart/form-data (fields + an optional image file share one
 * request), this normalizes it into the same shape validateAssetInput expects from a JSON
 * body, so there's one validator for both entry points. */
export function assetInputFromFormData(
  formData: FormData,
): Record<string, unknown> {
  const str = (key: string): string | null => {
    const value = formData.get(key);
    return typeof value === "string" && value !== "" ? value : null;
  };
  const num = (key: string): number | null => {
    const value = str(key);
    return value === null ? null : Number(value);
  };
  return {
    assetTag: str("assetTag"),
    name: str("name"),
    categoryId: num("categoryId"),
    modelNumber: str("modelNumber"),
    serialNumber: str("serialNumber"),
    locationId: num("locationId"),
    departmentId: num("departmentId"),
    assignedUserId: str("assignedUserId"),
    ownerName: str("ownerName"),
    ownerEmail: str("ownerEmail"),
    staffNumber: str("staffNumber"),
    dateAssigned: str("dateAssigned"),
    ramOptionId: num("ramOptionId"),
    storageOptionId: num("storageOptionId"),
    processorOptionId: num("processorOptionId"),
    osOptionId: num("osOptionId"),
    specifications: str("specifications"),
    conditionId: num("conditionId"),
    statusId: num("statusId"),
    acquisitionType: str("acquisitionType"),
    vendorId: num("vendorId"),
    invoiceNumber: str("invoiceNumber"),
    purchaseDate: str("purchaseDate"),
    purchaseCost: num("purchaseCost"),
    warrantyExpiry: str("warrantyExpiry"),
    depreciationMethod: str("depreciationMethod"),
    usefulLifeMonths: num("usefulLifeMonths"),
    salvageValue: num("salvageValue"),
    notes: str("notes"),
  };
}
