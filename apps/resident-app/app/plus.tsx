import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';

import { Button, ErrorState, useDesignSystem } from '@marzi/ui-native';

import { isCareCloseMessage } from '@/lib/care-portal';
import { CARE_PORTAL_ENABLED } from '@/lib/features';

/**
 * Full-screen in-app WebView host for the "PLUS" / Care portal. Chosen over an
 * external browser tab so the experience is chrome-less AND camera-based record
 * uploads work reliably (a Custom Tab gets destroyed when the camera app comes
 * to the foreground; a hosted WebView survives it). The URL (already carrying a
 * one-time handoff token for seamless sign-in) is passed via the `url` param by
 * openCarePortal().
 */
export default function PlusScreen() {
  // Gated off on iOS (App Review) — any deep link lands on Home. See src/lib/features.ts.
  if (!CARE_PORTAL_ENABLED) return <Redirect href="/(tabs)" />;
  return <PlusWebView />;
}

function PlusWebView() {
  const { url } = useLocalSearchParams<{ url?: string }>();
  const insets = useSafeAreaInsets();
  const ds = useDesignSystem();
  const webRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  // A page that would not load is said in the app's words, with a way out:
  // the WebView's own error page has none, and iOS has no back button.
  const [failed, setFailed] = useState(false);
  // Bumped by "Try again" so the WebView mounts afresh and loads the page again.
  const [attempt, setAttempt] = useState(0);
  const canGoBack = useRef(false);

  const target =
    typeof url === 'string' && url ? url : 'https://society-admin-dev.marzitech.in/care';

  // Failsafe: the portal is an SPA that client-redirects (/care/enter -> /care),
  // so onLoadEnd doesn't always fire. Never let the loading overlay stick — hide
  // it after a few seconds regardless; the web app shows its own loading UI.
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 3500);
    return () => clearTimeout(t);
  }, [attempt]);

  // Android hardware back: navigate within the WebView first, else leave.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack.current) {
        webRef.current?.goBack();
        return true;
      }
      return false; // let the router pop the screen
    });
    return () => sub.remove();
  }, []);

  const onNav = useCallback((navState: WebViewNavigation) => {
    canGoBack.current = navState.canGoBack;
  }, []);

  // The portal is only opened from the Home tab, so popping this screen lands
  // there; replace covers a cold deep link.
  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, []);

  // The portal's "Home" button (and "Back to the app" on its sign-in screens)
  // posts a close message.
  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const { data, url: fromUrl } = event.nativeEvent;
      if (isCareCloseMessage(data, fromUrl)) leave();
    },
    [leave],
  );

  const retry = () => {
    setFailed(false);
    setLoading(true);
    canGoBack.current = false;
    setAttempt((n) => n + 1);
  };

  return (
    // Pad by the safe-area insets so the WebView's own sticky header sits BELOW
    // the status bar (the app is edge-to-edge, so without this the web header
    // renders under the clock/battery and is unreadable). The canvas-coloured
    // padding strips merge with the portal's own header + bottom nav, so it
    // reads as one continuous app surface — matching the native screens.
    <View
      style={[
        styles.container,
        {
          backgroundColor: ds.colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <Stack.Screen options={{ headerShown: false, animation: 'slide_from_right' }} />
      {/* Dark icons on the white strip, exactly like the app's other screens. */}
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
      {failed ? (
        <View style={[styles.failed, { padding: ds.sizes.screenPadding }]}>
          <ErrorState
            title="Marzi Care did not open"
            body="Check your internet connection, then try again."
            onRetry={retry}
          />
          <Button tone="outline" icon="home-outline" onPress={leave}>
            Back to Home
          </Button>
        </View>
      ) : (
        <WebView
          key={attempt}
          ref={webRef}
          source={{ uri: target }}
          originWhitelist={['*']}
          // Session lives in localStorage (care-auth) — must persist.
          domStorageEnabled
          javaScriptEnabled
          // Camera + gallery for records upload. CAMERA permission is declared in
          // app config; react-native-webview wires the Android file chooser +
          // camera intent so <input type="file"> can capture a photo in-place.
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowFileAccess
          allowsFullscreenVideo
          setSupportMultipleWindows={false}
          onNavigationStateChange={onNav}
          // Also what injects window.ReactNativeWebView, which the portal checks
          // before it offers a way back to the app.
          onMessage={onMessage}
          onLoadEnd={() => setLoading(false)}
          onLoadProgress={({ nativeEvent }) => {
            if (nativeEvent.progress >= 0.7) setLoading(false);
          }}
          // If the WebView content process dies (memory), reload rather than blank.
          onContentProcessDidTerminate={() => webRef.current?.reload()}
          onError={() => setFailed(true)}
          // The portal's own 4xx pages explain themselves; a 5xx means it is down.
          onHttpError={({ nativeEvent }) => {
            if (nativeEvent.statusCode >= 500) setFailed(true);
          }}
          style={[styles.web, { backgroundColor: ds.colors.background }]}
        />
      )}

      {loading && !failed && (
        <View style={[styles.loader, { backgroundColor: ds.colors.card }]} pointerEvents="none">
          <ActivityIndicator size="large" color={ds.colors['primary-ink']} />
        </View>
      )}
      {/* No floating close overlay: an overlay button collided with the web
          header and made the top bar unreadable. The way out is in the portal
          itself — its home screen's "Home" button posts the close message that
          onMessage handles — plus Android hardware-back (BackHandler above). */}
    </View>
  );
}

// Colours come from the design system at render: the canvas, so the
// safe-area strips blend into the portal's own header and bottom nav rather
// than showing a maroon band.
const styles = StyleSheet.create({
  container: { flex: 1 },
  web: { flex: 1 },
  failed: { flex: 1, justifyContent: 'center', gap: 12 },
  loader: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
