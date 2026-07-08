#!/usr/bin/env bash
# Reads test sites, spawns each capture, and opens results for visual inspection.
set -euo pipefail

OUTDIR="$HOME/lvrged/v2-visuals"
SITES_FILE="$HOME/consultant/testsitesswipe.md"
BROWSER="$HOME/.nix-profile/bin/chromium"
HARNESS="$HOME/lvrged/bin/recreate-site-v2.js"

mkdir -p "$OUTDIR"
rm -rf "$OUTDIR"/*
pkill -f 'python3 -m http.server 800' 2>/dev/null || true

echo "⏳ starting captures..."
declare -a SITES

i=0
while IFS= read -r url; do
  [[ -z "$url" || "$url" =~ ^# ]] && continue
  i=$((i+1))
  name=$(echo "$url" | sed 's|https\?://||;s|/.*||;s|[^a-zA-Z0-9]|-|g')
  dir="$OUTDIR/$(printf '%02d' $i)-$name"
  mkdir -p "$dir"
  
  echo "▶ [$i] $url"
  node "$HARNESS" "$url" --headless --max-wait-ms 12000 --settle-ms 1500 \
    --output-dir "$dir" --site-dir "$dir/site" --force-overwrite-site \
    > "$dir/log.txt" 2>&1 &
  
  SITES+=("$dir|$i|$name|$url")
done < "$SITES_FILE"
wait

echo ""
for entry in "${SITES[@]}"; do
  IFS='|' read -r dir idx name url <<< "$entry"
  mismatch=$(grep -oP '[\d.]+(?=%|$)' <<< "$(grep 'Visual difference' "$dir/log.txt" 2>/dev/null || echo '?%')" || echo "?")

  site_html="$dir/site/index.html"
  orig_png="$dir/captures/original.png"
  diff_png="$dir/comparison/diff.png"

  if [ -f "$site_html" ]; then
    port=$((8000 + idx))
    cd "$dir/site"
    python3 -m http.server "$port" --bind 127.0.0.1 > /dev/null 2>&1 &
    echo "✓ [$idx] $name  mismatch=${mismatch}%  → http://127.0.0.1:${port}/  [original: $orig_png]"
  else
    echo "✗ [$idx] $name  mismatch=${mismatch}%  (no HTML generated)"
  fi
done

# open everything in the browser
echo ""
echo "🌐 opening all sites in chromium..."
sleep 0.3
for entry in "${SITES[@]}"; do
  IFS='|' read -r dir idx name url <<< "$entry"
  if [ -f "$dir/site/index.html" ]; then
    "$BROWSER" --new-window "http://127.0.0.1:$((8000 + idx))/" &>/dev/null &
  fi
done

echo "🔍 original screenshots (reference):"
for entry in "${SITES[@]}"; do
  IFS='|' read -r dir idx name url <<< "$entry"
  orig="$dir/captures/original.png"
  diff="$dir/comparison/diff.png"
  if [ -f "$orig" ]; then
    echo "  [$idx] $name  orig: $orig  diff: $diff"
    "$BROWSER" "$orig" &>/dev/null &
  fi
done

echo ""
echo "done. ctrl+c the terminal when you're done reviewing."
echo "to kill servers: pkill -f 'python3 -m http.server 800'"
wait
