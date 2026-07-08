# Website recreation report

Source URL: https://lzy.dev/
Captured title: lzy.dev
Started: 2026-07-08T02:04:35.832Z
Finished: 2026-07-08T02:04:46.510Z
Stable detection: dom-and-network-stable (stable, waited 3s)

## Outputs

- Rebuilt project: `/home/corp/lvrged/sites/experiment-v1/results/lzy-dev/lzy/site`
- Original screenshot: `/home/corp/lvrged/sites/experiment-v1/results/lzy-dev/lzy/artifacts/captures/original.png`
- Final screenshot: `/home/corp/lvrged/sites/experiment-v1/results/lzy-dev/lzy/artifacts/comparison/final.png`
- Diff screenshot: `/home/corp/lvrged/sites/experiment-v1/results/lzy-dev/lzy/artifacts/comparison/diff.png`

## Run rebuilt project

```bash
cd /home/corp/lvrged/sites/experiment-v1/results/lzy-dev/lzy/site
npm install
npm run dev
```

## What worked

- Captured 10 text layers, 9 structural layers, and 0 image layers from the visible viewport.
- Downloaded 0 local assets where the browser session allowed it.
- Generated a local Svelte/Vite project from visible DOM, computed styles, and downloaded assets.
- Ran the generated project locally and captured a final screenshot.

## Visual comparison

Pixel mismatch: 2.26% (32588/1440000).

## Guessed / imperfect

- This MVP recreates the visible screen with absolute-positioned Svelte layers. It does not reconstruct original framework internals.
- Dynamic backend behavior is not implemented; visible data is frozen from capture time.
- Authenticated API bodies, cookies, and headers are intentionally not exported.
- Some remote assets may be missing if they were blocked, too large, or required sensitive request state.
- The patch loop is currently heuristic; future versions should let the agent inspect the diff and edit the generated Svelte/CSS automatically.

## Purge

Delete browser profile, captures, and rebuild artifacts:

```bash
pi-recreate-site-purge /home/corp/lvrged/sites/experiment-v1/results/lzy-dev/lzy/artifacts
```

## Safety

Raw captures stay local. Cookies, auth headers, bearer tokens, session IDs, passwords, and API keys are not printed into this report.