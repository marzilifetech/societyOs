# Staff app — direct APK download

The staff app is handed out two ways:

| Channel           | How staff get it                               | Doctor portal                   | Updates come from              |
| ----------------- | ---------------------------------------------- | ------------------------------- | ------------------------------ |
| **APK** (main)    | the public page `/staff-app` on the admin site | on (`HEALTH_ENABLED`)           | the `/staff-app` page          |
| **Play** (second) | Google Play, `com.marzi.staff`                 | off — Play's Health declaration | the server's policy URL (Play) |

The channel is fixed at build time: `STAFF_DISTRIBUTION=apk|play` (default
`play`) → `extra.distribution` in [app.config.ts](../../app.config.ts) →
`DISTRIBUTION` in [src/lib/features.ts](../../src/lib/features.ts).

## What ships

- Two APKs per release, split by CPU
  ([plugins/withAbiSplits.js](../../plugins/withAbiSplits.js)): **arm64-v8a**
  for today's phones (the big button) and **armeabi-v7a** for older ones
  ("Older phone?"). No universal APK.
- Native libraries compressed (`-Pexpo.useLegacyPackaging=true`): 23.4 MB and
  22.4 MB at 1.0.11, against 36 MB uncompressed. The BRD §4.8 limit is 30 MB.
- `latest.json` next to them, the only file the page reads.

```
s3://marzi-staff-downloads/staff/
  latest.json                                   ← no-cache; uploaded last
  1.0.12-15/marzi-staff-1.0.12-15-arm64-v8a.apk ← immutable
  1.0.12-15/marzi-staff-1.0.12-15-armeabi-v7a.apk
```

## Release

1. Bump `version` and `android.versionCode` in [app.json](../../app.json).
   One versionCode sequence serves both channels.
2. Build, check and stage — nothing is uploaded:

   ```bash
   scripts/release-staff-apk.sh          # add --play for the Play AAB too
   ```

   [scripts/lib/apk-checks.mjs](../../../../scripts/lib/apk-checks.mjs) refuses
   an APK that is not signed by the upload key (`69:BA:C3…4A:EF`) alone, is not
   `com.marzi.staff` at the app.json version, or is over 30 MB. Output goes to
   `release-builds/<date>/staff-apk/`.

3. Install the arm64 APK on a phone or the emulator over the previous APK
   install and walk the reviewer path (9999999002 / 0000).
4. Publish:

   ```bash
   STAFF_APK_BUCKET=marzi-staff-downloads \
   STAFF_APK_BASE_URL=https://marzi-staff-downloads.s3.ap-south-1.amazonaws.com/staff \
     scripts/release-staff-apk.sh --upload
   ```

   The version folder goes up first, `latest.json` last, so the page never
   points at a file that is not there. The page re-reads `latest.json` within
   5 minutes.

5. To nudge or force existing installs, raise the staff Android
   `recommended`/`min` version codes in the app policy
   ([backend/src/modules/app-policy](../../../../backend/src/modules/app-policy/README.md)).
   An APK install's Update button always opens `/staff-app`.

## Rollback

Upload the previous release's `latest.json` back to `staff/latest.json`. Its
version folder is still there — never delete a version folder. Phones that
already installed the bad version keep it until a newer versionCode ships:
Android does not install a lower versionCode over a higher one.

## Play App Signing — why "uninstall once first"

Play re-signs the AAB with Google's app-signing key. The APK is signed with
the upload key. Android refuses an update signed by a different key, so a
phone with the Play install cannot take the APK (and the reverse). Moving a
phone between channels means one uninstall; attendance and tasks live on the
server, so the guard only signs in again. The page says this, and the APK
build's Update button never sends a phone to Play.

## Hosting

- Bucket `marzi-staff-downloads` (Marzi AWS account, ap-south-1), created
  14 Dec 2026. Public read on `staff/*` only, through the bucket policy
  `PublicReadStaffApkOnly`; no listing, ACLs disabled, versioning and SSE-S3
  on. Versioning means an overwritten `latest.json` can also be recovered
  from the bucket.
- The page reads
  `https://marzi-staff-downloads.s3.ap-south-1.amazonaws.com/staff/latest.json`
  (`STAFF_APK_LATEST_URL` in
  [apps/admin-web/src/lib/staff-app-release.ts](../../../admin-web/src/lib/staff-app-release.ts)).
  It is a constant, not an env var, because Amplify's SSR runtime does not
  see console env vars. Set it to `null` to take the download offline; the
  page then shows "Download unavailable" and the Play link.
