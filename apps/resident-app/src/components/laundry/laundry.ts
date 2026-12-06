import type { StatusTone } from '@marzi/ui-core';

import { dayLabel, timeLabel } from '../../utils/day-label';

/** A booking as `GET /laundry/bookings/my` gives it: the day and time in India. */
export type LaundryBooking = {
  id: string;
  date: string;
  timeSlot: string;
  type: string;
  status: string;
};

export const LAUNDRY_KEY = ['laundry-bookings'] as const;
export const slotsKey = (date: string) => ['laundry-slots', date] as const;

/** The server's LaundryType values, in words. */
export const SERVICES = [
  { value: 'WASH_AND_FOLD', label: 'Wash and fold' },
  { value: 'WASH_AND_IRON', label: 'Wash and iron' },
  { value: 'IRON_ONLY', label: 'Ironing only' },
  { value: 'DRY_CLEAN', label: 'Dry cleaning' },
];

export const serviceLabel = (type: string) =>
  SERVICES.find((s) => s.value === type)?.label ?? 'Laundry';

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  SCHEDULED: { label: 'Booked', tone: 'info' },
  PICKED_UP: { label: 'Picked up', tone: 'progress' },
  IN_PROGRESS: { label: 'Being washed', tone: 'progress' },
  READY: { label: 'Ready', tone: 'success' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export const laundryStatus = (status: string) =>
  STATUS[status] ?? { label: 'Booked', tone: 'info' as StatusTone };

/** Still with the laundry, or yet to be picked up. */
export const isActive = (b: LaundryBooking) => !['DELIVERED', 'CANCELLED'].includes(b.status);

/** "Tomorrow, 11:00 am". */
export const whenLabel = (b: Pick<LaundryBooking, 'date' | 'timeSlot'>, now = new Date()) =>
  `${dayLabel(b.date, now)}, ${timeLabel(b.timeSlot)}`;
