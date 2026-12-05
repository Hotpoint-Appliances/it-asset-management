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

