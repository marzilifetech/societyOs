/** The admin Vendors page: categories, order statuses, and the vendor form. */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';
import { webLinkError } from '@/lib/links';

/** VendorCategory: the value sent to the API, the label shown. */
export const VENDOR_CATEGORIES: { value: string; label: string }[] = [
  { value: 'GROCERY', label: 'Grocery' },
  { value: 'PHARMACY', label: 'Pharmacy' },
  { value: 'BAKERY', label: 'Bakery' },
  { value: 'DAIRY', label: 'Dairy' },
  { value: 'VEGETABLES', label: 'Vegetables' },
  { value: 'RESTAURANT', label: 'Restaurant' },
  { value: 'LAUNDRY', label: 'Laundry' },
  { value: 'CLEANING', label: 'Cleaning' },
  { value: 'PLUMBER', label: 'Plumber' },
  { value: 'ELECTRICIAN', label: 'Electrician' },
  { value: 'CARPENTER', label: 'Carpenter' },
  { value: 'SECURITY', label: 'Security' },
  { value: 'OTHER', label: 'Other' },
];

const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  VENDOR_CATEGORIES.map((c) => [c.value, c.label]),
);

export function vendorCategoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? (humanizeEnum(category) || '—');
}

/** VendorOrderStatus. The page offered "IN_TRANSIT", which the API refuses. */
const ORDER_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'New', tone: 'warning' },
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  OUT_FOR_DELIVERY: { label: 'Out for delivery', tone: 'progress' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export function orderStatusView(status: string): { label: string; tone: StatusTone } {
  return ORDER_STATUS[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

const NEXT_STEP: Record<string, { status: string; label: string }> = {
  PENDING: { status: 'CONFIRMED', label: 'Confirm' },
  CONFIRMED: { status: 'OUT_FOR_DELIVERY', label: 'Send for delivery' },
  OUT_FOR_DELIVERY: { status: 'DELIVERED', label: 'Mark delivered' },
};

/** The one step an order takes next, or nothing once it is done. */
export function nextOrderStep(status: string): { status: string; label: string } | null {
  return NEXT_STEP[status] ?? null;
}

export function orderCanBeCancelled(status: string): boolean {
  return status in NEXT_STEP;
}

export const ORDER_FILTERS = ['ALL', ...Object.keys(ORDER_STATUS)] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];

/** The orders endpoint's page size. */
export const ORDERS_PAGE_SIZE = 20;

export function ordersPath(page: number, filter: OrderFilter): string {
  const status = filter === 'ALL' ? '' : `&status=${filter}`;
  return `/vendors/orders?page=${page}&limit=${ORDERS_PAGE_SIZE}${status}`;
}

export type VendorForm = { name: string; category: string; phone: string; logoUrl: string };

export const EMPTY_VENDOR: VendorForm = { name: '', category: 'GROCERY', phone: '', logoUrl: '' };

export function vendorErrors(form: VendorForm): Partial<Record<keyof VendorForm, string>> {
  const digits = form.phone.replace(/\D/g, '');
  const logoUrl = webLinkError(form.logoUrl);
  return {
    ...(form.name.trim() ? {} : { name: 'Give the vendor a name.' }),
    // A landline with its STD code is 10–11 digits, a mobile 10, +91 adds 2.
    ...(digits.length >= 8 && digits.length <= 13
      ? {}
      : { phone: 'Enter a phone number residents can call.' }),
    ...(logoUrl ? { logoUrl } : {}),
  };
}

/** A blank logo is left out of a new vendor, and sent on edit to clear it. */
export function vendorPayload(form: VendorForm, { editing }: { editing: boolean }) {
  const logoUrl = form.logoUrl.trim();
  return {
    name: form.name.trim(),
    category: form.category,
    phone: form.phone.trim(),
    ...(logoUrl || editing ? { logoUrl } : {}),
  };
}

export function vendorFormFrom(v: {
  name: string;
  category: string;
  phone?: string | null;
  logoUrl?: string | null;
}): VendorForm {
  return { name: v.name, category: v.category, phone: v.phone ?? '', logoUrl: v.logoUrl ?? '' };
}
