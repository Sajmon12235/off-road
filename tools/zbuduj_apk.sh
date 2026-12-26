#!/bin/sh
# Buduje android/bezdroza.apk (Ubuntu: apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk-headless).
# Klucz podpisu NIE jest w repozytorium: KLUCZ=/sciezka/bezdroza.p12 HASLO=... sh tools/zbuduj_apk.sh
set -e
cd "$(dirname "$0")/../android"
: "${KLUCZ:?podaj KLUCZ}" "${HASLO:?podaj HASLO}"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
SHELL_NR=$(sed -n 's/.*int SHELL = \([0-9]*\).*/\1/p' src/pl/bezdroza/gra/MainActivity.java)
B=$(mktemp -d); mkdir -p "$B/cls" "$B/assets"; cp -r ../game "$B/assets/game"
aapt2 compile --dir res -o "$B/res.zip"
aapt2 link -o "$B/a.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$B/assets" --min-sdk-version 24 --target-sdk-version 34 --version-code "$SHELL_NR" --version-name "1.$SHELL_NR" "$B/res.zip"
javac -nowarn -source 8 -target 8 -encoding UTF-8 -bootclasspath "$JAR" -d "$B/cls" src/pl/bezdroza/gra/*.java
dalvik-exchange --dex --min-sdk-version=24 --output="$B/classes.dex" "$B/cls"
(cd "$B" && zip -q a.apk classes.dex)
zipalign -f 4 "$B/a.apk" "$B/b.apk"
apksigner sign --ks "$KLUCZ" --ks-pass env:HASLO --min-sdk-version 24 --out bezdroza.apk "$B/b.apk"
rm -rf "$B" bezdroza.apk.idsig; ls -la bezdroza.apk
