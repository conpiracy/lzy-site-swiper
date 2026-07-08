# @lvrged/pi-recreate-site

Autonomous Pi package/harness for recreating the currently visible browser screen as a local Svelte project.

This is intentionally **not** a scraper, crawler, MCP server, or generic browser automation framework. It opens a dedicated browser, lets the user land on the screen to copy, captures browser-rendered evidence, generates a local Svelte/Vite recreation, screenshots it, compares it, and writes a short report.

## Install for Pi

From this directory:

```bash
npm install
pi install /home/corp/lvrged
```

## Usage

Pi command/package path:

```bash
pi recreate-site https://academy.unreel.ai/dashboard
```

Inside an active Pi session:

```txt
/recreate-site https://academy.unreel.ai/dashboard
```

Direct harness path:

```bash
npm run recreate-site -- https://academy.unreel.ai/dashboard
# or, after npm/global linking:
pi-recreate-site https://academy.unreel.ai/dashboard
```

For authenticated pages, use `--wait-for-auth`. The harness opens a persistent headed browser, waits indefinitely while you log in/navigate, then continues only after you return to the terminal and press Enter.

## Outputs

Default output root:

```txt
~/.pi-recreate-site/
  browser-profile/       persistent dedicated browser profile
  runs/<site>-<time>/
    captures/original.png
    captures/evidence.json
    captures/network-summary.json
    rebuild/             generated Svelte/Vite project unless --site-dir is used
    comparison/final.png
    comparison/diff.png
    REPORT.md
```

For editable work, put the generated app in its own stable folder:

```bash
pi-recreate-site https://academy.unreel.ai/dashboard \
  --site-dir /home/corp/lvrged/sites/unreel-academy-dashboard \
  --output-dir /home/corp/lvrged/runs/unreel-academy-dashboard
```

## Useful options

```bash
pi-recreate-site <url> \
  --output-dir ./runs/unreel-academy-dashboard \
  --site-dir ./sites/unreel-academy-dashboard \
  --profile-dir ~/.pi-recreate-site/browser-profile \
  --wait-for-auth \
  --max-wait-ms 600000 \
  --viewport 1440x1000
```

If `--site-dir` already exists and is non-empty, the harness refuses to overwrite it unless you pass `--force-overwrite-site`.

Smoke test without login:

```bash
npm run test:smoke
```

## Purge

Delete local profile, captures, and rebuild artifacts:

```bash
npm run purge
# or
pi-recreate-site-purge
```

## Current implementation status

Working MVP:

- persistent Chromium profile
- headed/headless Playwright capture
- no-timeout manual auth confirmation via terminal Enter
- DOM/network stability detection
- viewport screenshot
- visible text/box/image layer extraction with computed styles
- local asset download where safe/possible
- secret-ish URL/log/storage redaction
- generated Svelte/Vite project
- local screenshot capture
- pixel diff report
- purge command
- Pi slash command extension plus direct executable

Known rough edges:

- generated UI is absolute-positioned visible-screen recreation, not idiomatic component reconstruction
- backend/API behavior is frozen/mocked from visible data only
- iterative patching is currently limited to generating/comparing/reporting; future versions should let the agent edit based on `comparison/diff.png`
- exact `pi recreate-site <url>` behavior depends on Pi routing CLI args as input; `/recreate-site` and `pi-recreate-site` are the reliable entry points
