import type { ReactNode } from 'react';

import { cn } from './cn';

export interface StatProps {
  label: string;
  value: ReactNode;
  hint?: string;
  trend?: { value: string; direction?: 'up' | 'down' | 'flat' };
  className?: string;
}

export function Stat({ label, value, hint, trend, className }: StatProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-xl border border-gray-200 bg-white px-5 py-4',
        className,
      )}
    >
      <span className="text-[12px] font-medium uppercase tracking-wide text-gray-500">{label}</span>
      <span className="mt-1 text-[28px] font-semibold tabular-nums leading-none tracking-tight text-gray-950">
        {value}
      </span>
      {(hint || trend) && (
        <div className="mt-1 flex items-center gap-2">
          {trend && (
            <span
              className={cn(
                'text-[12px] font-medium',
                trend.direction === 'up' && 'text-emerald-700',
                trend.direction === 'down' && 'text-red-600',
                (!trend.direction || trend.direction === 'flat') && 'text-gray-500',
              )}
            >
              {trend.value}
            </span>
          )}
          {hint && <span className="text-[12px] text-gray-500">{hint}</span>}
        </div>
      )}
    </div>
  );
}
