/**
 * Newspaper and milk deliveries: their words, what a resident can do with
 * each, and the body the add form sends (POST /subscriptions, codes as-is).
 */
import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import type { StatusTone } from '@marzi/ui-core';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type SubscriptionType = 'NEWSPAPER' | 'MILK';

export const SUBSCRIPTION_TYPES: { value: SubscriptionType; label: string; icon: IconName }[] = [
  { value: 'NEWSPAPER', label: 'Newspaper', icon: 'newspaper-outline' },
  { value: 'MILK', label: 'Milk', icon: 'cafe-outline' },
];

/** The frequencies the form offers. */
export const SUBSCRIPTION_FREQUENCIES = [
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
] as const;

const FREQUENCY_LABELS: Record<string, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
};

export function subscriptionTypeLabel(type: string): string {
  return SUBSCRIPTION_TYPES.find((t) => t.value === type)?.label ?? type;
}

export function subscriptionIcon(type: string): IconName {
  return SUBSCRIPTION_TYPES.find((t) => t.value === type)?.icon ?? 'cube-outline';
}

/** "Newspaper · Quantity 1 · Daily" */
export function subscriptionLine(sub: {
  type: string;
  quantity: number;
  frequency: string;
}): string {
  return [
    subscriptionTypeLabel(sub.type),
    `Quantity ${sub.quantity}`,
    FREQUENCY_LABELS[sub.frequency] ?? sub.frequency,
  ].join(' · ');
}

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'progress' },
  CANCELLED: { label: 'Stopped', tone: 'neutral' },
};

/** An unknown state shows as it came, never as "Active". */
export function subscriptionStatus(status: string): { label: string; tone: StatusTone } {
  return STATUS[status] ?? { label: String(status ?? ''), tone: 'neutral' };
}

/** What the API accepts in each state: pause an active one, resume a paused one. */
export function subscriptionActions(status: string) {
  return {
    pause: status === 'ACTIVE',
    resume: status === 'PAUSED',
    cancel: status === 'ACTIVE' || status === 'PAUSED',
  };
}

export function splitSubscriptions<T extends { status: string }>(list: T[] | undefined) {
  const all = list ?? [];
  return {
    current: all.filter((s) => s.status !== 'CANCELLED'),
    cancelled: all.filter((s) => s.status === 'CANCELLED'),
  };
}

/** The POST /subscriptions body, as the form always sent it. */
export function subscriptionRequest(form: {
  type: SubscriptionType;
  provider: string;
  quantity: string;
  frequency: string;
}) {
  return {
    type: form.type,
    provider: form.provider.trim(),
    quantity: parseInt(form.quantity, 10) || 1,
    frequency: form.frequency,
  };
}
