#!/usr/bin/env bash
#
# Builds the iOS app and sends it to TestFlight, from any Mac with Xcode: a cloud
# machine, a CI runner, a borrowed laptop. Nothing is installed in a keychain: the
# archive is built unsigned, and Apple signs it at export time with the team's
# cloud-managed distribution certificate, through an App Store Connect API key.
#
#   npm run ios:testflight                       # build, sign, check with Apple, upload
#   npm run ios:testflight -- --no-upload        # everything but the upload: a rehearsal
#   npm run ios:testflight -- --archive-only     # no Apple account needed: proves the release build compiles
#
# Environment:
#   ASC_KEY_ID       ID of an App Store Connect API key with the Admin role (cloud signing refuses any other)
#   ASC_ISSUER_ID    the Issuer ID shown above the list of keys
#   ASC_PRIVATE_KEY  the contents of the key's AuthKey_….p8 file, as pasted or base64-encoded
#   APPLE_TEAM_ID    the team's 10-character ID (developer.apple.com, Membership details)
#   BUILD_NUMBER     optional: defaults to the UTC date and time, which only ever goes up
#   VERSION          optional: the version testers see (defaults to the project's)

set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT=ios/App/App.xcodeproj
SCHEME=App
OUT=build/ios
ARCHIVE="$OUT/App.xcarchive"
EXPORT="$OUT/export"

fail() {
  echo "error: $*" >&2
  exit 1
}
step() {
  printf '\n── %s\n' "$*"
}

archive_only=0
upload=1
for arg in "$@"; do
  case "$arg" in
    --archive-only) archive_only=1 ;;
    --no-upload) upload=0 ;;
    *) fail "unknown option: $arg (see the top of $0)" ;;
  esac
done

[ "$(uname -s)" = Darwin ] || fail "this needs a Mac: Xcode only exists on macOS"
command -v xcodebuild >/dev/null || fail "Xcode is not installed (xcodebuild not found)"
# The Xcode project takes Capacitor and its plugins from node_modules.
[ -d node_modules/@capacitor/ios ] || fail "the dependencies are not installed: run npm ci first"

BUILD_NUMBER="${BUILD_NUMBER:-$(date -u +%Y%m%d%H%M)}"
case "$BUILD_NUMBER" in
  '' | *[!0-9.]*) fail "BUILD_NUMBER must be made of digits and dots, got '$BUILD_NUMBER'" ;;
esac

if [ "$archive_only" = 0 ]; then
  : "${ASC_KEY_ID:?ASC_KEY_ID is not set: the ID of the App Store Connect API key}"
  : "${ASC_ISSUER_ID:?ASC_ISSUER_ID is not set: the Issuer ID shown above the list of keys}"
  : "${ASC_PRIVATE_KEY:?ASC_PRIVATE_KEY is not set: the contents of the AuthKey_….p8 file}"
  : "${APPLE_TEAM_ID:?APPLE_TEAM_ID is not set: the 10-character ID of the team}"

  # The key file only exists for the time of the build.
  keys="$(mktemp -d)"
  trap 'rm -rf "$keys"' EXIT
  KEY="$keys/AuthKey_${ASC_KEY_ID}.p8"
  node scripts/asc-key.ts write "$KEY"

  step "Checking the key and the app's record with App Store Connect"
  bundle_id="$(xcodebuild -project "$PROJECT" -scheme "$SCHEME" -configuration Release -showBuildSettings 2>/dev/null | awk '$1 == "PRODUCT_BUNDLE_IDENTIFIER" { print $3; exit }')"
  [ -n "$bundle_id" ] || fail "could not read the bundle identifier from $PROJECT"
  node scripts/asc-key.ts check "$KEY" "$bundle_id"
fi

step "Building the game and copying it into the iOS project"
npm run build
npx cap sync ios

step "Archiving the release build $BUILD_NUMBER, unsigned"
rm -rf "$ARCHIVE" "$EXPORT"
mkdir -p "$OUT"
xcodebuild archive \
  -project "$PROJECT" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  -derivedDataPath "$OUT/DerivedData" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  ${VERSION:+MARKETING_VERSION="$VERSION"} \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO

app="$(find "$ARCHIVE/Products/Applications" -maxdepth 1 -name '*.app' | head -1)"
[ -n "$app" ] || fail "the archive holds no app: $ARCHIVE"
plist="$app/Info.plist"
echo "archived: $(plutil -extract CFBundleIdentifier raw -o - "$plist") $(plutil -extract CFBundleShortVersionString raw -o - "$plist") ($(plutil -extract CFBundleVersion raw -o - "$plist"))"
[ -f "$app/public/index.html" ] || fail "the archived app does not contain the game (public/index.html is missing)"
# Without this key every upload waits for an answer about encryption in App Store Connect.
[ "$(plutil -extract ITSAppUsesNonExemptEncryption raw -o - "$plist" 2>/dev/null || true)" = false ] || fail "Info.plist must declare ITSAppUsesNonExemptEncryption = NO"

if [ "$archive_only" = 1 ]; then
  echo "archive only: nothing signed, nothing uploaded. The archive is in $ARCHIVE"
  exit 0
fi

step "Exporting: Apple signs the app for distribution"
# manageAppVersionAndBuildNumber is off so that the build keeps the number given above.
cat >"$OUT/ExportOptions.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>export</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>${APPLE_TEAM_ID}</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict>
</plist>
EOF
xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportPath "$EXPORT" \
  -exportOptionsPlist "$OUT/ExportOptions.plist" \
  -allowProvisioningUpdates \
  -authenticationKeyPath "$KEY" \
  -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID"

ipa="$(find "$EXPORT" -maxdepth 1 -name '*.ipa' | head -1)"
[ -n "$ipa" ] || fail "the export produced no .ipa: $(ls "$EXPORT")"
# The certificate, the profile and the entitlements actually used: the first place to look when Apple refuses a build.
plutil -p "$EXPORT/DistributionSummary.plist" 2>/dev/null || true

step "Asking Apple to validate the build"
API_PRIVATE_KEYS_DIR="$keys" xcrun altool --validate-app --type ios --file "$ipa" --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"

if [ "$upload" = 0 ]; then
  echo "rehearsal: the build passed Apple's validation and was not uploaded. It is in $ipa"
  exit 0
fi

step "Uploading to App Store Connect"
API_PRIVATE_KEYS_DIR="$keys" xcrun altool --upload-app --type ios --file "$ipa" --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
echo "uploaded: build $BUILD_NUMBER. It appears in TestFlight once Apple has processed it, usually within a quarter of an hour."
