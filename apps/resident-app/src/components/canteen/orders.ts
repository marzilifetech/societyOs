import type { StatusTone } from '@marzi/ui-core';

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'READY' | 'COLLECTED' | 'CANCELLED';

/** A line as the server stores it: the dish's name and price at the time of ordering. */
export type OrderItem = {
  dishId?: string;
  name?: string;
  quantity: number;
  unitPrice?: number | string;
};

/** `items` is a JSON column; `totalAmount` a Decimal, so a string. */
export type PreOrder = {
  id: string;
  items: unknown;
  pickupAt: string;
  notes?: string | null;
  status: OrderStatus | string;
  totalAmount?: number | string | null;
  createdAt: string;
};

export const ORDERS_KEY = ['canteen-pre-orders'] as const;

const STATUS: Record<OrderStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Waiting to be confirmed', tone: 'progress' },
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  READY: { label: 'Ready to collect', tone: 'success' },
  COLLECTED: { label: 'Collected', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
};

export const orderStatus = (status: string) =>
  STATUS[status as OrderStatus] ?? { label: status, tone: 'neutral' as StatusTone };

export const orderItems = (items: unknown): OrderItem[] =>
  Array.isArray(items) ? (items as OrderItem[]) : [];

/** "2 × Dal rice, 1 × Poha". */
export const orderSummary = (order: PreOrder) =>
  orderItems(order.items)
    .map((i) => `${i.quantity} × ${i.name ?? 'Dish'}`)
    .join(', ');

export function orderTotal(order: PreOrder): number {
  if (order.totalAmount !== null && order.totalAmount !== undefined) {
    return Number(order.totalAmount);
  }
  return orderItems(order.items).reduce((s, i) => s + Number(i.unitPrice ?? 0) * i.quantity, 0);
}
