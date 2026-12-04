/**
 * @marzi/ui-core — the headless layer.
 *
 * Component behaviour, written once: contracts, state machines, accessibility
 * prop builders, the status→tone map, formatters. No `react-dom`, no
 * `react-native`, no platform import of any kind — which is what makes it
 * unit-testable in plain Node and, critically, safe for admin-web's dependency
 * closure to contain. See docs/guidelines/ARCHITECTURE.md §3.1: a dependency
 * path from admin-web to react-native OOMs the Amplify build container.
 */

export * from './a11y';
export * from './async-state';
export * from './contract';
export * from './date';
export * from './digits';
export * from './feedback';
export * from './format';
export * from './status';
