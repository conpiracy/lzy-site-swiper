#!/usr/bin/env bash
set -euo pipefail

EXPERIMENT_DIR="$(cd "$(dirname "$0")" && pwd)"
OUTPUT_DIR="$EXPERIMENT_DIR/results"
LZY_REPO="/home/corp/lvrged"
BETTER_REPO="/tmp/better-site-swiper"

mkdir -p "$OUTPUT_DIR"
echo "Experiment output: $OUTPUT_DIR"

# Target 1: example.com (static baseline)
echo ""
echo "============================================================"
echo "TARGET: example.com"
echo "============================================================"

# ---- lzy-site-swiper ----
echo ""
echo "--- lzy-site-swiper ---"
rm -rf "$OUTPUT_DIR/lzy-example"
mkdir -p "$OUTPUT_DIR/lzy-example"
LZY_START=$(date +%s%N)
cd "$LZY_REPO"
node ./bin/recreate-site.js https://example.com \
  --headless \
  --max-wait-ms 8000 \
  --settle-ms 1200 \
  --output-dir "$OUTPUT_DIR/lzy-example/run" \
  --site-dir "$OUTPUT_DIR/lzy-example/site" \
  --profile-dir "$OUTPUT_DIR/lzy-example/profile" \
  --force-overwrite-site \
  > "$OUTPUT_DIR/lzy-example/harness.log" 2>&1
LZY_END=$(date +%s%N)
LZY_DURATION=$(( (LZY_END - LZY_START) / 1000000 ))
echo "Duration: ${LZY_DURATION}ms"
echo "$LZY_DURATION" > "$OUTPUT_DIR/lzy-example/duration_ms.txt"

# ---- better-site-swiper ----
echo ""
echo "--- better-site-swiper ---"
rm -rf "$OUTPUT_DIR/better-example"
mkdir -p "$OUTPUT_DIR/better-example"
cd "$BETTER_REPO"
BETTER_START=$(date +%s%N)

# Step 1: capture
TARGET_URL="https://example.com" \
PROFILE_DIR="$OUTPUT_DIR/better-example/profile" \
OUT_DIR="$OUTPUT_DIR/better-example/captures" \
LOCAL_DIR="$OUTPUT_DIR/better-example/site" \
HEADLESS=1 \
VIEWPORT_W=1440 \
VIEWPORT_H=1000 \
node skills/better-site-swiper/scripts/capture.js \
  > "$OUTPUT_DIR/better-example/capture.log" 2>&1

# Step 2: build local replica
TARGET_URL="https://example.com" \
OUT_DIR="$OUTPUT_DIR/better-example/captures" \
LOCAL_DIR="$OUTPUT_DIR/better-example/site" \
node skills/better-site-swiper/scripts/build-local.js \
  > "$OUTPUT_DIR/better-example/build.log" 2>&1

# Step 3: Take screenshot of the local site
cat > "$OUTPUT_DIR/better-example/screenshot-local.mjs" << 'SCEOF'
import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteDir = process.env.SITE_DIR;
import { createServer } from 'net';

function getPort() {
  return new Promise((res) => {
    const s = require('net').createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
    s.on('error', () => res(0));
  });
}

import { spawn } from 'child_process';
import { createServer as createHttpServer } from 'http';

const root = path.resolve(siteDir);
if (!require('fs').existsSync(root)) { console.error('Site dir missing'); process.exit(1); }

const server = require('http').createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  let file = path.join(root, urlPath);
  if (require('fs').existsSync(file) && require('fs').statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!require('fs').existsSync(file)) {
    const alt = path.join(root, urlPath, 'index.html');
    if (require('fs').existsSync(alt)) file = alt;
  }
  if (!require('fs').existsSync(file)) {
    res.writeHead(404); return res.end('not found');
  }
  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  require('fs').createReadStream(file).pipe(res);
});
server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  await page.screenshot({ path: path.join(siteDir, 'screenshot-final.png'), fullPage: false });
  console.log(`screenshot: ${siteDir}/screenshot-final.png`);
  await browser.close();
  server.close();
});
SCEOF

SITE_DIR="$OUTPUT_DIR/better-example/site" \
CHROMIUM_EXECUTABLE="$(/home/corp/lvrged/bin/recreate-site.js --help >/dev/null 2>&1; echo '')" \
node "$OUTPUT_DIR/better-example/screenshot-local.mjs" \
  > "$OUTPUT_DIR/better-example/screenshot.log" 2>&1 || true

BETTER_END=$(date +%s%N)
BETTER_DURATION=$(( (BETTER_END - BETTER_START) / 1000000 ))
echo "Duration: ${BETTER_DURATION}ms"
echo "$BETTER_DURATION" > "$OUTPUT_DIR/better-example/duration_ms.txt"

echo ""
echo "============================================================"
echo "Target 1 complete. Results in $OUTPUT_DIR"
echo "============================================================"

# Compare results
echo ""
echo "--- Comparison ---"
echo "lzy-site-swiper duration: $(cat $OUTPUT_DIR/lzy-example/duration_ms.txt)ms"
echo "better-site-swiper duration: $(cat $OUTPUT_DIR/better-example/duration_ms.txt)ms"
if [ -f "$OUTPUT_DIR/lzy-example/run/REPORT.md" ]; then
  grep "mismatch" "$OUTPUT_DIR/lzy-example/run/REPORT.md" || true
fi
