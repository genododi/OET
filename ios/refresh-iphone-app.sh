#!/bin/zsh
# Installs the OET Study iPhone app when its native source (this ios/ folder) changes.
#
# The iPhone app is independent of the Mac app: it loads the published website
# (GitHub Pages, built from GitHub main), so study content updates by itself and
# Mac app releases never trigger or block it. This job only reinstalls the native
# shell after a commit changes ios/, building from the committed source on GitHub
# main, never from uncommitted edits.
#
# It does not renew the 7-day free signing; com.mahmoudsami.apprenew does that
# (run `oet-resign` to renew by hand).
#   refresh-iphone-app.sh           install if ios/ changed since the last install
#   refresh-iphone-app.sh --force   install the current committed source now
# Log: ~/Library/Logs/oet-study-iphone-refresh.log
set -u
REPO="${0:A:h:h}"
DEVICE="00008120-000A1C9101E2201E"   # iPhone 15
TEAM="ZFD95YQMCQ"
export DEVELOPER_DIR="${OET_XCODE:-/Volumes/GENODODI/Xcode.app/Contents/Developer}"
STATE_DIR="$HOME/Library/Application Support/OET Study/iphone"
STATE="$STATE_DIR/installed-ios-tree"
CACHE="$HOME/Library/Caches/oet-study-iphone-build"
stamp() { date '+%Y-%m-%d %H:%M:%S'; }
mkdir -p "$STATE_DIR" "$CACHE"

# Build only what GitHub main holds: fetch it and read its ios/ tree.
git -C "$REPO" fetch --quiet origin main 2>/dev/null || echo "$(stamp) note: GitHub not reachable; using the last fetched main"
TREE="$(git -C "$REPO" rev-parse --verify --quiet origin/main:ios)" || { echo "$(stamp) skipped: GitHub main has no ios/ folder yet"; exit 0; }
if [[ "${1:-}" != --force && -r "$STATE" && "$(<"$STATE")" == "$TREE" ]]; then exit 0; fi

# The renewal job briefly moves the signing profile aside; do not build meanwhile.
RENEW_LOCK="$HOME/Library/Application Support/AppRenew/lock"
if [[ -r "$RENEW_LOCK/pid" ]] && kill -0 "$(<"$RENEW_LOCK/pid")" 2>/dev/null; then
  echo "$(stamp) waiting: the app renewal job is running"; exit 0
fi
if [[ ! -x "$DEVELOPER_DIR/usr/bin/xcodebuild" ]]; then echo "$(stamp) waiting: GENODODI (Xcode) is not connected"; exit 0; fi
if ! xcrun devicectl list devices 2>/dev/null | grep -E -q "$DEVICE.*(available|connected)"; then
  echo "$(stamp) waiting: iPhone is not reachable (same Wi-Fi or cable needed)"; exit 0
fi

SRC="$CACHE/source"; rm -rf "$SRC"; mkdir -p "$SRC"
git -C "$REPO" archive "$TREE" | tar -x -C "$SRC" || { echo "$(stamp) FAILED to export ios/ from GitHub main"; exit 1; }
echo "$(stamp) building ios/ ${TREE[1,12]}"
if ! xcodebuild -project "$SRC/OETStudy.xcodeproj" -scheme OETStudy -configuration Release \
    -destination "generic/platform=iOS" -derivedDataPath "$CACHE/dd" \
    -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
    DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic CURRENT_PROJECT_VERSION="$(date +%Y%m%d%H%M)" \
    build > "$CACHE/build.log" 2>&1; then
  if [[ ! -d "$DEVELOPER_DIR" ]]; then echo "$(stamp) stopped: GENODODI disconnected during the build"; exit 0; fi
  if grep -q "No Accounts" "$CACHE/build.log"; then echo "$(stamp) FAILED: no Apple account in Xcode (Xcode > Settings > Accounts)"; exit 1; fi
  echo "$(stamp) FAILED to build/sign; see $CACHE/build.log"; grep -E "error:" "$CACHE/build.log" | head -5; exit 1
fi

APP="$CACHE/dd/Build/Products/Release-iphoneos/OETStudy.app"
EXPIRES="$(security cms -D -i "$APP/embedded.mobileprovision" 2>/dev/null | plutil -extract ExpirationDate raw -o - - 2>/dev/null)"
# A sleeping iPhone can be listed as available yet refuse the connection, so retry.
for attempt in 1 2 3 4; do
  if xcrun devicectl device install app --device "$DEVICE" "$APP" > "$CACHE/install.log" 2>&1; then
    print -r -- "$TREE" > "$STATE"
    echo "$(stamp) installed ios/ ${TREE[1,12]}: signed until ${EXPIRES:-unknown} (UTC)"; exit 0
  fi
  (( attempt < 4 )) && sleep 60
done
echo "$(stamp) waiting: built and signed, but the iPhone refused the install (asleep or off the network)"; tail -3 "$CACHE/install.log"; exit 0
