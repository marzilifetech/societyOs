import { router, useSegments } from 'expo-router';
import type { ReactNode } from 'react';
import { StatusBar } from 'react-native';

import { ScreenHeader as SharedScreenHeader } from '@marzi/ui-native';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Override default back behaviour (router.back). Pass null to hide the back button entirely. */
  onBack?: (() => void) | null;
  /** Optional trailing element (icon button, badge, etc.) rendered on the right. */
  trailing?: ReactNode;
}

/**
 * The header for the resident screens built on the old kit: ui-native's
 * compact ScreenHeader (Bricolage title, a 48/56dp back button, sizes that
 * grow in senior mode), plus this app's rules for when back is offered.
 */
export function ScreenHeader({ title, subtitle, onBack, trailing }: ScreenHeaderProps) {
  const segments = useSegments();

  // Tab roots must never show a back chevron. canGoBack() is not a usable
  // signal here: switching tabs adds history, so it reports true on a tab root
  // and the chevron would either sit there doing nothing or yank the user out
  // of the tab they just opened. The segment check is the deterministic test.
  //
  // Screens like app/events/index.tsx are rendered BOTH as a tab and as a
  // pushed route from Home, so this has to be decided at runtime rather than
  // hard-coded per screen.
  const isTabRoot = segments[0] === '(tabs)';
  const showBack =
    onBack === null
      ? false
      : typeof onBack === 'function'
        ? true
        : !isTabRoot && router.canGoBack();

  const handleBack = () => {
    if (typeof onBack === 'function') return onBack();
    if (router.canGoBack()) router.back();
  };

  return (
    <>
      {/* Dark icons again after a screen with a dark header set them light. */}
      <StatusBar barStyle="dark-content" />
      <SharedScreenHeader
        title={title}
        subtitle={subtitle}
        onBack={showBack ? handleBack : undefined}
        actions={trailing}
      />
    </>
  );
}
