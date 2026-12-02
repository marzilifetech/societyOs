/**
 * Strangler shim. The implementation moved to @marzi/ui-native, where it is
 * shared with staff-app — the two copies had diverged by 16 lines, all of them
 * comment text and none of them logic.
 *
 * Every existing `import { Tappable } from '../components/ui/Tappable'` keeps
 * working, so the diff is this one file and reverting is a one-line revert.
 * This is the house pattern: src/theme/tokens.ts has been a one-line re-export
 * of @societyos/theme for months.
 */
export { Tappable, type TappableProps } from '@marzi/ui-native';
