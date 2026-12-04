'use client';

import * as RadixTabs from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';

import { cn } from './cn';

export type TabItem<T extends string> = {
  value: T;
  label: string;
  content: ReactNode;
};

export type TabsProps<T extends string> = {
  items: TabItem<T>[];
  /** Names the tab list, e.g. the flat or resident the tabs describe. */
  accessibilityLabel: string;
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  testID?: string;
  className?: string;
};

/**
 * Sections of one page. Radix gives the tab pattern: arrow keys move between
 * tabs, the panel is named by its tab. The active tab is bold and underlined
 * in maroon — weight and a bar, not colour alone. For switching a list's
 * filter, use a SegmentedControl.
 */
export function Tabs<T extends string>({
  items,
  accessibilityLabel,
  value,
  defaultValue,
  onChange,
  testID,
  className,
}: TabsProps<T>) {
  return (
    <RadixTabs.Root
      value={value}
      defaultValue={defaultValue ?? items[0]?.value}
      // Radix only reports the values of these tabs.
      onValueChange={(next) => onChange?.(next as T)}
      data-testid={testID}
      className={className}
    >
      <RadixTabs.List
        aria-label={accessibilityLabel}
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {items.map((item) => (
          <RadixTabs.Trigger
            key={item.value}
            value={item.value}
            className={cn(
              '-mb-px min-h-12 shrink-0 border-b-4 border-transparent px-4 text-label text-muted-foreground',
              'transition duration-fast ease-out-marzi hover:text-foreground',
              'data-[state=active]:border-primary data-[state=active]:text-foreground',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            )}
          >
            {item.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {items.map((item) => (
        <RadixTabs.Content
          key={item.value}
          value={item.value}
          className="pt-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {item.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
