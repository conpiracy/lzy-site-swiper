#!/usr/bin/env bash
set -euo pipefail

# Site Swiper Visual Test Runner
# Spawns each target in headed mode, captures, builds, then opens the result
# for manual visual inspection via chromium.

OUTPUT_BASE="/home/corp/lvrged/runs/visual-tests"
SITES_FILE="/home/corp/consultant/testsitesswipe.md"
BROWSER="${BROWSER:-chromium}"
HARNESS="/home/corp/lvrged/bin/recreate-site-v2.js"

mkdir -p "$OUTPUT_BASE"

echo "=== VISUAL TEST RUNNER ==="
echo "Will test each site from $SITES_FILE"
echo "Output dir: $OUTPUT_BASE"
echo "Browser: $BROWSER"
echo "Harness: $HARNESS"
echo ""
echo "For each site:"
echo "  1. Spawn capture (headless, fast)"
echo "  2. Generate static HTML"
echo "  3. Open result in browser for visual inspection"
echo ""

declare -a RESULTS

index=0
while IFS= read -r url; do
  [ -z "$url" ] && continue
  [[ "$url" =~ ^# ]] && continue
  
  name=$(echo "$url" | sed 's|https\?://||;s|/.*||;s|[^a-zA-Z0-9]|-|g')
  index=$((index + 1))
  outdir="$OUTPUT_BASE/$(printf '%02d' $index)-$name"
  sitedir="$OUTPUT_BASE/$(printf '%02d' $index)-$name/site"

  echo "---"
  echo "[$index] $name — $url"
  
  rm -rf "$outdir"
  
  # Run harness (headless, fast)
  node "$HARNESS" "$url" \
    --headless \
    --max-wait-ms 12000 \
    --settle-ms 1500 \
    --output-dir "$outdir" \
    --site-dir "$sitedir" \
    --force-overwrite-site \
    > "$outdir/log.txt" 2>&1 || true

  mismatch=$(grep -oP 'Visual difference: \K[\d.]+' "$outdir/log.txt" 2>/dev/null || echo "n/a")
  
  echo "  mismatch: ${mismatch}%"
  echo "  site:     file://$sitedir/index.html"
  
  # Start local server and open in browser
  site_html="$sitedir/index.html"
  if [ -f "$site_html" ]; then
    # Find port, serve with simple http server
    cd "$sitedir"
    port=$((8000 + index))
    python3 -m http.server "$port" --bind 127.0.0.1 > /dev/null 2>&1 &
    server_pid=$!
    sleep 0.5
    
    echo "  opening:  http://127.0.0.1:$port/"
    
    # Also try opening the original screenshot
    orig_screenshot="$outdir/captures/original.png"
    comparison="$outdir/comparison/diff.png"
    
    RESULTS+=("[${mismatch}%] $name → http://127.0.0.1:${port}/  [original: $orig_screenshot] [diff: $comparison]")
  else
    echo "  ✗ No HTML generated"
    RESULTS+=("[${mismatch}%] $name → FAILED - no HTML")
  fi

  echo ""
done < "$SITES_FILE"

echo ""
echo "============================================"
echo "ALL SITES PROCESSED"
echo "============================================"
echo ""
echo "Servers running at:"
for result in "${RESULTS[@]}"; do
  echo "  $result"
done
echo ""
echo "To inspect a site, open the URL in your browser."
echo "To see the original vs final comparison:"
for i in $(seq 1 $index); do
  name=$(ls "$OUTPUT_BASE/$(printf '%02d' $i)-"* 2>/dev/null | head -1 | xargs basename 2>/dev/null || echo "?")
  echo "  [$(printf '%02d' $i)] http://127.0.0.1:$((8000 + i))/"
done
echo ""
echo "To stop all servers:"
echo "  pkill -f 'python3 -m http.server 800'"
echo ""
echo "Original screenshots for reference:"
for i in $(seq 1 $index); do
  dir=$(ls -d "$OUTPUT_BASE/$(printf '%02d' $i)-"* 2>/dev/null | head -1 || echo "")
  if [ -n "$dir" ]; then
    orig="$dir/captures/original.png"
    [ -f "$orig" ] && echo "  $orig"
  fi
done
