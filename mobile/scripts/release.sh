#!/bin/sh
# Builds the signed APK and publishes it as a GitHub release named after app.json's version.
# The website's /downloads/saath.apk always sends people to the newest release.
# Raise "version" and android.versionCode in app.json first, or phones won't take it as an update.
set -e
cd "$(dirname "$0")/.."
version=$(node -p "require('./app.json').expo.version")
if gh release view "v$version" >/dev/null 2>&1; then
  echo "v$version is already released. Raise the version in app.json first." >&2
  exit 1
fi
npm run apk
cp android/app/build/outputs/apk/release/app-release.apk android/saath.apk
gh release create "v$version" android/saath.apk --title "Saath $version" --notes "${1:-Saath for Android, version $version. Android 7 or newer.}"
