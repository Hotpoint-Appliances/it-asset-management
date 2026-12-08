import type { SpecKind } from "@/lib/specifications";

export interface SpecificationOption {
  id: number;
  kind: SpecKind;
  name: string;
  sortOrder: number;
  /** Live (not soft-deleted) assets that use it. While above 0 it can't be deleted. */
  assetCount: number;
  createdAt: string;
}

export interface SpecificationOptionInput {
  kind: SpecKind;
  name: string;
  sortOrder: number;
}
