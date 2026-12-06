'use client';

import { Activity, ChevronRight, Droplet, Gauge, Scale } from 'lucide-react';
import Link from 'next/link';
import type { ComponentType } from 'react';

import { Skeleton, Text, cn } from '@marzi/ui-web';

import { careApi } from '@/lib/care-api';
import type { VitalType } from '@/lib/care-health';
import { uploadViaMedia, type MediaUploadResult } from '@/lib/media-upload';

export interface VitalMeta {
  /** Full name, e.g. "Blood pressure". */
  label: string;
  /** Short tab label, e.g. "BP". */
  short: string;
  unit: string;
  placeholder: string;
  Icon: ComponentType<{ className?: string }>;
  /** A tone surface + ink pair for its icon. */
  tint: string;
}

export const VITAL_META: Record<VitalType, VitalMeta> = {
  bp: {
    label: 'Blood pressure',
    short: 'BP',
    unit: 'mmHg',
    placeholder: '120/80',
    Icon: Activity,
    tint: 'bg-tone-danger text-tone-danger-ink',
  },
  sugar: {
    label: 'Blood sugar',
    short: 'Sugar',
    unit: 'mg/dL',
    placeholder: '95',
    Icon: Droplet,
    tint: 'bg-tone-info text-tone-info-ink',
  },
  weight: {
    label: 'Weight',
    short: 'Weight',
    unit: 'kg',
    placeholder: '70.5',
    Icon: Scale,
    tint: 'bg-tone-success text-tone-success-ink',
  },
  spo2: {
    label: 'Oxygen (SpO2)',
    short: 'SpO2',
    unit: '%',
    placeholder: '98',
    Icon: Gauge,
    tint: 'bg-tone-progress text-tone-progress-ink',
  },
};

/** A native date or time input, drawn like ui-web's TextField. */
export const nativeFieldClass = cn(
  'min-h-12 w-full rounded-control border border-input bg-card px-4 text-body text-foreground',
  'focus:outline-none focus:ring-2 focus:ring-ring',
);

/** An icon on a role colour, the size of a list row's leading glyph. */
export function IconTile({
  icon: Icon,
  tint,
  size = 'md',
}: {
  icon: ComponentType<{ className?: string }>;
  tint: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-control',
        size === 'sm' && 'size-8 [&_svg]:size-4',
        size === 'md' && 'size-12 [&_svg]:size-6',
        size === 'lg' && 'size-14 [&_svg]:size-7',
        tint,
      )}
    >
      <Icon />
    </span>
  );
}

/** A full-width link row: icon, title, a line under it, and a chevron. */
export function RowLink({
  href,
  title,
  subtitle,
  icon,
  tint,
}: {
  href: string;
  title: string;
  subtitle?: string;
  icon?: ComponentType<{ className?: string }>;
  tint?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex min-h-16 items-center gap-3 rounded-card border border-card-border bg-card px-4 py-3 text-card-foreground shadow-card',
        'transition duration-fast ease-out-marzi hover:shadow-card-raised',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
      )}
    >
      {icon && <IconTile icon={icon} tint={tint ?? 'bg-band text-primary-ink'} />}
      <span className="flex min-w-0 flex-1 flex-col">
        <Text as="span" variant="bodyStrong">
          {title}
        </Text>
        {subtitle && (
          <Text as="span" variant="caption" tone="muted">
            {subtitle}
          </Text>
        )}
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}

/**
 * A dependency-free bar chart. `recent` draws the last N bars in maroon and
 * the older ones in cream, to set this week apart inside a month. The figure
 * is named for a screen reader by its lowest and highest values.
 */
export function MiniChart({
  values,
  recent,
  height = 80,
  label,
}: {
  values: number[];
  recent?: number;
  height?: number;
  label: string;
}) {
  if (!values || values.length < 2) {
    return (
      <Text variant="caption" tone="muted" className="py-4 text-center">
        Not enough readings for a trend yet.
      </Text>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const recentFrom = typeof recent === 'number' ? values.length - recent : -1;

  return (
    <div
      role="img"
      aria-label={`${label}: ${values.length} readings, lowest ${min}, highest ${max}`}
      className="flex items-end gap-1"
      style={{ height }}
    >
      {values.map((v, i) => {
        const barH = Math.max(6, ((v - min) / range) * (height - 8));
        const highlighted = typeof recent === 'number' ? i >= recentFrom : true;
        return (
          <div
            // Bars are positions on a time axis: they never reorder.
            // eslint-disable-next-line react/no-array-index-key
            key={i}
            className={cn('flex-1 rounded-t-sm', highlighted ? 'bg-primary' : 'bg-band')}
            style={{ height: `${barH}px` }}
          />
        );
      })}
    </div>
  );
}

export function LoadingRows({ count = 3, height = 80 }: { count?: number; height?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {[0, 1, 2, 3, 4, 5].slice(0, count).map((n) => (
        <Skeleton key={n} height={height} radius={16} />
      ))}
    </div>
  );
}

/** The care portal's uploads, through the shared media uploader. */
export function uploadViaCareMedia(
  file: File,
  visibility: 'public' | 'private' = 'private',
): Promise<MediaUploadResult> {
  return uploadViaMedia(careApi, file, visibility);
}
