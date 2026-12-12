import type { SpecKind } from "@/lib/specifications";

export interface CountByName {
  id: number;
  name: string;
  count: number;
}

export interface FleetOverview {
  /** Every non-deleted asset, disposed included. */
  total: number;
  /** Disposed assets, shown apart from the rest of the fleet. */
  disposed: number;
  byStatus: CountByName[];
  /** Disposed assets are excluded from the breakdowns below. */
  byCategory: CountByName[];
  byDepartment: CountByName[];
  byLocation: CountByName[];
}

export interface WarrantyExpiringItem {
  id: string;
  assetTag: string;
  name: string;
  departmentName: string;
  warrantyExpiry: string;
  daysRemaining: number;
}

export interface RecentActivityItem {
  id: number;
  assetId: string;
  assetTag: string;
  assetName: string;
  actionType: string;
  fieldName: string | null;
  note: string | null;
  performedByName: string;
  performedAt: string;
}

/** An asset whose status is in_repair, with its open maintenance record if there is one. */
export interface AssetInRepairItem {
  assetId: string;
  assetTag: string;
  assetName: string;
  /** Null when no maintenance record is in progress. */
  maintenanceType: string | null;
  vendorName: string | null;
  /** When the asset last moved into in_repair. */
  since: string;
}

/** Non-disposed assets bucketed by age since purchase, plus the refresh outlook from each
 * asset's useful life. Assets without a purchase date land in `unknownAge`; ones without a
 * useful life can't be judged and are left out of the refresh counts. */
export interface LifecycleOverview {
  ageBands: { label: string; count: number }[];
  unknownAge: number;
  pastUsefulLife: number;
  /** Reaching the end of their useful life within the next `dueWithinMonths` months. */
  dueSoon: number;
  dueWithinMonths: number;
  /** Past or nearing end of life, oldest end-of-life first (capped). */
  refreshDue: RefreshDueItem[];
}

export interface RefreshDueItem {
  id: string;
  assetTag: string;
  name: string;
  endOfLife: string;
  /** Negative once past end of life. */
  daysRemaining: number;
}

/** One calendar month of fleet movement: assets added to the register and assets disposed. */
export interface MonthlyMovement {
  /** "YYYY-MM". */
  month: string;
  added: number;
  disposed: number;
}

/** Issue forms raised and signed in one calendar month ("YYYY-MM"). */
export interface MonthlyIssueForms {
  month: string;
  issued: number;
  signed: number;
}

/** How quickly recipients sign, over forms signed in the last 12 months. */
export interface TimeToSign {
  signedCount: number;
  /** Days from the form being raised to it being signed; null when nothing was signed. */
  medianDays: number | null;
  averageDays: number | null;
  /** Signed before the first reminder went out. */
  beforeReminderCount: number;
  firstReminderDays: number;
}

/** A pending form, oldest first: the ones most worth chasing. */
export interface PendingIssueFormItem {
  id: string;
  assetId: string;
  formNumber: string;
  assetTag: string;
  issuedToName: string;
  createdAt: string;
  expiresAt: string;
  reminderCount: number;
  emailFailed: boolean;
}

/** A form the recipient disputed that hasn't been replaced yet. */
export interface DisputedIssueFormItem {
  id: string;
  assetId: string;
  formNumber: string;
  assetTag: string;
  issuedToName: string;
  disputeReason: string | null;
  disputedAt: string;
}

/** The Specifications dashboard tab: live (not disposed) assets in scope, by option per kind. */
export interface SpecificationBreakdown {
  /** Assets counted (after the category filter). */
  total: number;
  /** Assets with at least one of the four recorded. */
  anyRecorded: number;
  /** Options in use, in each list's sort order, plus how many assets have none for the kind. */
  kinds: Record<SpecKind, { options: CountByName[]; notRecorded: number }>;
}

/** What the Categories tab cross-tabulates against each category. */
export type CategoryDimension =
  "status" | "condition" | "acquisition" | "warranty";

export interface CategoryCount {
  categoryId: number;
  /** A status or condition id, an acquisition type or warranty state, as text. */
  key: string;
  count: number;
}

export interface CategoryBreakdown {
  /** Categories with at least one asset in scope, labelled "Parent › Child", by name. */
  categories: { id: number; name: string }[];
  /** Only non-zero counts; every dimension but `status` leaves disposed assets out. */
  counts: Record<CategoryDimension, CategoryCount[]>;
}
