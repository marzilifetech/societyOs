import Constants from 'expo-constants';

/**
 * How this build is handed out (app.config.ts → extra.distribution): the
 * direct APK download, or Google Play. Anything but 'apk' is Play.
 */
export const DISTRIBUTION: 'apk' | 'play' =
  (Constants.expoConfig?.extra as { distribution?: unknown } | undefined)?.distribution === 'apk'
    ? 'apk'
    : 'play';

/**
 * The public download page (apps/admin-web /staff-app). An APK install takes
 * its updates from here: Android refuses an update from Play, which signs
 * with a different key.
 */
export const STAFF_APP_DOWNLOAD_URL = 'https://society-admin-dev.marzitech.in/staff-app';

/**
 * Build-time feature flags.
 *
 * HEALTH_ENABLED gates the in-app Doctor Portal: the doctor's appointment
 * list (patient names, clinical notes), availability toggle and schedule
 * (routes under `/doctor`). It ships OFF for the Google Play build so the app
 * carries no health features and the Play Console "Health Apps Declaration"
 * can be answered truthfully with "My app does not provide any health
 * features".
 *
 * IMPORTANT: this is the source of truth for that declaration. While this flag
 * is `false`, the `/doctor/*` routes redirect home (see app/doctor/_layout.tsx)
 * and the Doctor Portal entry on Home is hidden, so the feature is genuinely
 * unreachable — not merely hidden by the `designation === 'DOCTOR'` role check.
 *
 * This mirrors the resident app's HEALTH_ENABLED flag
 * (apps/resident-app/src/lib/features.ts) so both apps present the same
 * Health-policy posture to Google Play.
 *
 * It follows the distribution channel (app.config.ts → extra.distribution):
 * ON only in the direct APK download, which is not distributed through Google
 * Play; OFF for the Play build and for any build that does not name a channel.
 * Turning it on for Play needs the Health Apps Declaration completed and the
 * Data Safety form declaring health-data collection first.
 */
export const HEALTH_ENABLED = DISTRIBUTION === 'apk';
