import { Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from './cn';

type Direction = 'up' | 'down' | 'flat';

export type StatProps = {
  label: string;
  value: ReactNode;
  hint?: string;
  trend?: {
    /** e.g. "4% vs last month". */
    value: string;
    direction?: Direction;
    /** Which way is good: up for collections, down for overdue flats. */
    goodDirection?: 'up' | 'down';
  };
  testID?: string;
  className?: string;
};

const TREND: Record<Direction, { word: string; Icon: LucideIcon }> = {
  up: { word: 'Up', Icon: TrendingUp },
  down: { word: 'Down', Icon: TrendingDown },
  flat: { word: 'No change', Icon: Minus },
};

function trendTone(direction: Direction, good: 'up' | 'down'): string {
  if (direction === 'flat') return 'text-muted-foreground';
  return direction === good ? 'text-tone-success-ink' : 'text-tone-danger-ink';
}

/**
 * One number with its label, as a description list. A trend is said in words
 * ("Up 4% vs last month") and drawn with an arrow; its colour says whether
 * that is good, because "up" is good for collections and bad for overdue flats.
 */
export function Stat({ label, value, hint, trend, testID, className }: StatProps) {
  const direction = trend?.direction ?? 'flat';
  const { word, Icon } = TREND[direction];
  return (
    <dl
      data-testid={testID}
      className={cn(
        'flex flex-col gap-1 rounded-card border border-card-border bg-card p-5 text-card-foreground shadow-card',
        className,
      )}
    >
      <dt className="text-overline uppercase text-muted-foreground">{label}</dt>
      <dd className="text-display tabular-nums text-foreground">{value}</dd>
      {trend ? (
        <dd
          className={cn(
            'inline-flex items-center gap-1.5 text-caption font-semibold',
            trendTone(direction, trend.goodDirection ?? 'up'),
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          <span>{`${word} ${trend.value}`}</span>
        </dd>
      ) : null}
      {hint ? <dd className="text-caption text-muted-foreground">{hint}</dd> : null}
    </dl>
  );
}
