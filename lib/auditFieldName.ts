/** Fields whose column name doesn't read well once `_id` and underscores are stripped. */
const FIELD_NAMES: Record<string, string> = {
  ram_option_id: "RAM",
  storage_option_id: "storage",
  processor_option_id: "processor",
  os_option_id: "operating system",
  specifications: "other details",
  acquisition_type: "acquired as",
  full_name: "name",
};

/** How an audit `field_name` reads in the timeline, the audit log page and the exports:
 * "location_id" → "location", "ram_option_id" → "RAM". */
export function auditFieldName(fieldName: string): string {
  return (
    FIELD_NAMES[fieldName] ?? fieldName.replace(/_id$/, "").replace(/_/g, " ")
  );
}
