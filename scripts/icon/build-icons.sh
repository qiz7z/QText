#!/bin/zsh
# Regenerates every desktop, mobile, website, and guide icon from the QText SVG.
# Needs the project dependencies installed.
#   scripts/icon/build-icons.sh            write into the repo
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
cd "$REPO"
npm run icons:build
