'use client';
import { AlertTriangle } from 'lucide-react';

import { cn } from '@/lib/cn';

interface Props {
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ message, onRetry, className }: Props) {
  return (
    <div
      className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', className)}
    >
      <AlertTriangle className="mb-4 h-10 w-10 text-amber-500" />
      <p className="mb-2 max-w-sm text-base leading-relaxed text-gray-700">
        {message ?? "Something didn't load. Your data is safe — please try again."}
      </p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 rounded-xl bg-primary-500 px-6 py-3 font-medium text-white transition-colors hover:bg-primary-600"
        >
          Try Again
        </button>
      )}
      <p className="mt-4 text-sm text-gray-400">
        If this keeps happening, please contact technical support.
      </p>
    </div>
  );
}
