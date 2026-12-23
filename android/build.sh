#!/usr/bin/env bash
set -euo pipefail

project="$(cd "$(dirname "$0")/.." && pwd)"
game="${CETI_GAME_DIR:-$project/game}"
sdk="${ANDROID_SDK_ROOT:?Укажите путь к Android SDK}"
tools="${CETI_BUILD_TOOLS:-$sdk/build-tools/35.0.1}"
platform="$sdk/platforms/android-35/android.jar"
work="${CETI_BUILD_DIR:-$project/android/out}"
: "${CETI_SIGNING_KEY:?Укажите путь к файлу PKCS12}"
: "${CETI_SIGNING_PASS:?Укажите путь к файлу с паролем ключа}"

mkdir -p "$work/assets/game" "$work/classes" "$work/dex"
stage=()
if [[ "${CETI_FULL_ASSETS:-0}" == 1 ]]; then stage+=(--full); fi
python3 "$project/android/stage.py" "$game" "$work/assets/game" "${stage[@]}"

"$tools/aapt2" compile --dir "$project/android/res" -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest "$project/android/AndroidManifest.xml" \
   -A "$work/assets" -o "$work/unsigned.apk" "$work/resources.zip"
"${JAVA_HOME:?Укажите путь к JDK}/bin/javac" --release 8 -classpath "$platform" -d "$work/classes" \
   "$project/android/src/ru/cetisandbox/game/GameActivity.java"
mapfile -d '' classes < <(find "$work/classes" -name '*.class' -print0)
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "${classes[@]}"
(cd "$work/dex" && zip -q "$work/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$CETI_SIGNING_KEY" --ks-key-alias ceti \
   --ks-pass "file:$CETI_SIGNING_PASS" --out "$work/CetiSandbox.apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose "$work/CetiSandbox.apk"
