#!/bin/bash
# BSD 3-Clause License
# Copyright (c) 2026, Xnerv Wang
# All rights reserved.
#
# A diagnostic for macOS CI: the Mach ports of a plain Google Chrome renderer while test/vscode/port-leak-chrome.html
# makes an image every 50 ms, read every 30 seconds with sudo top, and the kinds of port at the start and the end (lsmp).
#   port-leak-chrome.sh <kind>[@stable|@canary] <minutes> <out dir>
# With @stable or @canary it downloads that channel's current Google Chrome instead of using the preinstalled one.
set -u
KIND=${1%@*} CHAN=$1 MIN=$2 OUT=$3
[ "$CHAN" = "$KIND" ] && CHAN="" || CHAN=${CHAN#*@}
mkdir -p "$OUT"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
if [ -n "$CHAN" ]; then
  case "$CHAN" in
    stable) URL=https://dl.google.com/chrome/mac/universal/stable/GGRO/googlechrome.dmg APP="Google Chrome" ;;
    canary) URL=https://dl.google.com/chrome/mac/universal/canary/googlechromecanary.dmg APP="Google Chrome Canary" ;;
    *) echo "unknown channel $CHAN"; exit 1 ;;
  esac
  curl -sSfL "$URL" -o /tmp/chrome.dmg || { echo "download failed: $URL"; exit 1; }
  hdiutil attach -nobrowse -quiet -mountpoint /tmp/chrome-dmg /tmp/chrome.dmg || { echo "attach failed"; exit 1; }
  cp -R "/tmp/chrome-dmg/$APP.app" /tmp/ && hdiutil detach -quiet /tmp/chrome-dmg
  CHROME="/tmp/$APP.app/Contents/MacOS/$APP"
fi
[ -x "$CHROME" ] || { echo "no Google Chrome at $CHROME"; exit 1; }
"$CHROME" --version > "$OUT/version.txt" 2>&1
sw_vers > "$OUT/os.txt" 2>&1; uname -m >> "$OUT/os.txt"
PROF=$(mktemp -d)
"$CHROME" --user-data-dir="$PROF" --no-first-run --no-default-browser-check --disable-background-timer-throttling \
  --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
  "file://$PWD/test/vscode/port-leak-chrome.html?kind=$KIND" > "$OUT/chrome.log" 2>&1 &
CPID=$!
sleep 30
renderers() { pgrep -P "$CPID" | while read -r p; do ps -o args= -p "$p" | grep -q -- '--type=renderer' && echo "$p"; done; }
ports() { sudo -n top -l 1 -pid "$1" -stats pid,ports,mem,time | tail -1; }
BUSY=$(for p in $(renderers); do echo "$(ports "$p" | awk '{print $2}' | tr -dc 0-9) $p"; done | sort -rn | head -1 | awk '{print $2}')
echo "renderers: $(renderers | tr '\n' ' '); busiest $BUSY" | tee "$OUT/driver.log"
sudo -n lsmp -p "$BUSY" > "$OUT/lsmp-start.txt" 2>&1
END=$((SECONDS + MIN * 60))
while [ $SECONDS -le $END ]; do
  for p in $(renderers); do echo "$(date -u +%FT%TZ) $(ports "$p")"; done | tee -a "$OUT/samples.txt"
  sleep 30
done
sudo -n lsmp -p "$BUSY" > "$OUT/lsmp-end.txt" 2>&1
kill "$CPID" 2>/dev/null
echo done | tee -a "$OUT/driver.log"
