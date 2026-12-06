import * as SplashScreen from 'expo-splash-screen';
import { Image, Platform, StyleSheet } from 'react-native';

import { BootScreen as SharedBootScreen } from '@marzi/ui-native';

import { SplashMark } from './SplashMark';

export { SPINNER_DELAY_MS, REASSURE_DELAY_MS } from '@marzi/ui-native';

/** Must match `splash.backgroundColor` in app.json. */
export const BOOT_BACKGROUND = '#6E0043';

/**
 * Size Android 12+ draws the launcher icon at on the OS splash. The window
 * background (plugins/withAndroidNoSystemSplash.js) draws it at this size too,
 * so all three launch stages put the same logo in the same place.
 */
export const ANDROID_SPLASH_ICON_DP = 240;

function hideNativeSplash() {
  SplashScreen.hideAsync().catch((err: unknown) => {
    // Rejects when the splash is already gone, which is the usual case for
    // the backstop call in app/_layout.tsx. Nothing to recover.
    if (__DEV__) console.warn('[BootScreen] hideAsync', err);
  });
}

/**
 * The in-app continuation of the native splash, shown while launch work
 * (reading the session, loading fonts, the first redirect) finishes.
 *
 * The timing (logo, then a spinner, then words) is the shared BootScreen's.
 * This app supplies only what is its own: the splash colour and the logo,
 * drawn exactly where each platform's native splash draws it.
 *  - Android: the launcher mark at the OS splash-icon size, centred, drawn
 *    with Views so it is on screen in the very first frame (see SplashMark).
 *    The native splash is not held by JS there, so hiding it is a no-op kept
 *    so the call is never missed.
 *  - iOS: `splash.png` filling the screen with `contain`, exactly as the
 *    native splash draws it. The native splash stays up until this image has
 *    loaded, then hides — so there is never a frame without the logo. The
 *    image is given an explicit size: React Native otherwise applies its
 *    intrinsic 1024×1024 as width/height.
 */
export function BootScreen() {
  const isAndroid = Platform.OS === 'android';
  return (
    <SharedBootScreen
      background={BOOT_BACKGROUND}
      onShown={isAndroid ? hideNativeSplash : undefined}
      logo={
        isAndroid ? (
          <SplashMark size={ANDROID_SPLASH_ICON_DP} testID="boot-logo" />
        ) : (
          <Image
            source={require('../../assets/splash.png')}
            style={styles.iosLogo}
            resizeMode="contain"
            fadeDuration={0}
            onLoadEnd={hideNativeSplash}
            testID="boot-logo"
          />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  iosLogo: {
    width: '100%',
    height: '100%',
  },
});
