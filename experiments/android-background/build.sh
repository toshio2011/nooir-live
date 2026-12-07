#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
SDK="$ANDROID_HOME"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
test -f "$JAR"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT/classes" "$OUT/dex" "$OUT/test" dist
javac -source 8 -target 8 -d "$OUT/test" src/org/nooir/live/backgroundprobe/ProbePlan.java tests/ProbePlanTest.java
java -cp "$OUT/test" org.nooir.live.backgroundprobe.ProbePlanTest
javac -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" src/org/nooir/live/backgroundprobe/*.java
"$BT/d8" --min-api 26 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
"$BT/aapt2" link --manifest AndroidManifest.xml -I "$JAR" -o "$OUT/base.apk"
python3 - "$OUT/base.apk" "$OUT/dex/classes.dex" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1],"a",compression=zipfile.ZIP_DEFLATED) as apk:
    apk.write(sys.argv[2],"classes.dex")
PY
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
keytool -genkeypair -keystore "$OUT/probe.jks" -storepass nooirtest -keypass nooirtest -alias probe -keyalg RSA -keysize 2048 -validity 30 -dname "CN=Nooir disposable test"
"$BT/apksigner" sign --ks "$OUT/probe.jks" --ks-pass pass:nooirtest --key-pass pass:nooirtest --out dist/nooir-background-probe.apk "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs dist/nooir-background-probe.apk
"$BT/aapt" dump badging dist/nooir-background-probe.apk
"$BT/aapt" dump permissions dist/nooir-background-probe.apk | tee dist/permissions.txt
if grep -Eq "android.permission.(INTERNET|RECORD_AUDIO|SYSTEM_ALERT_WINDOW|READ_CONTACTS|ACCESSIBILITY_SERVICE)" dist/permissions.txt; then exit 1; fi
sha256sum dist/nooir-background-probe.apk > dist/SHA256SUMS
