import { router } from 'expo-router';

import { api } from './api';
import { useAccessibilityStore } from '../store/accessibility.store';

/**
 * Web "Care" portal base. Override with EXPO_PUBLIC_CARE_URL; defaults to the
 * deployed admin-web origin that serves /care. (Referenced via process.env so
 * babel-preset-expo inlines it into the release bundle.)
 */
const CARE_WEB_URL = process.env.EXPO_PUBLIC_CARE_URL ?? 'https://society-admin-dev.marzitech.in';

/**
 * What the portal's "Home" button posts to ask the app to close it (admin-web
 * `src/lib/care-shell.ts`). Keep the two in step.
 */
export const CARE_CLOSE_MESSAGE = 'marzi-care:close';

/** `https://host:port` of a URL, or '' — RN's URL polyfill has no `origin`. */
function originOf(url: string): string {
  return /^https?:\/\/[^/?#]+/i.exec(url)?.[0].toLowerCase() ?? '';
}

/**
 * True when a WebView message is the portal asking to go back to the app.
 * Only the Care portal's own origin may close it.
 */
export function isCareCloseMessage(data: string, fromUrl: string): boolean {
  if (!fromUrl || originOf(fromUrl) !== originOf(CARE_WEB_URL)) return false;
  try {
    const parsed: unknown = JSON.parse(data);
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as { type?: unknown }).type === CARE_CLOSE_MESSAGE
    );
  } catch (err) {
    // Anything that is not our JSON message is simply not a close request.
    console.warn('[care-portal] ignoring a non-JSON WebView message', err);
    return false;
  }
}

/**
 * Open the Care portal in the full-screen in-app WebView (app/plus.tsx).
 * Mints a one-time handoff token from the current session so the portal lands
 * signed-in (no second OTP). Uses an in-app WebView (not a browser tab) so the
 * experience is chrome-less and camera-based record uploads work reliably —
 * a Custom Tab is destroyed when the camera launches; a hosted WebView isn't.
 * If the mint fails (offline/expired) we still open the portal; it OTP-logs-in.
 */
export async function openCarePortal(): Promise<void> {
  // The portal draws at the app's scale: senior mode's stronger borders and
  // secondary text carry over. Always sent, so turning it off is carried too.
  const scale = useAccessibilityStore.getState().seniorMode ? 'senior' : 'default';
  let url = `${CARE_WEB_URL}/care?scale=${scale}`;
  try {
    const res = await api.post<{ token?: string }>('/auth/care-handoff', {});
    if (res?.token) {
      url = `${CARE_WEB_URL}/care/enter?t=${encodeURIComponent(res.token)}&scale=${scale}`;
    }
  } catch (err) {
    // Non-fatal — open the portal and let it OTP-login.
    console.warn('[care-portal] handoff token not minted; opening for OTP sign-in', err);
  }
  router.push({ pathname: '/plus', params: { url } });
}
