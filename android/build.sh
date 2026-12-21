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
python3 - "$game" "$work/assets/game" <<'PY'
from pathlib import Path
import shutil
import sys
source, game = map(Path, sys.argv[1:])
for name in ("assets", "css", "data", "js", "lib"):
    dst = game / name
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(source / name, dst)
for name in ("index.html", "interface.html", "maps.html", "manifest.json", "MAPS.md"):
    shutil.copy2(source / name, game / name)
start = game / "js/start.js"
text = start.read_text()
needle = "if('serviceWorker' in navigator&&isSecureContext)"
assert text.count(needle) == 1
start.write_text(text.replace(needle, "if(!window.CetiAndroid&&'serviceWorker' in navigator&&isSecureContext)"))
photo = game / "js/photo.js"
text = photo.read_text()
needle = "       const a=document.createElement('a');a.href=URL.createObjectURL(blob);"
assert text.count(needle) == 1
photo.write_text(text.replace(needle, """       if(window.CetiAndroid){
         const reader=new FileReader();
         reader.onload=()=>CetiAndroid.savePng('Ceti-'+w+'x'+h+'.png',String(reader.result).split(',',2)[1]);
         reader.onerror=()=>say('Не удалось подготовить снимок');
         reader.readAsDataURL(blob);
         return;
       }
"""+needle))
PY

manifest="$project/android/AndroidManifest.xml"
if [[ "${CETI_PREVIEW:-0}" == 1 ]]; then
    # Keep a locally signed build separate from the release and its WebView data.
    sed -e 's/package="ru.cetisandbox.game"/package="ru.cetisandbox.preview"/' \
        -e 's/android:name=".GameActivity"/android:name="ru.cetisandbox.game.GameActivity"/' \
        -e 's/android:label="Ceti Sandbox"/android:label="Ceti Sandbox Graphics"/' \
        -e 's/android:versionName="1.0.0"/android:versionName="1.0.0-graphics"/' \
        "$manifest" > "$work/AndroidManifest.xml"
    manifest="$work/AndroidManifest.xml"
fi
"$tools/aapt2" compile --dir "$project/android/res" -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest "$manifest" \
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
