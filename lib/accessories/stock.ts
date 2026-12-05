/** A type is low when it has a reorder level and its stock has fallen to it or below. Shared by
 * Settings → Accessory types, the Accessories dashboard, the accessories register and the
 * low-stock alert, so they all agree. */
export function isLowStock(type: {
  inStock: number;
  reorderLevel: number | null;
}): boolean {
  return type.reorderLevel !== null && type.inStock <= type.reorderLevel;
}
