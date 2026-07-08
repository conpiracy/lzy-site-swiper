#!/usr/bin/env bash
set -euo pipefail

TARGET_URL="$1"
LABEL="$2"
OUTPUT_DIR="$3"
CHROMIUM_EXECUTABLE="${CHROMIUM_EXECUTABLE:-/home/corp/.nix-profile/bin/chromium}"

EXPERIMENT_DIR="$(cd "$(dirname "$0")" && pwd)"
LZY_REPO="/home/corp/lvrged"
BETTER_REPO="/tmp/better-site-swiper"

mkdir -p "$OUTPUT_DIR"

echo "============================================================"
echo "TARGET: $LABEL ($TARGET_URL)"
echo "============================================================"

# === lzy-site-swiper ===
echo ""
echo "--- lzy-site-swiper ---"
LZY_DIR="$OUTPUT_DIR/lzy"
rm -rf "$LZY_DIR"
mkdir -p "$LZY_DIR"

LZY_START=$(date +%s%N)
cd "$LZY_REPO"
node ./bin/recreate-site.js "$TARGET_URL" \
  --headless \
  --max-wait-ms 8000 \
  --settle-ms 1200 \
  --output-dir "$LZY_DIR/artifacts" \
  --site-dir "$LZY_DIR/site" \
  --profile-dir "$LZY_DIR/profile" \
  --force-overwrite-site \
  > "$LZY_DIR/harness.log" 2>&1
LZY_END=$(date +%s%N)
LZY_DURATION=$(( (LZY_END - LZY_START) / 1000000 ))
echo "$LZY_DURATION" > "$LZY_DIR/duration_ms.txt"
echo "Duration: ${LZY_DURATION}ms"

# Parse results
if [ -f "$LZY_DIR/artifacts/REPORT.md" ]; then
  LZY_MISMATCH=$(grep -oP 'Pixel mismatch: \K[\d.]+(?=%)' "$LZY_DIR/artifacts/REPORT.md" || echo "n/a")
  LZY_TEXT_LAYERS=$(grep -oP 'Captured \K\d+(?= text layers)' "$LZY_DIR/artifacts/REPORT.md" || echo "n/a")
  LZY_BOX_LAYERS=$(grep -oP '\d+(?= structural layers)' "$LZY_DIR/artifacts/REPORT.md" || echo "n/a")
  LZY_IMAGE_LAYERS=$(grep -oP '\d+(?= image layers)' "$LZY_DIR/artifacts/REPORT.md" || echo "n/a")
  LZY_ASSETS=$(grep -oP 'Downloaded \K\d+(?= local assets)' "$LZY_DIR/artifacts/REPORT.md" || echo "n/a")
else
  LZY_MISMATCH="no-report"
fi

echo "  mismatch: ${LZY_MISMATCH}%"
echo "  texts: ${LZY_TEXT_LAYERS} boxes: ${LZY_BOX_LAYERS} images: ${LZY_IMAGE_LAYERS} assets: ${LZY_ASSETS}"

# === better-site-swiper ===
echo ""
echo "--- better-site-swiper ---"
BETTER_DIR="$OUTPUT_DIR/better"
rm -rf "$BETTER_DIR"
mkdir -p "$BETTER_DIR"

BETTER_START=$(date +%s%N)
cd "$BETTER_REPO"

# capture
OUT_DIR="$BETTER_DIR/captures" \
PROFILE_DIR="$BETTER_DIR/profile" \
LOCAL_DIR="$BETTER_DIR/site" \
HEADLESS=1 VIEWPORT_W=1440 VIEWPORT_H=1000 CHROMIUM_EXECUTABLE="$CHROMIUM_EXECUTABLE" \
  node skills/better-site-swiper/scripts/capture.js "$TARGET_URL" \
  > "$BETTER_DIR/capture.log" 2>&1

# build local
OUT_DIR="$BETTER_DIR/captures" \
LOCAL_DIR="$BETTER_DIR/site" \
  node skills/better-site-swiper/scripts/build-local.js "$TARGET_URL" \
  > "$BETTER_DIR/build.log" 2>&1

# take final screenshot of local site
echo "Taking final screenshot..."
cd "$BETTER_REPO"
LOCAL_DIR="$BETTER_DIR/site" \
CHROMIUM_EXECUTABLE="$CHROMIUM_EXECUTABLE" \
HEADLESS=1 VIEWPORT_W=1440 VIEWPORT_H=1000 \
  node -e '
const { chromium } = require("playwright");
const path = require("path");
const http = require("http");
const fs = require("fs");

const root = path.resolve(process.env.LOCAL_DIR);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  const found = findFile(root, urlPath);
  if (!found) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "content-type": TYPES[path.extname(found)] || "application/octet-stream" });
  fs.createReadStream(found).pipe(res);
});
function findFile(base, urlPath) {
  let file = path.join(base, urlPath);
  if (fs.existsSync(file)) {
    if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (fs.existsSync(file)) return file;
  }
  const alt = path.join(base, urlPath, "index.html");
  if (fs.existsSync(alt)) return alt;
  return null;
}
server.listen(0, "127.0.0.1", async () => {
  const port = server.address().port;
  const url = "http://127.0.0.1:" + port + "/";
  const execPath = process.env.CHROMIUM_EXECUTABLE || undefined;
  const browser = await chromium.launch({ headless: true, executablePath: execPath });
  const page = await browser.newPage({ viewport: { width: parseInt(process.env.VIEWPORT_W||"1440"), height: parseInt(process.env.VIEWPORT_H||"1000") } });
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    await page.screenshot({ path: path.join(root, "screenshot-final.png"), fullPage: false });
    console.log("screenshot ok");
  } catch(e) {
    console.error("screenshot error:", e.message);
  }
  await browser.close();
  server.close();
});
' > "$BETTER_DIR/screenshot.log" 2>&1

BETTER_END=$(date +%s%N)
BETTER_DURATION=$(( (BETTER_END - BETTER_START) / 1000000 ))
echo "$BETTER_DURATION" > "$BETTER_DIR/duration_ms.txt"
echo "Duration: ${BETTER_DURATION}ms"

# Count artifacts
BETTER_PAGES=$(find "$BETTER_DIR/captures" -name "index.html" 2>/dev/null | wc -l)
BETTER_SCREENSHOT_EXISTS="no"
[ -f "$BETTER_DIR/site/screenshot-final.png" ] && BETTER_SCREENSHOT_EXISTS="yes"

# Compare using pixelmatch for better output if final screenshot exists
BETTER_MISMATCH="n/a"
if [ -f "$BETTER_DIR/site/screenshot-final.png" ]; then
  # find the original screenshot
  ORIG_DIR="$BETTER_DIR/captures"
  ORIG_SCREENSHOT=$(find "$ORIG_DIR" -name "screenshot.png" -type f 2>/dev/null | head -1)
  FINAL_SCREENSHOT="$BETTER_DIR/site/screenshot-final.png"
  if [ -n "$ORIG_SCREENSHOT" ] && [ -f "$ORIG_SCREENSHOT" ]; then
    cd "$LZY_REPO"
    node -e "
const pixelmatch = require('pixelmatch');
const { PNG } = require('pngjs');
const fs = require('fs');
const orig = PNG.sync.read(fs.readFileSync('$ORIG_SCREENSHOT'));
const fin = PNG.sync.read(fs.readFileSync('$FINAL_SCREENSHOT'));
const w = Math.min(orig.width, fin.width);
const h = Math.min(orig.height, fin.height);
const diff = new PNG({ width: w, height: h });
const m = pixelmatch(orig.data, fin.data, diff.data, w, h, { threshold: 0.1 });
const ratio = (m / (w * h) * 100).toFixed(2);
fs.writeFileSync('$BETTER_DIR/diff.png', PNG.sync.write(diff));
console.log(ratio);
" > "$BETTER_DIR/mismatch.txt" 2>&1 || echo "compare-failed" > "$BETTER_DIR/mismatch.txt"
    BETTER_MISMATCH=$(cat "$BETTER_DIR/mismatch.txt" 2>/dev/null || echo "n/a")
  fi
fi

echo "  pages: ${BETTER_PAGES}"
echo "  final-screenshot: ${BETTER_SCREENSHOT_EXISTS}"
echo "  mismatch: ${BETTER_MISMATCH}%"

# SUMMARY
echo ""
echo "============================================================"
echo "SUMMARY: $LABEL"
echo "============================================================"
printf "%-25s %-15s %-15s %-15s %-15s %-15s %-15s\n" "Tool" "Duration(ms)" "Mismatch(%)" "Text" "Boxes" "Images" "Assets"
printf "%-25s %-15s %-15s %-15s %-15s %-15s %-15s\n" "lzy-site-swiper" "${LZY_DURATION}" "${LZY_MISMATCH}" "${LZY_TEXT_LAYERS}" "${LZY_BOX_LAYERS}" "${LZY_IMAGE_LAYERS}" "${LZY_ASSETS}"
printf "%-25s %-15s %-15s %-15s %-15s %-15s %-15s\n" "better-site-swiper" "${BETTER_DURATION}" "${BETTER_MISMATCH}" "${BETTER_PAGES}" "${BETTER_PAGES}" "${BETTER_PAGES}" "n/a"

echo ""
echo "Results saved to: $OUTPUT_DIR"
