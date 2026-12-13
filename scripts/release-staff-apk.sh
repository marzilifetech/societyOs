#!/usr/bin/env bash
# Build the staff app's direct-download APKs, check them, and stage (or
# publish) them with the latest.json the /staff-app download page reads.
#
#   scripts/release-staff-apk.sh            build + check + stage, no upload
#   scripts/release-staff-apk.sh --play     also build the Play AAB
#   STAFF_APK_BUCKET=<bucket> STAFF_APK_BASE_URL=https://<host>/staff \
#     scripts/release-staff-apk.sh --upload build, check, stage, then upload
#
# The version is apps/staff-app/app.json's version and android.versionCode —
# bump those first. Output: release-builds/<date>/staff-apk/.
#
# What it guarantees (scripts/lib/apk-checks.mjs, tested): each APK is signed
# with the upload key, is com.marzi.staff at the app.json version, and is
# under 30 MB (BRD §4.8). latest.json is uploaded LAST, so the page never
# points at a file that isn't there yet. Rollback: upload the previous
# latest.json — the older version's files stay in their own folder.
#
# The APK is built with STAFF_DISTRIBUTION=apk (the doctor portal is on);
# the Play AAB with STAFF_DISTRIBUTION=play. expo-constants re-reads
# app.config.ts on every Gradle run, so each needs its own run.
set -euo pipefail

UPLOAD=0
PLAY=0
for arg in "$@"; do
  case "$arg" in
    --upload) UPLOAD=1 ;;
    --play) PLAY=1 ;;
    *)
      echo "unknown option: $arg" >&2
      exit 2
      ;;
  esac
done

ROOT=$(cd "$(dirname "$0")/.." && pwd)
APP="$ROOT/apps/staff-app"
VERSION_NAME=$(node -p "require('$APP/app.json').expo.version")
VERSION_CODE=$(node -p "require('$APP/app.json').expo.android.versionCode")
OUT="$ROOT/release-builds/$(date +%F)/staff-apk"

if [ "$UPLOAD" = 1 ]; then
  : "${STAFF_APK_BUCKET:?set STAFF_APK_BUCKET to upload}"
  : "${STAFF_APK_BASE_URL:?set STAFF_APK_BASE_URL (https://<host>/staff) to upload}"
fi
# Staging without an upload still writes a latest.json; it points at a
# host that cannot resolve, so it can never be published by mistake.
BASE_URL="${STAFF_APK_BASE_URL:-https://staff-apk.invalid/staff}"

echo "Staff $VERSION_NAME ($VERSION_CODE) → $OUT"

cd "$APP"
CI=1 EXPO_NO_GIT_STATUS=1 APP_VARIANT=production STAFF_DISTRIBUTION=apk \
  npx expo prebuild --platform android --no-install

cd "$APP/android"
build() {
  # A stale JS bundle from an earlier build would ship old packages/* code.
  rm -rf app/build/generated/assets/createBundleReleaseJsAndAssets \
    app/build/generated/res/createBundleReleaseJsAndAssets
  APP_VARIANT=production SENTRY_DISABLE_AUTO_UPLOAD=true NODE_ENV=production ./gradlew "$@"
}

rm -rf app/build/outputs/apk/release
# Compressed native libraries: by default they are stored uncompressed (so
# Android can map them in place), which made the arm64 APK 36 MB. Compressed,
# it is ~24 MB to download, at the cost of ~20 MB unpacked on the phone. The
# APK only — the Play AAB is split per device by Play and stays as it is.
STAFF_DISTRIBUTION=apk build assembleRelease -Pexpo.useLegacyPackaging=true

rm -rf "$OUT"
node "$ROOT/scripts/lib/apk-checks.mjs" stage \
  --version-name "$VERSION_NAME" --version-code "$VERSION_CODE" \
  --base-url "$BASE_URL" --out-dir "$OUT" \
  app/build/outputs/apk/release/app-*-release.apk

if [ "$PLAY" = 1 ]; then
  AAB="$(dirname "$OUT")/marzi-staff-$VERSION_NAME-$VERSION_CODE.aab"
  # Builds are not byte-for-byte reproducible: never replace an AAB that
  # may already have been handed over or uploaded under this version.
  if [ -e "$AAB" ]; then
    echo "$AAB already exists — bump the version or move it first" >&2
    exit 1
  fi
  STAFF_DISTRIBUTION=play build bundleRelease
  cp app/build/outputs/bundle/release/app-release.aab "$AAB"
  echo "Play AAB: $AAB"
fi

if [ "$UPLOAD" = 1 ]; then
  DIR="$VERSION_NAME-$VERSION_CODE"
  aws s3 cp --recursive "$OUT/$DIR" "s3://$STAFF_APK_BUCKET/staff/$DIR" \
    --profile marzi --region ap-south-1 \
    --content-type application/vnd.android.package-archive \
    --cache-control "public, max-age=31536000, immutable"
  aws s3 cp "$OUT/latest.json" "s3://$STAFF_APK_BUCKET/staff/latest.json" \
    --profile marzi --region ap-south-1 \
    --content-type application/json --cache-control "no-cache"
  echo "Published $DIR. The download page picks it up within 5 minutes."
else
  echo "Staged only (no --upload). latest.json points at $BASE_URL."
fi
