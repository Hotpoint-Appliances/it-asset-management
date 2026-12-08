import { requireString, optionalNumber } from "./helpers";
import {
  isSpecKind,
  SPEC_KINDS,
  SPEC_OPTION_NAME_MAX_LENGTH,
} from "@/lib/specifications";
import type { SpecificationOptionInput } from "@/types/specificationOption";

export type SpecificationOptionValidationResult =
  | { success: true; data: SpecificationOptionInput }
  | { success: false; error: string };

export function validateSpecificationOptionInput(
  body: unknown,
): SpecificationOptionValidationResult {
  if (typeof body !== "object" || body === null) {
    return { success: false, error: "Invalid request body" };
  }
  const { kind, name, sortOrder } = body as Record<string, unknown>;

  if (!isSpecKind(kind)) {
    return {
      success: false,
      error: `kind must be one of ${SPEC_KINDS.join(", ")}`,
    };
  }

  const nameResult = requireString(name, "Name");
  if (!nameResult.ok) return { success: false, error: nameResult.error };
  // Collapse inner runs of spaces so "16 GB" and "16  GB" can't both exist.
  const cleanName = nameResult.value.replace(/\s+/g, " ");
  if (cleanName.length > SPEC_OPTION_NAME_MAX_LENGTH) {
    return {
      success: false,
      error: `Name must be at most ${SPEC_OPTION_NAME_MAX_LENGTH} characters`,
    };
  }

  const sortOrderResult = optionalNumber(sortOrder);
  if (
    sortOrderResult === undefined ||
    !Number.isInteger(sortOrderResult ?? 0)
  ) {
    return { success: false, error: "sortOrder must be a whole number" };
  }

  return {
    success: true,
    data: { kind, name: cleanName, sortOrder: sortOrderResult ?? 0 },
  };
}
