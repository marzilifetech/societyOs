/**
 * Strangler shim. The implementation moved to @marzi/ui-native, where it is
 * shared with resident-app — the two copies had diverged by 16 lines, all of
 * them comment text and none of them logic.
 *
 * Every existing `import { Tappable } from '@/src/components/ui/Tappable'` and
 * `from './ui'` keeps working, so the diff is this one file and reverting is a
 * one-line revert. This is the house pattern:
 * apps/resident-app/src/theme/tokens.ts has been a one-line re-export of
 * @societyos/theme for months.
 */
export { Tappable, type TappableProps } from '@marzi/ui-native';
