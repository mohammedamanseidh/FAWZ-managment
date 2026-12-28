#!/bin/bash
# Builds android/fawz.apk. SDK = Android SDK folder with platforms/android-36, TOOLS = build-tools folder.
# KEY = the FAWZ signing key (keystore), PASS_FILE = file with its password. The key is not in this repository:
# without the same key, phones refuse the update.
set -e
cd "$(dirname "$0")"; : "${SDK:?}" "${TOOLS:?}" "${KEY:?}" "${PASS_FILE:?}"
JAR=$SDK/platforms/android-36/android.jar; O=$(mktemp -d); trap 'rm -rf "$O"' EXIT; mkdir -p $O/gen $O/cls
$TOOLS/aapt2 compile --dir res -o $O/res.zip
$TOOLS/aapt2 link -o $O/base.apk -I $JAR --manifest AndroidManifest.xml --java $O/gen $O/res.zip
javac -nowarn -source 11 -target 11 -classpath $JAR -d $O/cls $O/gen/et/hayattech/fawz/R.java src/et/hayattech/fawz/*.java
$TOOLS/d8 --release --min-api 24 --lib $JAR --output $O $(find $O/cls -name '*.class')
(cd $O && zip -q base.apk classes.dex)
$TOOLS/zipalign -f -P 16 4 $O/base.apk $O/al.apk
$TOOLS/apksigner sign --ks "$KEY" --ks-pass "file:$PASS_FILE" --min-sdk-version 24 --out fawz.apk $O/al.apk; rm -f fawz.apk.idsig
$TOOLS/apksigner verify --print-certs fawz.apk | grep SHA-256
