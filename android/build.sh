#!/usr/bin/env bash
# Builds android/build/AI-Office.apk from docs/ with the Android SDK tools alone (no Gradle).
# Needs: JDK 17+, and ANDROID_HOME with "platforms;android-35" and "build-tools;35.0.0".
# OFFICE_KEYSTORE + OFFICE_KEYSTORE_PASSWORD sign it. Updates install only if signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"
VERSION_CODE=10
VERSION_NAME=1.9
: "${OFFICE_KEYSTORE:?}" "${OFFICE_KEYSTORE_PASSWORD:?}"
export OFFICE_KEYSTORE_PASSWORD
tools="$ANDROID_HOME/build-tools/35.0.0"
sdk="$ANDROID_HOME/platforms/android-35/android.jar"
rm -rf build && mkdir -p build/java build/classes

"$tools/aapt2" compile --dir src/main/res -o build/res.zip
"$tools/aapt2" link -I "$sdk" --manifest src/main/AndroidManifest.xml -A ../docs --java build/java \
  --custom-package app.aioffice --min-sdk-version 29 --target-sdk-version 34 \
  --version-code $VERSION_CODE --version-name $VERSION_NAME -o build/raw.apk build/res.zip
javac -nowarn -Xlint:-options -source 17 -target 17 -classpath "$sdk" -d build/classes \
  $(find src/main/java build/java -name '*.java')
"$tools/d8" --release --min-api 29 --lib "$sdk" --output build $(find build/classes -name '*.class')
(cd build && zip -q raw.apk classes.dex)
"$tools/zipalign" -f -p 4 build/raw.apk build/aligned.apk
"$tools/apksigner" sign --ks "$OFFICE_KEYSTORE" --ks-pass env:OFFICE_KEYSTORE_PASSWORD --out build/AI-Office.apk build/aligned.apk
"$tools/apksigner" verify build/AI-Office.apk
echo "android/build/AI-Office.apk"
