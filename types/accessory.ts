/** Catalog entry, managed under Settings > Accessory types. Each physical item is an
 * `AccessoryItem` of a type. */
export interface AccessoryType {
  id: number;
  name: string;
  description: string | null;
  /** Retired accessories stay on the assets they're attached to but leave every picker. */
  isActive: boolean;
  sortOrder: number;
  /** Stock at or below this is low; null = no alert. */
  reorderLevel: number | null;
  /** Items that can be attached now (see IN_STOCK_SQL). */
  inStock: number;
  /** Live items attached to live assets. */
  attached: number;
  createdAt: string;
}

export interface AccessoryTypeInput {
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  reorderLevel: number | null;
}

/** One accessory attached to an asset (an `asset_accessories` row plus the catalog name). */
export interface AssetAccessory {
  accessoryId: number;
  name: string;
  isActive: boolean;
  quantity: number;
  notes: string | null;
}

/** What the create/edit form and the detail tab submit: the asset's full accessory list. */
export interface AssetAccessoryInput {
  accessoryId: number;
  quantity: number;
  notes: string | null;
}

/** One item on an asset's Accessories tab, or one the asset's editor can add from stock. */
export interface AttachedAccessory {
  id: string;
  tag: string;
  typeId: number;
  typeName: string;
  /** False once the type is retired: an attached item stays, but no more can be added. */
  typeActive: boolean;
  serialNumber: string | null;
  statusName: string;
  conditionName: string;
  notes: string | null;
}

/** One physical accessory (an `accessories` row, migration 014), managed under /accessories. */
export interface AccessoryItem {
  id: string;
  /** Auto-generated, e.g. ACC-00001. */
  tag: string;
  typeId: number;
  typeName: string;
  serialNumber: string | null;
  statusId: number;
  statusName: string;
  conditionId: number;
  conditionName: string;
  /** Set while attached to an asset. */
  assetId: string | null;
  assetTag: string | null;
  assetName: string | null;
  attachedAt: string | null;
  vendorId: number | null;
  vendorName: string | null;
  invoiceNumber: string | null;
  /** "YYYY-MM-DD" */
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  notes: string | null;
  /** Unattached, in storage, not in bad or worse condition: can be attached now. */
  inStock: boolean;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

/** The fields Receive stock gives every item it creates. */
export interface ReceiveAccessoriesInput {
  typeId: number;
  quantity: number;
  /** One per item, in order; fewer than `quantity` leaves the rest without a serial. */
  serialNumbers: string[];
  conditionId: number;
  vendorId: number | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  notes: string | null;
}

/** What the item's Edit dialog saves. Status is ignored while the item is attached: the asset
 * governs it then. */
export interface AccessoryItemUpdate {
  serialNumber: string | null;
  statusId: number;
  conditionId: number;
  vendorId: number | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  notes: string | null;
}

export interface AccessoryAuditEntry {
  id: number;
  actionType: string;
  fieldName: string | null;
  /** Display values: lookups are resolved to names when written. */
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  assetId: string | null;
  assetTag: string | null;
  performedByName: string;
  performedAt: string;
}

export interface AccessoryFilterOptions {
  types: { id: number; name: string }[];
  statuses: { id: number; name: string }[];
  conditions: { id: number; name: string }[];
  vendors: { id: number; name: string }[];
}

export interface AccessoryAvailabilityCounts {
  all: number;
  inStock: number;
  attached: number;
}

/** One row of an accessory import that passed every check, as previewed before importing. */
export interface AccessoryImportPreviewRow {
  row: number;
  type: string;
  serialNumber: string | null;
  condition: string;
  vendor: string | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
}

/** One item to create from an import row: in storage, unattached. */
export interface ImportedAccessoryInput {
  typeId: number;
  serialNumber: string | null;
  conditionId: number;
  vendorId: number | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyExpiry: string | null;
  notes: string | null;
}
