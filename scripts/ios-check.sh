#!/usr/bin/env bash
#
# Plays the first level in the real app, on an iPad and on an iPhone simulator: what the checks that
# run in a browser cannot see. It builds the app, installs it on both simulators and runs the UI test
# of ios/Check: touch, the progress kept after the app is closed, a trip to the home screen in the
# middle of a test, the device turned both ways. A screenshot of each step goes to build/ios/check/.
#
#   npm run check:ios
#
# Environment:
#   IOS_CHECK_IPAD    name of the iPad simulator    (default: iPad Pro 13-inch (M5))
#   IOS_CHECK_IPHONE  name of the iPhone simulator  (default: iPhone 18 Pro)
# Both are taken on the newest iOS runtime installed that has them.

set -euo pipefail
cd "$(dirname "$0")/.."

BUNDLE_ID=com.hteisseire.atelierdesponts
DERIVED=build/ios/DerivedData
OUT=build/ios/check

fail() {
  echo "error: $*" >&2
  exit 1
}
step() {
  printf '\n── %s\n' "$*"
}

# The simulator of that name on the newest iOS runtime that has one.
simulator() {
  xcrun simctl list devices available --json | node --input-type=module -e '
    import { readFileSync } from "node:fs";
    const { devices } = JSON.parse(readFileSync(0, "utf8"));
    const version = (runtime) => (runtime.split("SimRuntime.iOS-")[1] ?? "0").split("-").map(Number);
    const newestFirst = (a, b) => version(b)[0] - version(a)[0] || (version(b)[1] ?? 0) - (version(a)[1] ?? 0);
    const found = Object.keys(devices).sort(newestFirst).flatMap((runtime) => devices[runtime]).find((device) => device.name === process.argv[1]);
    if (found) console.log(found.udid);
  ' "$1"
}

[ "$(uname -s)" = Darwin ] || fail "this needs a Mac: the iOS simulator only exists on macOS"
command -v xcodebuild >/dev/null || fail "Xcode is not installed (xcodebuild not found)"
[ -d node_modules/@capacitor/ios ] || fail "the dependencies are not installed: run npm ci first"

ipad_name="${IOS_CHECK_IPAD:-iPad Pro 13-inch (M5)}"
iphone_name="${IOS_CHECK_IPHONE:-iPhone 18 Pro}"
ipad="$(simulator "$ipad_name")"
iphone="$(simulator "$iphone_name")"
[ -n "$ipad" ] || fail "no simulator named '$ipad_name' (xcrun simctl list devices available); name another one in IOS_CHECK_IPAD"
[ -n "$iphone" ] || fail "no simulator named '$iphone_name' (xcrun simctl list devices available); name another one in IOS_CHECK_IPHONE"

# The game opens its sound output as it starts. On a Mac whose sound service is stuck (seen on rented
# Macs, which have no sound hardware), that freezes the simulator's web view for ten seconds at every
# launch, and the canvases stay blank meanwhile: better to say so than to fail on a missing anchor.
afplay /System/Library/Sounds/Tink.aiff >/dev/null 2>&1 &
player=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do
  kill -0 "$player" 2>/dev/null || break
  sleep 0.5
done
if kill -0 "$player" 2>/dev/null; then
  kill "$player"
  fail "this Mac cannot play a sound (afplay hangs): restart its sound service with 'sudo killall coreaudiod', then run the check again"
fi

rm -rf "$OUT"
mkdir -p "$OUT"

step "Building the game and copying it into the iOS project"
npm run build
npx cap sync ios

step "Building the app for the simulator"
# Signed to run locally, which needs no Apple account: iOS refuses to draw the launch screen of an unsigned app.
xcodebuild build \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Debug \
  -destination "id=$ipad" \
  -derivedDataPath "$DERIVED" \
  >"$OUT/build.log" 2>&1 || {
  grep -E "error:|BUILD FAILED" "$OUT/build.log" >&2 || true
  fail "the app does not build: see $OUT/build.log"
}
app="$DERIVED/Build/Products/Debug-iphonesimulator/App.app"
[ -d "$app" ] || fail "the build left no app in $app"

step "Starting the simulators and installing the app: $ipad_name, $iphone_name"
for device in "$ipad" "$iphone"; do
  xcrun simctl bootstatus "$device" -b >/dev/null
  # A fresh copy: the test plays the first launch, with no progress.
  xcrun simctl terminate "$device" "$BUNDLE_ID" 2>/dev/null || true
  xcrun simctl uninstall "$device" "$BUNDLE_ID"
  xcrun simctl install "$device" "$app"
done

step "Playing the first level on both"
started="$(date +%s)"
status=0
# TEST_RUNNER_ hands the variable to the test, which runs inside the simulator and writes its screenshots there.
TEST_RUNNER_CHECK_OUTPUT="$PWD/$OUT" xcodebuild test \
  -project ios/Check/Check.xcodeproj \
  -scheme Check \
  -destination "id=$ipad" \
  -destination "id=$iphone" \
  -derivedDataPath "$DERIVED" \
  -resultBundlePath "$OUT/result.xcresult" \
  >"$OUT/test.log" 2>&1 || status=$?
grep -E "^Test case .* (passed|failed) on " "$OUT/test.log" || true

if [ "$status" != 0 ]; then
  # The test leaves the reason of a failure next to its screenshots.
  grep -H "" "$OUT"/*-echec.txt 2>/dev/null | sed "s|^$OUT/||" >&2 || true
  minutes=$(( ($(date +%s) - started) / 60 + 1 ))
  for device in "$ipad" "$iphone"; do
    if xcrun simctl spawn "$device" log show --last "${minutes}m" --predicate 'process == "com.apple.WebKit.GPU" AND eventMessage CONTAINS "RPC timeout"' 2>/dev/null | grep -q "RPC timeout"; then
      echo "note: the simulator's web view froze while opening the sound output (CoreAudio: 'RPC timeout'). The Mac's sound service is stuck: run 'sudo killall coreaudiod' while the simulators are up, then the check again." >&2
      break
    fi
  done
  fail "the check failed: the screenshots are in $OUT (…-echec.png is the screen at the failure), the full log in $OUT/test.log"
fi

echo "all good: the first level was played on $ipad_name and on $iphone_name. Screenshots:"
ls "$OUT"/*.png
