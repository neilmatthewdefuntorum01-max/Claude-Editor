#!/usr/bin/env bash
# Builds android/build/AI-Office.apk from docs/ with the Android SDK tools alone (no Gradle).
# Needs: JDK 17+, and ANDROID_HOME with "platforms;android-35" and "build-tools;35.0.0".
# OFFICE_KEYSTORE + OFFICE_KEYSTORE_PASSWORD sign it. Updates install only if signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"
VERSION_CODE=33
VERSION_NAME=1.32
OFFICE_SERVER=${OFFICE_SERVER:-} # https://… of your Worker, for connecting social media; without it those buttons can't work
[[ -z $OFFICE_SERVER || $OFFICE_SERVER =~ ^https://[a-z0-9.-]+$ ]] || { echo 'OFFICE_SERVER must look like https://name.workers.dev'; exit 1; }
: "${OFFICE_KEYSTORE:?}" "${OFFICE_KEYSTORE_PASSWORD:?}"
export OFFICE_KEYSTORE_PASSWORD
tools="$ANDROID_HOME/build-tools/35.0.0"
sdk="$ANDROID_HOME/platforms/android-35/android.jar"
rm -rf build && mkdir -p build/java build/classes

"$tools/aapt2" compile --dir src/main/res -o build/res.zip
"$tools/aapt2" link -I "$sdk" --manifest src/main/AndroidManifest.xml -A ../docs --java build/java \
  --custom-package app.aioffice --min-sdk-version 29 --target-sdk-version 34 \
  --version-code $VERSION_CODE --version-name $VERSION_NAME -o build/raw.apk build/res.zip
printf 'package app.aioffice; final class Site { static final String URL = "%s"; }\n' "$OFFICE_SERVER" > build/java/Site.java
javac -nowarn -Xlint:-options -source 17 -target 17 -classpath "$sdk" -d build/classes \
  $(find src/main/java build/java -name '*.java')
"$tools/d8" --release --min-api 29 --lib "$sdk" --output build $(find build/classes -name '*.class')
(cd build && zip -q raw.apk classes.dex && zip -qd raw.apk 'assets/ear/*') # the listening model is for the website; the app downloads it
"$tools/zipalign" -f -p 4 build/raw.apk build/aligned.apk
"$tools/apksigner" sign --ks "$OFFICE_KEYSTORE" --ks-pass env:OFFICE_KEYSTORE_PASSWORD --out build/AI-Office.apk build/aligned.apk
"$tools/apksigner" verify build/AI-Office.apk
echo "android/build/AI-Office.apk"
