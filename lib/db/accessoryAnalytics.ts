import { query } from "./query";
import { IN_STOCK_SQL } from "./accessoryTypes";
import type { CountByName } from "@/types/dashboard";

/** Queries behind the Accessories tab of the dashboard (/dashboard/accessories). Staff-only like
 * the Accessories pages, so nothing here is department-scoped. Counts cover live items. */

export interface AccessoryStockSummary {
  inStock: number;
  attached: number;
  /** Sum of unit costs of the items in stock. */
  stockValue: number;
  /** Items in stock with no unit cost, left out of stockValue. */
  stockWithoutCost: number;
}

export async function getAccessoryStockSummary(): Promise<AccessoryStockSummary> {
  const result = await query<{
    in_stock: string;
    attached: string;
    stock_value: string;
    without_cost: string;
  }>(
    `SELECT
       count(*) FILTER (WHERE ${IN_STOCK_SQL}) AS in_stock,
       count(*) FILTER (WHERE i.asset_id IS NOT NULL) AS attached,
       coalesce(sum(i.purchase_cost) FILTER (WHERE ${IN_STOCK_SQL}), 0) AS stock_value,
       count(*) FILTER (WHERE ${IN_STOCK_SQL} AND i.purchase_cost IS NULL) AS without_cost
     FROM accessories i
     WHERE i.deleted_at IS NULL`,
  );
  const r = result.rows[0];
  return {
    inStock: Number(r.in_stock),
    attached: Number(r.attached),
    stockValue: Number(r.stock_value),
    stockWithoutCost: Number(r.without_cost),
  };
}

/** Live items by status and by condition, in the lookups' own order; empty buckets left out. */
export async function countAccessoriesBy(
  lookup: "status" | "condition",
): Promise<CountByName[]> {
  const [table, column] =
    lookup === "status"
      ? ["asset_statuses", "status_id"]
      : ["asset_conditions", "condition_id"];
  const result = await query<{ id: number; name: string; count: string }>(
    `SELECT l.id, l.name, count(i.id) AS count
     FROM ${table} l
     JOIN accessories i ON i.${column} = l.id AND i.deleted_at IS NULL
     GROUP BY l.id, l.name, l.sort_order
     ORDER BY l.sort_order, l.name`,
  );
  return result.rows.map((r) => ({
    id: r.id,
    name: r.name,
    count: Number(r.count),
  }));
}

export interface MonthlyAccessoryMovement {
  month: string;
  /** Items received into stock (by receiving, import or migration). */
  received: number;
  /** Times an item was added to an asset. */
  issued: number;
}

/** Items received and items added to assets per month, oldest first, months with none included. */
export async function listMonthlyAccessoryMovement(
  months = 12,
): Promise<MonthlyAccessoryMovement[]> {
  const result = await query<{
    month: string;
    received: string;
    issued: string;
  }>(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', CURRENT_DATE) - make_interval(months => $1::int - 1),
         date_trunc('month', CURRENT_DATE),
         interval '1 month'
       )::date AS month
     )
     SELECT to_char(m.month, 'YYYY-MM') AS month,
       (SELECT count(*) FROM accessories i
        WHERE i.deleted_at IS NULL AND date_trunc('month', i.created_at)::date = m.month) AS received,
       (SELECT count(*) FROM accessory_audit_log l
        WHERE l.action_type = 'attached'
          AND date_trunc('month', l.performed_at)::date = m.month) AS issued
     FROM months m ORDER BY m.month`,
    [months],
  );
  return result.rows.map((r) => ({
    month: r.month,
    received: Number(r.received),
    issued: Number(r.issued),
  }));
}
