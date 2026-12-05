export type NotificationType =
  | "asset_assigned"
  | "asset_transferred"
  | "asset_unassigned"
  | "asset_updated"
  | "asset_maintenance"
  | "asset_disposed"
  | "asset_deleted"
  | "maintenance_due"
  | "warranty_expiring"
  | "issue_form_acknowledged"
  | "issue_form_disputed"
  | "issue_form_expired"
  | "accessory_low_stock";

export interface Notification {
  id: number;
  type: NotificationType;
  title: string;
  message: string | null;
  relatedAssetId: string | null;
  /** False when the recipient can't open the related asset (a viewer notified about an asset
   * outside their department): the UI then shows the notification without a link, rather than
   * one that leads to a 404. */
  assetViewable: boolean;
  /** Where opening it goes: its own link (e.g. a low-stock alert's list), else the related asset
   * when the recipient can see it, else null (shown without a link). */
  href: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPage {
  items: Notification[];
  total: number;
  unreadCount: number;
}
