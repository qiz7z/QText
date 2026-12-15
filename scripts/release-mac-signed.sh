#!/usr/bin/env bash
# Build the macOS release on the Mac mini, signed with the Developer ID
# certificate and notarized by Apple, so a downloaded QText opens with a
# double-click (no Gatekeeper block, no `xattr -dr com.apple.quarantine`).
#
#   scripts/release-mac-signed.sh v0.14.7            # build + sign + notarize + verify
#   scripts/release-mac-signed.sh v0.14.7 --upload   # … then replace the mac assets of that
#                                                     # GitHub release and its SHA256SUMS.txt
#
# CI (release.yml) builds Windows / Linux only; the mac assets come from here.
# Signing material lives only on the mini (never in the repo, CI or another device):
#   ~/.qtext-signing/developer-id.p12   Developer ID Application + G2 intermediate
#   keychain item `qtext-developer-id-p12` (account qtext)   its password
#   ~/.appstoreconnect/private_keys/AuthKey_2VPQ572JAB.p8        notarization (team API key)
# electron-builder imports the p12 into a temporary keychain and deletes it after signing.
# The dmg itself stays unsigned (electron-builder's default): the app inside is
# notarized and stapled, which is what Gatekeeper checks when it is opened.
set -euo pipefail

TAG=${1:?usage: release-mac-signed.sh vX.Y.Z [--upload]}
UPLOAD=${2:-}
REPO="${QTEXT_RELEASE_REPO:-${GITHUB_REPOSITORY:?Set QTEXT_RELEASE_REPO to the QText owner/repo}}"
SIGN_DIR=${QTEXT_SIGNING_DIR:-$HOME/.qtext-signing}
P12=$SIGN_DIR/developer-id.p12
API_KEY_ID=2VPQ572JAB
API_ISSUER=7a6de07d-413b-4db7-b58d-ba893d35ede0
API_KEY=$HOME/.appstoreconnect/private_keys/AuthKey_${API_KEY_ID}.p8
IDENTITY='Developer ID Application: tingyi yang (45S88DN7A8)'
TEAM=45S88DN7A8
OUT=${QTEXT_MAC_RELEASE_OUT:-$HOME/hm-mac-release/$TAG}

[ "$(uname)" = Darwin ] || { echo "macOS only"; exit 1; }
[ -f "$P12" ] || { echo "missing $P12"; exit 1; }
[ -f "$API_KEY" ] || { echo "missing $API_KEY"; exit 1; }
VERSION=${TAG#v}

REPO_ROOT=$(git rev-parse --show-toplevel)
WORK=$(mktemp -d "${TMPDIR:-/tmp}/qtext-mac-$VERSION-XXXXXX")
cleanup() { git -C "$REPO_ROOT" worktree remove --force "$WORK/src" 2>/dev/null || true; rm -rf "$WORK"; }
trap cleanup EXIT

echo "== source: $TAG (clean worktree)"
git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/$TAG" >/dev/null || git -C "$REPO_ROOT" fetch origin "refs/tags/$TAG:refs/tags/$TAG"
git -C "$REPO_ROOT" worktree add --detach "$WORK/src" "$TAG" >/dev/null
cd "$WORK/src"
[ "$(node -p "require('./package.json').version")" = "$VERSION" ] || { echo "package.json version != $VERSION"; exit 1; }

echo "== npm ci + build"
npm ci --no-audit --no-fund >/dev/null
npm run build >/dev/null

echo "== package, sign, notarize (arm64 + x64)"
CSC_KEY_PASSWORD=$(security find-generic-password -a qtext -s qtext-developer-id-p12 -w)
export CSC_KEY_PASSWORD CSC_LINK=$P12
export APPLE_API_KEY=$API_KEY APPLE_API_KEY_ID=$API_KEY_ID APPLE_API_ISSUER=$API_ISSUER
export USE_HARD_LINKS=false
npx electron-builder --mac --publish never
unset CSC_KEY_PASSWORD

echo "== verify"
fail=0
check() { if "$@"; then :; else echo "FAILED: $*"; fail=1; fi; }
for app in dist/mac*/QText.app; do
  echo "-- $app"
  check codesign --verify --deep --strict --verbose=1 "$app"
  # Read the output first: `codesign … | grep -q` under pipefail fails
  # whenever grep exits on its match before codesign has finished writing
  # (SIGPIPE) — v0.14.8's first run reported a signed, notarized app as failed.
  info=$(codesign -dv --verbose=2 "$app" 2>&1)
  grep -E '^(Authority|TeamIdentifier|Runtime Version|Timestamp)=|^CodeDirectory' <<<"$info" || true
  grep -qF "TeamIdentifier=$TEAM" <<<"$info" || { echo "FAILED: team id"; fail=1; }
  grep -qF 'flags=0x10000(runtime)' <<<"$info" || { echo "FAILED: hardened runtime"; fail=1; }
  check xcrun stapler validate "$app"
  check spctl --assess --type execute --verbose=4 "$app"
done
# What a user gets: a quarantined download, mounted, the app inside assessed.
for dmg in dist/*.dmg; do
  echo "-- $dmg (as a downloaded file)"
  cp "$dmg" "$WORK/q.dmg"
  xattr -w com.apple.quarantine "0081;$(printf %x "$(date +%s)");Safari;" "$WORK/q.dmg"
  mnt=$(hdiutil attach -nobrowse -readonly "$WORK/q.dmg" | awk -F'\t' '/\/Volumes\//{print $NF}')
  check spctl --assess --type execute --verbose=4 "$mnt/QText.app"
  check xcrun stapler validate "$mnt/QText.app"
  hdiutil detach "$mnt" -quiet
  rm -f "$WORK/q.dmg"
done
for zip in dist/*-mac.zip; do
  echo "-- $zip (as a downloaded file)"
  rm -rf "$WORK/z" && mkdir "$WORK/z"
  ditto -x -k "$zip" "$WORK/z"
  xattr -w -r com.apple.quarantine "0081;$(printf %x "$(date +%s)");Safari;" "$WORK/z/QText.app"
  check spctl --assess --type execute --verbose=4 "$WORK/z/QText.app"
  check xcrun stapler validate "$WORK/z/QText.app"
done
[ "$fail" = 0 ] || { echo "verification failed; nothing copied or uploaded"; exit 1; }

mkdir -p "$OUT"
FILES=(QText-$VERSION.dmg QText-$VERSION.dmg.blockmap QText-$VERSION-arm64.dmg QText-$VERSION-arm64.dmg.blockmap
       QText-$VERSION-mac.zip QText-$VERSION-mac.zip.blockmap QText-$VERSION-arm64-mac.zip QText-$VERSION-arm64-mac.zip.blockmap
       latest-mac.yml)
for f in "${FILES[@]}"; do cp "dist/$f" "$OUT/"; done
(cd "$OUT" && shasum -a 256 QText-$VERSION*.dmg QText-$VERSION*-mac.zip)
echo "== signed + notarized: $OUT"

[ "$UPLOAD" = --upload ] || exit 0

echo "== upload to $TAG (replacing the mac assets)"
cd "$OUT"
gh release upload "$TAG" "${FILES[@]}" --clobber -R "$REPO"
# SHA256SUMS.txt: replace the mac lines, keep every other platform's line.
gh release download "$TAG" -p SHA256SUMS.txt -D "$WORK/sums" -R "$REPO" 2>/dev/null || mkdir -p "$WORK/sums"
touch "$WORK/sums/SHA256SUMS.txt"
{ grep -v -E "  QText-$VERSION(-arm64)?(\\.dmg|-mac\\.zip)\$" "$WORK/sums/SHA256SUMS.txt" || true
  shasum -a 256 QText-$VERSION.dmg QText-$VERSION-arm64.dmg QText-$VERSION-mac.zip QText-$VERSION-arm64-mac.zip; } > SHA256SUMS.txt
gh release upload "$TAG" SHA256SUMS.txt --clobber -R "$REPO"
# The updater trusts GitHub's asset digest first: check it matches the local bytes.
for f in QText-$VERSION.dmg QText-$VERSION-arm64.dmg QText-$VERSION-mac.zip QText-$VERSION-arm64-mac.zip; do
  remote=$(gh release view "$TAG" -R "$REPO" --json assets --jq ".assets[] | select(.name==\"$f\") | .digest")
  [ "$remote" = "sha256:$(shasum -a 256 "$f" | cut -d' ' -f1)" ] && echo "ok  $f" || { echo "DIGEST MISMATCH $f"; exit 1; }
done
echo "== uploaded"
