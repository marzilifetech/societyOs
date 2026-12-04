'use client';

import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Toaster, toast as sonner, type ToasterProps } from 'sonner';

import { toastDurationMs, type StatusTone, type ToastOptions } from '@marzi/ui-core';

const TONE: Record<StatusTone | 'default', string> = {
  // No tone: the native toast's dark pill, inverted from the page.
  default: 'border-foreground bg-foreground text-background',
  info: 'bg-tone-info text-tone-info-ink border-tone-info-border',
  progress: 'bg-tone-progress text-tone-progress-ink border-tone-progress-border',
  success: 'bg-tone-success text-tone-success-ink border-tone-success-border',
  warning: 'bg-tone-warning text-tone-warning-ink border-tone-warning-border',
  danger: 'bg-tone-danger text-tone-danger-ink border-tone-danger-border',
  neutral: 'bg-tone-neutral text-tone-neutral-ink border-tone-neutral-border',
};

/**
 * Show a toast — success and info feedback after an action. Ask with a
 * ConfirmDialog instead; never put the only copy of important information
 * here. Stays at least 4 s, longer for longer text (ui-core's rule).
 */
export function showToast(options: ToastOptions): void {
  const { action } = options;
  sonner(options.message, {
    duration: toastDurationMs(options),
    className: TONE[options.tone ?? 'default'],
    action: action ? { label: action.label, onClick: () => action.onPress() } : undefined,
  });
}

type ToastApi = { show: (options: ToastOptions) => void };
const API: ToastApi = { show: showToast };

/** `useToast().show({ message })` — the same call as ui-native's. */
export function useToast(): ToastApi {
  return API;
}

/**
 * Hosts toasts. Mount once near the root. Announced politely (sonner's region
 * is `aria-live="polite"`), paused while hovered or focused, and closable with
 * a 48px button — a reader is never raced by a message.
 */
export function ToastHost({
  children,
  position = 'bottom-center',
}: {
  children?: ReactNode;
  position?: ToasterProps['position'];
}) {
  return (
    <>
      {children}
      <Toaster
        position={position}
        closeButton
        visibleToasts={3}
        icons={{ close: <X aria-hidden="true" /> }}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast:
              'flex items-center gap-3 rounded-card border py-3 pl-4 pr-14 text-bodyStrong shadow-card-raised',
            actionButton:
              'min-h-12 shrink-0 rounded-pill px-4 text-label underline underline-offset-4 hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            closeButton:
              'absolute right-1 top-1/2 inline-flex size-12 -translate-y-1/2 items-center justify-center rounded-full hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4',
          },
        }}
      />
    </>
  );
}
