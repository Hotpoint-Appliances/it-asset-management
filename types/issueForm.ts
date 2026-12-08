export type IssueFormStatus =
  "pending" | "acknowledged" | "disputed" | "voided" | "superseded" | "expired";

export interface IssueFormAccessory {
  name: string;
  quantity: number;
  notes: string | null;
  /** The serials of the items that have one, by tag. Absent on forms frozen before accessories
   * were tracked as items. */
  serialNumbers?: string[];
}

export interface IssueForm {
  id: string;
  formNumber: string;
  assetId: string;
  status: IssueFormStatus;
  issueDate: string;
  equipmentType: string;
  make: string;
  model: string;
  specifications: string;
  serialNumber: string;
  financeAssetNo: string;
  physicalCondition: string;
  conditionComment: string | null;
  accessories: IssueFormAccessory[];
  department: string;
  location: string;
  issuedToName: string;
  issuedToUserId: string | null;
  recipientEmail: string;
  payrollNumber: string;
  approvedByName: string;
  approvedByEmail: string;
  remarks: string | null;
  reissueReason: string | null;
  disclaimer: string[];
  contentHash: string;
  expiresAt: string;
  lastSentAt: string | null;
  emailStatus: "pending" | "sent" | "failed";
  acknowledgedAt: string | null;
  acknowledgedName: string | null;
  userComments: string | null;
  disputedAt: string | null;
  disputeReason: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdBy: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: string;
}

/** A row of the register (/issue-forms). `status` there is the effective one: a pending form past
 * its expiry reads as expired. */
export interface IssueFormListItem extends IssueForm {
  assetName: string;
  /** The asset was deleted; the form is kept as evidence. */
  assetDeleted: boolean;
}

export type IssueFormStatusCounts = Record<IssueFormStatus, number> & {
  /** Pending forms whose email didn't send. */
  emailFailed: number;
};

export interface IssueFormFilterOptions {
  departments: string[];
  locations: string[];
  approvers: { email: string; name: string }[];
  issuers: { id: string; name: string }[];
}

export interface Hod {
  name: string;
  email: string;
  department: string | null;
}

/** What the trigger dialog opens with. */
export interface IssueFormPrefill {
  /** Why a form can't be triggered right now, in words; null when it can. */
  blockedReason: string | null;
  issueDate: string;
  equipmentType: string;
  make: string;
  model: string;
  specifications: string;
  /** Where `specifications` came from, so the dialog can say; null when it starts empty. */
  specificationsSource: "asset" | "form" | "notes" | null;
  serialNumber: string;
  financeAssetNo: string;
  physicalCondition: string;
  accessories: IssueFormAccessory[];
  department: string;
  location: string;
  issuedToName: string;
  recipientEmail: string;
  /** The owner is a system user, so the address comes from their account. */
  recipientEmailLocked: boolean;
  /** An external owner without an email on the asset: this is the address their last form for
   * this asset went to. */
  recipientEmailFromForm: boolean;
  payrollNumber: string;
  /** Where `payrollNumber` came from: the asset's Staff number, or this person's last form. */
  payrollNumberSource: "asset" | "form" | null;
  hods: Hod[];
  /** The list came from the last successful fetch, not the requisitions app just now. */
  hodsStale: boolean;
  defaultHodEmail: string;
  /** This person has already acknowledged a form for this asset. */
  hasPriorAcknowledgement: boolean;
  /** What the asset itself holds ("" when blank), so the dialog can flag a differing value.
   * ownerEmail is "" for a system user, whose address can't differ. */
  assetValues: Record<AssetUpdateField, string>;
}

/** Asset fields a form may replace once signed, when the raiser asks for it. Specifications
 * aren't among them: the asset records those as options, edited on the asset itself. */
export const ASSET_UPDATE_FIELDS = ["staffNumber", "ownerEmail"] as const;
export type AssetUpdateField = (typeof ASSET_UPDATE_FIELDS)[number];

export interface IssueFormInput {
  make: string;
  model: string;
  specifications: string;
  payrollNumber: string;
  approverEmail: string;
  remarks: string | null;
  /** Only used when the owner has no system account. */
  recipientEmail: string | null;
  reissueReason: string | null;
  /** Fields whose differing value should replace the asset's once the form is signed. */
  updateAsset: AssetUpdateField[];
}
