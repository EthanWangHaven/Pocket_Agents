#!/usr/bin/env bash
# Builds dist/Pocket-Agents-Android.apk with the Android command-line tools only (no Gradle), on Linux or macOS.
# Needs a JDK 11+, an Android SDK with build-tools 36.0.0 and platforms/android-36, and a signing key kept
# outside the repository (by default ~/.remote-cli-signing/signing.p12 and signing-password.txt): an app signed
# with another key cannot be installed over this one.
#
#     JAVA_HOME=/usr/lib/jvm/java-21-openjdk ANDROID_HOME=$HOME/Android/Sdk android/build.sh
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(dirname "$here")"
jdk="${JAVA_HOME:-}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
secret_dir="${REMOTECLI_SIGNING_DIR:-$HOME/.remote-cli-signing}"

if [ -z "$jdk" ] || [ -z "$sdk" ]; then
    echo "Pass JAVA_HOME and ANDROID_HOME" >&2
    exit 1
fi

build_tools="$sdk/build-tools/36.0.0"
android_jar="$sdk/platforms/android-36/android.jar"
java="$jdk/bin/java"
javac="$jdk/bin/javac"

for tool in "$java" "$javac" "$android_jar" "$build_tools/aapt2" "$build_tools/zipalign" "$build_tools/lib/d8.jar" "$build_tools/lib/apksigner.jar"; do
    [ -e "$tool" ] || { echo "missing build tool: $tool" >&2; exit 1; }
done

key_file="$secret_dir/signing.p12"
password_file="$secret_dir/signing-password.txt"
[ -f "$key_file" ] && [ -f "$password_file" ] || { echo "signing key and password are required in $secret_dir" >&2; exit 1; }

build="$root/.build/android-$(date +%Y%m%d-%H%M%S)"
classes="$build/classes"
generated="$build/generated"
dex="$build/dex"
output="$root/dist"
mkdir -p "$build" "$classes" "$generated" "$dex" "$output"

run() { "$@" || { echo "failed: $*" >&2; exit 1; }; }

# The QR reader (ZXing core, Apache-2.0) comes from Maven Central once and is checked against a known hash.
zxing="$root/.cache/zxing-core-3.5.3.jar"
if [ ! -f "$zxing" ]; then
    mkdir -p "$(dirname "$zxing")"
    run curl -fsSL -o "$zxing" "https://repo1.maven.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar"
fi
if command -v sha256sum >/dev/null 2>&1; then
    got="$(sha256sum "$zxing" | cut -d' ' -f1)"
else
    got="$(shasum -a 256 "$zxing" | cut -d' ' -f1)"
fi
[ "$got" = "8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82" ] || { echo "unexpected content: $zxing" >&2; exit 1; }

compiled="$build/resources.zip"
unsigned="$build/unsigned.apk"

# Bundle the same page sources as the Windows installer.
web="$root/web"
python3 - "$web" "$build/web-assets.properties" <<'PY'
import os, sys
web, out = sys.argv[1], sys.argv[2]
mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
        '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.bcmap': 'application/octet-stream',
        '.json': 'application/json', '.webmanifest': 'application/manifest+json'}
lines = []
for base, _, files in os.walk(web):
    for name in sorted(files):
        ext = os.path.splitext(name)[1]
        if ext not in mime:
            continue
        rel = os.path.relpath(os.path.join(base, name), web).replace(os.sep, '/')
        lines.append(rel + '=' + mime[ext])
lines.sort()
with open(out, 'w', encoding='utf-8', newline='\n') as stream:
    stream.write('\n'.join(lines) + '\n')
PY

cd "$here"
run "$build_tools/aapt2" compile --dir res -o "$compiled"
run "$build_tools/aapt2" link -o "$unsigned" -I "$android_jar" --manifest AndroidManifest.xml --java "$generated" "$compiled"

mapfile -t sources < <(find "$here/src" "$generated" -name '*.java' -type f | sort)
run "$javac" -J-Duser.language=en -Xlint:-options --release 8 -encoding UTF-8 -classpath "$android_jar:$zxing" -d "$classes" "${sources[@]}"

classes_jar="$build/classes.jar"
run "$jdk/bin/jar" cf "$classes_jar" -C "$classes" .
run "$java" -cp "$build_tools/lib/d8.jar" com.android.tools.r8.D8 --lib "$android_jar" --min-api 26 --output "$dex" "$classes_jar" "$zxing"

# classes.dex and the app's pages, added to the archive aapt2 made.
python3 - "$unsigned" "$dex/classes.dex" "$build/web-assets.properties" "$web" <<'PY'
import os, sys, zipfile, shutil, tempfile
apk, dex, manifest, web = sys.argv[1:5]
with zipfile.ZipFile(apk, 'a', zipfile.ZIP_DEFLATED) as archive:
    archive.write(dex, 'classes.dex')
    archive.write(manifest, 'assets/web-assets.properties')
    for base, _, files in os.walk(web):
        for name in sorted(files):
            path = os.path.join(base, name)
            rel = os.path.relpath(path, web).replace(os.sep, '/')
            archive.write(path, 'assets/web/' + rel)
PY

aligned="$build/aligned.apk"
run "$build_tools/zipalign" -f -p 4 "$unsigned" "$aligned"

apk="$output/Pocket-Agents-Android.apk"
export REMOTECLI_SIGN_PASSWORD="$(tr -d '\r\n' < "$password_file")"
run "$java" -jar "$build_tools/lib/apksigner.jar" sign --ks "$key_file" --ks-key-alias remotecli \
    --ks-pass env:REMOTECLI_SIGN_PASSWORD --out "$apk" "$aligned"
run "$java" -jar "$build_tools/lib/apksigner.jar" verify "$apk"
run "$build_tools/zipalign" -c 4 "$apk"
rm -f "$apk.idsig"

echo "Pocket-Agents-Android.apk  $(wc -c < "$apk") bytes  sha256 $(sha256sum "$apk" | cut -d' ' -f1)"