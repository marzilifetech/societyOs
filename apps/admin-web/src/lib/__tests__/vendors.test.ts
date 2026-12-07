/**
 * src/lib/vendors.ts — the admin Vendors page.
 *
 * What would make these fail: "In Transit" offered as an order status — the
 * API's VendorOrderStatus calls it OUT_FOR_DELIVERY, so choosing it came back
 * 400 and an order out for delivery showed its raw code; a cancel offered on
 * an order already delivered; a vendor's logo impossible to clear on edit
 * (the blank field was dropped instead of sent); a phone number nobody can
 * call saved for residents.
 */
import { describe, expect, it } from 'vitest';

import {
  EMPTY_VENDOR,
  ORDER_FILTERS,
  nextOrderStep,
  orderCanBeCancelled,
  orderStatusView,
  ordersPath,
  vendorCategoryLabel,
  vendorErrors,
  vendorFormFrom,
  vendorPayload,
} from '@/lib/vendors';

describe('orderStatusView', () => {
  it('names every VendorOrderStatus in words, with a tone', () => {
    expect(orderStatusView('PENDING')).toEqual({ label: 'New', tone: 'warning' });
    expect(orderStatusView('CONFIRMED')).toEqual({ label: 'Confirmed', tone: 'info' });
    expect(orderStatusView('OUT_FOR_DELIVERY')).toEqual({
      label: 'Out for delivery',
      tone: 'progress',
    });
    expect(orderStatusView('DELIVERED')).toEqual({ label: 'Delivered', tone: 'success' });
    expect(orderStatusView('CANCELLED')).toEqual({ label: 'Cancelled', tone: 'neutral' });
  });
});

describe('nextOrderStep', () => {
  it('moves an order one step on, and only through statuses the API has', () => {
    expect(nextOrderStep('PENDING')).toEqual({ status: 'CONFIRMED', label: 'Confirm' });
    expect(nextOrderStep('CONFIRMED')).toEqual({
      status: 'OUT_FOR_DELIVERY',
      label: 'Send for delivery',
    });
    expect(nextOrderStep('OUT_FOR_DELIVERY')).toEqual({
      status: 'DELIVERED',
      label: 'Mark delivered',
    });
    expect(nextOrderStep('DELIVERED')).toBeNull();
    expect(nextOrderStep('CANCELLED')).toBeNull();
    expect(nextOrderStep('IN_TRANSIT')).toBeNull();
  });
});

describe('orderCanBeCancelled', () => {
  it('is an order not yet delivered or cancelled', () => {
    for (const s of ['PENDING', 'CONFIRMED', 'OUT_FOR_DELIVERY']) {
      expect(orderCanBeCancelled(s)).toBe(true);
    }
    expect(orderCanBeCancelled('DELIVERED')).toBe(false);
    expect(orderCanBeCancelled('CANCELLED')).toBe(false);
  });
});

describe('ordersPath', () => {
  it('asks for one page, filtered only by a status the API has', () => {
    expect(ORDER_FILTERS).not.toContain('IN_TRANSIT');
    expect(ordersPath(1, 'ALL')).toBe('/vendors/orders?page=1&limit=20');
    expect(ordersPath(3, 'OUT_FOR_DELIVERY')).toBe(
      '/vendors/orders?page=3&limit=20&status=OUT_FOR_DELIVERY',
    );
  });
});

describe('vendorCategoryLabel', () => {
  it('names a category in words, and one it does not know', () => {
    expect(vendorCategoryLabel('GROCERY')).toBe('Grocery');
    expect(vendorCategoryLabel('DRY_CLEANING')).toBe('Dry cleaning');
  });
});

describe('vendorErrors', () => {
  const ok = { ...EMPTY_VENDOR, name: 'Fresh Mart', phone: '080 2345 6789' };

  it('accepts a vendor with a name and a number residents can call', () => {
    expect(vendorErrors(ok)).toEqual({});
  });

  it('asks for a name, a phone number and a real web link', () => {
    expect(vendorErrors({ ...ok, name: ' ', phone: '12345', logoUrl: 'logo.png' })).toEqual({
      name: 'Give the vendor a name.',
      phone: 'Enter a phone number residents can call.',
      logoUrl: 'Paste a web link starting with https://, or leave it blank.',
    });
  });
});

describe('vendorPayload', () => {
  const form = {
    name: '  Fresh Mart ',
    category: 'GROCERY',
    phone: ' 98765 43210 ',
    logoUrl: '',
  };

  it('leaves a blank logo out of a new vendor', () => {
    expect(vendorPayload(form, { editing: false })).toEqual({
      name: 'Fresh Mart',
      category: 'GROCERY',
      phone: '98765 43210',
    });
  });

  it('sends a blank logo on edit, so it can be cleared', () => {
    expect(vendorPayload(form, { editing: true })).toEqual({
      name: 'Fresh Mart',
      category: 'GROCERY',
      phone: '98765 43210',
      logoUrl: '',
    });
  });
});

describe('vendorFormFrom', () => {
  it('fills the form from a vendor, blanks for what it lacks', () => {
    expect(
      vendorFormFrom({ name: 'Fresh Mart', category: 'DAIRY', phone: null, logoUrl: null }),
    ).toEqual({ name: 'Fresh Mart', category: 'DAIRY', phone: '', logoUrl: '' });
  });
});
