import type { AssetSort } from "@/lib/assetSort";
import type { SpecFilters } from "@/lib/specifications";
import type { WarrantyState } from "@/lib/warranty";

export type DepreciationMethod = "straight_line";

/** Whether the asset was bought new or refurbished (migration 017); null means not recorded. */
export type AcquisitionType = "new" | "refurbished";

export interface Asset {
  id: string;
  assetTag: string;
  name: string;
  categoryId: number;
  modelNumber: string | null;
  serialNumber: string;
  locationId: number;
  departmentId: number;
  imagePath: string | null;
  assignedUserId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  staffNumber: string | null;
  /** "YYYY-MM-DD" */
  dateAssigned: string | null;
  /** Settings → Specifications option ids (migration 016); each optional. */
  ramOptionId: number | null;
  storageOptionId: number | null;
  processorOptionId: number | null;
  osOptionId: number | null;
  /** "Other details": whatever the four option lists don't cover. */
  specifications: string | null;
  conditionId: number;
  statusId: number;
  acquisitionType: AcquisitionType | null;
  vendorId: number | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  depreciationMethod: DepreciationMethod | null;
  usefulLifeMonths: number | null;
  salvageValue: number | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Asset plus the human-readable names of everything it references — what the detail page and
 * edit form need instead of raw ids. */
export interface AssetWithRelations extends Asset {
  categoryName: string;
  locationName: string;
  departmentName: string;
  conditionName: string;
  statusName: string;
  vendorName: string | null;
  assignedUserName: string | null;
  createdByName: string;
  ramName: string | null;
  storageName: string | null;
  processorName: string | null;
  osName: string | null;
}

/** Slim row shape for the asset list table — avoids shipping every column to the client.
 * Carries locationId/departmentId/assignedUserId/ownerEmail (not just the *Name display
 * columns) so the list row's Transfer dialog (phase-5-asset-lifecycle) can prefill from here
 * without a second fetch, per itam-design-system's "row actions gain Transfer/Dispose". */
export interface AssetListItem {
  id: string;
  assetTag: string;
  name: string;
  serialNumber: string;
  imagePath: string | null;
  categoryName: string;
  statusId: number;
  statusName: string;
  conditionName: string;
  acquisitionType: AcquisitionType | null;
  locationId: number;
  locationName: string;
  departmentId: number;
  departmentName: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
  assignedUserEmail: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  staffNumber: string | null;
  dateAssigned: string | null;
}

export interface AssetInput {
  assetTag: string;
  name: string;
  categoryId: number;
  modelNumber: string | null;
  serialNumber: string;
  locationId: number;
  departmentId: number;
  assignedUserId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  staffNumber: string | null;
  /** "YYYY-MM-DD" */
  dateAssigned: string | null;
  /** Settings → Specifications option ids (migration 016); each optional. */
  ramOptionId: number | null;
  storageOptionId: number | null;
  processorOptionId: number | null;
  osOptionId: number | null;
  /** "Other details": whatever the four option lists don't cover. */
  specifications: string | null;
  conditionId: number;
  statusId: number;
  acquisitionType: AcquisitionType | null;
  vendorId: number | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  depreciationMethod: DepreciationMethod | null;
  usefulLifeMonths: number | null;
  salvageValue: number | null;
  notes: string | null;
}

export interface AcquisitionFilter {
  types: AcquisitionType[];
  notRecorded: boolean;
}

export interface AssetFilters {
  statusIds: number[];
  categoryIds: number[];
  departmentIds: number[];
  locationIds: number[];
  conditionIds: number[];
  /** "new" / "refurbished", plus `notRecorded` for assets with none; omitted means no such filter. */
  acquisition?: AcquisitionFilter;
  /** In warranty / expired / not recorded; empty or omitted means no such filter. */
  warranty?: WarrantyState[];
  /** RAM / storage / processor / OS options (or "Not recorded"); omitted means no such filter. */
  specifications?: SpecFilters;
  search: string | null;
  /** Column sort (lib/assetSort.ts); null/omitted keeps the caller's default order. */
  sort?: AssetSort | null;
  limit: number;
  offset: number;
}
