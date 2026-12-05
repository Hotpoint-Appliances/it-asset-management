export type DisposalMethod =
  "sold" | "scrapped" | "donated" | "lost" | "stolen" | "other";

export interface AssetDisposal {
  id: number;
  assetId: string;
  disposalDate: string;
  disposalMethod: DisposalMethod;
  disposalValue: number | null;
  approvedBy: string;
  approvedByName: string;
  notes: string | null;
  attachmentPath: string | null;
  createdAt: string;
}

/** What happens to the asset's accessories: back to stock, or disposed of with it (they stay
 * on the asset, status disposed). */
export type DisposalAccessoryChoice = "return" | "dispose";

export interface DisposalInput {
  disposalDate: string;
  disposalMethod: DisposalMethod;
  disposalValue: number | null;
  notes: string | null;
  accessories: DisposalAccessoryChoice;
}
