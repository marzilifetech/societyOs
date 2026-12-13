import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

import {
  BRAND_FONTS,
  navigationTheme,
  notificationEntityId,
  readNotificationData,
  toBannerPayload,
  useBootGate,
} from '@societyos/mobile-core';

import { AppUpdateGate } from '../src/components/AppUpdateGate';
import { BootScreen } from '../src/components/BootScreen';
import {
  DeliveryApprovalModal,
  type DeliveryPayload,
} from '../src/components/DeliveryApprovalModal';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { InAppBanner } from '../src/components/InAppBanner';
import { NetworkBanner } from '../src/components/NetworkBanner';
import { NotificationOnboarding } from '../src/components/NotificationOnboarding';
import { NotificationProvider, useNotificationBanner } from '../src/contexts/NotificationContext';
import { useRealtime } from '../src/hooks/useRealtime';
import { primeReducedMotion } from '../src/hooks/useReducedMotion';
import { clearLegacyBiometricFlag } from '../src/lib/legacy-cleanup';
import { startOfflineDrainListener } from '../src/lib/offline-queue';
import {
  setupNotificationHandler,
  setupNotificationCategories,
  setupTapRouting,
  ensureAndroidChannels,
  registerWithRetry,
  subscribeToForegroundRegistration,
  subscribeToTokenRotation,
  subscribeToForegroundReceived,
} from '../src/lib/push';
import { queryClient, startQueryLifecycle } from '../src/lib/query-client';
import { bootstrapWindowMetrics } from '../src/lib/safe-area-bootstrap';
import { initSentry, setSentryUser } from '../src/lib/sentry';
import { settleWindowBackground, SETTLE_FALLBACK_MS } from '../src/lib/window-background';
import { useAuthStore } from '../src/store/auth.store';
import '../src/lib/nativewind';
import './global.css';

initSentry();

// Configure foreground display before any notification can arrive.
setupNotificationHandler();

SplashScreen.preventAutoHideAsync().catch(() => {});

// Read the stored session NOW, at import time, not from an effect. Every
// expo-module async call — SecureStore and all nine font loads included —
// shares ONE native queue. Started from an effect, the session reads were
// queued behind the fonts, so on a slow phone they sat waiting for fonts and
// then ran into their own timeout: a signed-in resident shown the sign-in
// flow. First in the queue, they are never held up by anything cosmetic.
void useAuthStore.getState().hydrate();

// Known before the first screen renders, so no decorative animation ever
// starts for a resident who has turned animations off.
primeReducedMotion();

function RealtimeProvider() {
  useRealtime();
  return null;
}

/**
 * Bridges expo-notifications' foreground listener into the banner context.
 * Mounted inside <NotificationProvider> so it can call `showBanner`. Only
 * subscribes while authenticated to avoid surfacing notifications meant for
 * a previous session.
 *
 * Delivery branch: when data.type === 'DELIVERY_APPROVAL_REQUEST' arrives in
 * foreground we BYPASS the in-app banner and surface a full-screen
 * DeliveryApprovalModal instead. The resident must make a decision (Approve
 * / Leave at security / Reject) — the modal is intentionally not
 * dismissible. Guest pushes still ride the banner.
 */
function ForegroundBannerBridge({
  active,
  onDelivery,
}: {
  active: boolean;
  onDelivery: (payload: DeliveryPayload) => void;
}) {
  const { showBanner } = useNotificationBanner();
  useEffect(() => {
    if (!active) return;
    const sub = subscribeToForegroundReceived((n) => {
      const c = n.request.content;
      const banner = toBannerPayload({
        identifier: n.request.identifier,
        title: c.title,
        body: c.body,
        data: c.data,
        attachments: (c as { attachments?: { url?: string }[] }).attachments,
      });
      const data = readNotificationData(c.data);

      // Delivery → full-screen takeover. Pull out the fields the modal needs;
      // the banner queue is skipped so the resident isn't distracted by
      // two competing UIs. Match BOTH the legacy payload key and the current
      // category-registry key ('deliveries') the backend now sends, otherwise a
      // real delivery arriving in the foreground falls through to the plain
      // banner instead of the forced-decision modal. A parcel left at the gate
      // (packageId) is filed under 'deliveries' too but has nothing to decide.
      const isDeliveryDecision =
        (banner.type === 'DELIVERY_APPROVAL_REQUEST' || banner.type === 'deliveries') &&
        typeof data.packageId !== 'string';
      const visitId = isDeliveryDecision ? notificationEntityId(data) : undefined;
      if (visitId) {
        onDelivery({
          visitId,
          visitorName:
            typeof data.visitorName === 'string' ? data.visitorName : (c.title ?? 'Delivery'),
          deliveryPartner: typeof data.deliveryPartner === 'string' ? data.deliveryPartner : null,
          photoUrl: banner.imageUrl ?? null,
        });
        return;
      }

      showBanner(banner);
    });
    return () => sub.remove();
  }, [active, showBanner, onDelivery]);
  return null;
}

// Navigators from the design system: the ivory canvas behind any screen that
// does not paint its own, maroon tints, white headers and tab bar. The app is
// light-only, so the theme is fixed.
const NAVIGATION_THEME = navigationTheme(DefaultTheme, palette, false);

export default function RootLayout() {
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const token = useAuthStore((s) => s.token);
  const userId = useAuthStore((s) => s.user?.id ?? null);

  // Bricolage Grotesque, five files (was nine: Montserrat, Lato, Playfair).
  // Every expo-module call shares one native queue, so fewer files also means
  // a shorter wait behind them at launch.
  const [fontsLoaded, fontError] = useFonts(BRAND_FONTS);

  // Hydration bounds itself (HYDRATE_BUDGET_MS) and fonts are only waited on
  // for FONT_WAIT_MS, so this can't hold the app indefinitely. While it is
  // closed the BootScreen — a continuation of the native splash with a
  // spinner once launch is slow — is what the resident sees.
  const bootReady = useBootGate({ isHydrated, fontsSettled: fontsLoaded || !!fontError });

  useEffect(() => startQueryLifecycle(), []);

  useEffect(() => {
    // Deferred — calling NetInfo.addEventListener at module scope freezes the
    // JS bundle under Expo Go SDK 52 + New Architecture (same class of issue
    // documented in useRealtime.ts).
    startOfflineDrainListener();
  }, []);

  useEffect(() => {
    // BootScreen hides the native splash as soon as its logo is drawn. This
    // is the backstop in case that image never reports loading.
    // ErrorBoundary.componentDidCatch covers a render crash.
    if (bootReady) SplashScreen.hideAsync().catch(() => {});
  }, [bootReady]);

  useEffect(() => {
    if (isHydrated) {
      const u = useAuthStore.getState() as { user?: { id?: string } | null };
      setSentryUser(u.user?.id ?? null);
      // After the session is read, so it never competes with that Keystore read.
      void clearLegacyBiometricFlag();
    }
  }, [isHydrated]);

  // Tap routing for notification responses (warm taps + cold start). Set up
  // once on mount; deep-links into the app via the router.
  useEffect(() => {
    const sub = setupTapRouting();
    return () => sub.remove();
  }, []);

  // Channels and action categories at launch, signed in or not. They used to
  // be created only after sign-in, so a push arriving before that (or a
  // tray notification FCM drew while signed out) landed on Android's fallback
  // channel. Both calls are idempotent.
  useEffect(() => {
    Promise.all([ensureAndroidChannels(), setupNotificationCategories()]).catch((err) => {
      // Push setup must never break the app.
      if (__DEV__) console.warn('[push] channel/category setup failed', err);
    });
  }, []);

  // Register the native device token for whoever is signed in, re-register
  // whenever it rotates, and again each time the app returns to the
  // foreground (permission granted from Settings). Keyed on the USER, not the
  // access token: keyed on the token it re-ran on every refresh, and a refresh
  // landing mid-setup left the rotation listener subscribed with nothing to
  // remove it.
  useEffect(() => {
    if (!isHydrated || !userId) return;
    let cancelled = false;
    let rotation: ReturnType<typeof subscribeToTokenRotation> | undefined;
    const foreground = subscribeToForegroundRegistration();
    (async () => {
      // Channels must exist before the token is requested, so the first push
      // lands on the right channel. Already done at launch; idempotent.
      await ensureAndroidChannels();
      if (cancelled) return;
      await registerWithRetry({ isCancelled: () => cancelled });
      if (cancelled) return;
      rotation = subscribeToTokenRotation();
    })().catch((err) => {
      // Push setup must never break the app.
      if (__DEV__) console.warn('[push] registration setup failed', err);
    });
    return () => {
      cancelled = true;
      rotation?.remove();
      foreground.remove();
    };
  }, [isHydrated, userId]);

  if (!bootReady) return <BootScreen />;

  return (
    <DesignSystemRoot fontsReady={fontsLoaded}>
      <ErrorBoundary>
        <GestureHandlerRootView style={{ flex: 1 }}>
          {/* initialMetrics is NOT optional here. SafeAreaProvider renders its
            native view but NO CHILDREN while `insets` is null, and insets start
            null unless seeded — the provider then waits on an async native
            onInsetsChange event. Under Fabric/bridgeless startup on Android that
            event is sometimes never delivered, and the ENTIRE app tree silently
            never mounts: no crash, no log, just the maroon window background.
            Measured ~50% of cold starts on Android 15 before this was added.
            `initialWindowMetrics` is read synchronously from a native constant
            at module load, so the first render already has insets. */}
          <SafeAreaProvider initialMetrics={bootstrapWindowMetrics}>
            <QueryClientProvider client={queryClient}>
              <NotificationProvider>
                <ThemeProvider value={NAVIGATION_THEME}>
                  <RootShell token={token} />
                </ThemeProvider>
              </NotificationProvider>
            </QueryClientProvider>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </ErrorBoundary>
    </DesignSystemRoot>
  );
}

/**
 * Carved out so the delivery-takeover state can live inside the React tree
 * AND consume the notification context. Putting useState on RootLayout
 * itself would force RootShell to re-render on every state flip, but the
 * isolation here keeps Stack remount-free.
 */
function RootShell({ token }: { token: string | null }) {
  // Deliveries waiting for a decision, oldest first; the modal shows the head.
  // A second delivery used to replace the first one's modal, and that decision
  // was never made.
  const [deliveries, setDeliveries] = useState<DeliveryPayload[]>([]);
  const queueDelivery = useCallback((payload: DeliveryPayload) => {
    setDeliveries((queue) =>
      queue.some((d) => d.visitId === payload.visitId) ? queue : [...queue, payload],
    );
  }, []);
  const resolveDelivery = useCallback(() => setDeliveries((queue) => queue.slice(1)), []);
  // Signed out: those decisions belonged to the previous session.
  useEffect(() => {
    if (!token) setDeliveries([]);
  }, [token]);
  // The tabs and sign-in layouts settle the window background as soon as
  // they are up; this covers a launch that goes straight elsewhere (e.g. a
  // deep link). See src/lib/window-background.ts.
  useEffect(() => settleWindowBackground(SETTLE_FALLBACK_MS), []);
  // ToastHost: confirmations such as "Ravi is allowed in", drawn over every
  // screen. Inside the design-system and safe-area providers it reads.
  return (
    <ToastHost>
      <NetworkBanner />
      {token ? <RealtimeProvider /> : null}
      {/* "dark" (dark icons), not "auto": the app is light-only, but "auto"
          follows the PHONE's theme, so with dark mode on — common on Samsung —
          the clock and battery turned white on our white screens and vanished.
          Screens with a dark header still override this locally. */}
      <StatusBar style="dark" />
      {/* Asks the OS for notification permission once, just after sign-in, and
          keeps the device token current. Renders nothing.

          This replaces the old permanent "notifications are off" strip that sat
          above the navigator on EVERY screen for as long as permission was
          denied. It cost every user a band of screen height forever, duplicated
          the OS's own dialog, and could not be dismissed. Recovery now lives in
          Settings → Notifications and the setup screen, on demand. */}
      <NotificationOnboarding active={!!token} />
      {/* AppUpdateGate wraps the navigation Stack so when the policy says
          'immediate' we replace the entire app with the blocker screen —
          even unauthenticated boot can't bypass it. */}
      <AppUpdateGate>
        <Stack screenOptions={{ headerShown: false }}>
          {/* The root index only redirects (see app/index.tsx). Entering the
              app from it is a cut, like any splash → app: the default slide
              made the first screen visibly arrive a second time right after
              launch, and a cross-fade would show the window background
              through both screens. */}
          <Stack.Screen name="index" options={{ animation: 'none' }} />
          <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
          <Stack.Screen name="(auth)" options={{ animation: 'none' }} />
        </Stack>
      </AppUpdateGate>
      {/* InAppBanner is mounted last so it overlays every screen, including
          bottom tabs and modals. Delivery pushes are diverted from the
          banner into a full-screen modal (DeliveryApprovalModal) below. */}
      <ForegroundBannerBridge active={!!token} onDelivery={queueDelivery} />
      <InAppBanner />
      <DeliveryApprovalModal payload={deliveries[0] ?? null} onResolved={resolveDelivery} />
    </ToastHost>
  );
}
