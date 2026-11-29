#!/bin/bash
# BSD 3-Clause License
# Copyright (c) 2026, Xnerv Wang
# All rights reserved.
#
# A diagnostic for macOS CI: the Mach ports of a plain Google Chrome renderer while test/vscode/port-leak-chrome.html
# makes an image every 50 ms, read every 30 seconds with sudo top, and the kinds of port at the start and the end (lsmp).
#   port-leak-chrome.sh <kind> <minutes> <out dir>
set -u
KIND=$1 MIN=$2 OUT=$3
mkdir -p "$OUT"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
[ -x "$CHROME" ] || { echo "no Google Chrome at $CHROME"; exit 1; }
"$CHROME" --version > "$OUT/version.txt" 2>&1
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
