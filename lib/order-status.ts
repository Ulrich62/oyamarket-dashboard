import type { OrderStatus, Role } from "@prisma/client";

/**
 * Order status rules shared by server actions (pure, unit-tested).
 *
 * Stock policy (COD): units leave stock when the order is CONFIRMED (or later
 * shipped/delivered) and come back when it leaves those statuses
 * (canceled, failed delivery, back to confirmation). Public orders never block
 * on stock, so a stale stock value cannot lose sales.
 */

export const STOCK_HOLDING_STATUSES: OrderStatus[] = ["CONFIRMED", "SHIPPED", "DELIVERED"];

/** Statuses only an ADMIN may move an order out of (prevents repeated Purchase events). */
export const LOCKED_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELED"];

/** Before confirmation the order lines can still be edited. */
export function isEditableStatus(status: OrderStatus): boolean {
  return status === "NEW" || status === "PENDING_CONFIRMATION" || status === "UNREACHABLE";
}

export function canTransition(from: OrderStatus, to: OrderStatus, role: Role): boolean {
  if (from === to) return true;
  if (LOCKED_STATUSES.includes(from)) return role === "ADMIN";
  return true;
}

/** -1: take units out of stock, +1: put them back, 0: nothing to do. */
export function stockDelta(from: OrderStatus, to: OrderStatus): -1 | 0 | 1 {
  const held = STOCK_HOLDING_STATUSES.includes(from);
  const willHold = STOCK_HOLDING_STATUSES.includes(to);
  if (!held && willHold) return -1;
  if (held && !willHold) return 1;
  return 0;
}
