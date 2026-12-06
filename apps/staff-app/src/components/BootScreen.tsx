import * as SplashScreen from 'expo-splash-screen';

import { BootScreen as SharedBootScreen } from '@marzi/ui-native';

import appJson from '../../app.json';

/**
 * The native splash colour (also the Android window background), read from
 * app.json so the boot screen cannot drift from it: one value, one place.
 */
const SPLASH_BACKGROUND = appJson.expo.splash.backgroundColor;

function hideNativeSplash() {
  SplashScreen.hideAsync().catch((err: unknown) => {
    // Rejects when the splash is already gone, the usual case for the
    // backstop call in app/_layout.tsx. Nothing to recover.
    if (__DEV__) console.warn('[BootScreen] hideAsync', err);
  });
}

/**
 * What shows between the native splash and the first real screen: the shared
 * BootScreen in the splash colour, so launch is one continuous surface. A
 * spinner appears only if launch is slow, and words if it is very slow, so a
 * stalled launch never looks like a frozen app.
 */
export function BootScreen() {
  return <SharedBootScreen background={SPLASH_BACKGROUND} onShown={hideNativeSplash} />;
}
