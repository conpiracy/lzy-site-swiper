# Site Swiper Evaluation — Context Summary
## 2026-07-08

---

## Repos

| Repo | URL | Branch | Latest Commit |
|---|---|---|---|
| lzy-site-swiper | `https://github.com/conpiracy/lzy-site-swiper` | main | `9c8d11b` |
| lzy.dev landing | `https://github.com/lzybums/lzy.dev-landing` | main | `377f278` |
| better-site-swiper | `https://github.com/conpiracy/better-site-swiper` | main | `35b175e` |

---

## What was built

**lzy-site-swiper** — Pi package + harness that opens a browser, captures a page screenshot + DOM evidence, and rebuilds the visible screen locally.

Two versions exist:

### v1 (`src/harness.js`)
- 1,291-line monolithic harness
- Generates a **Svelte + Vite** editable project
- Includes computed style extraction, screenshot comparison, pixel diff, report
- Output requires `npm install` (adds 3-6s per run)
- Single command: `pi-recreate-site <url>`

### v2 (`src/harness-v2.js`)
- 685-line modular harness (3 phases: capture → build → compare)
- Generates **static HTML** with inline CSS (no npm, no framework)
- Added: z-index capture, container nesting, @font-face extraction
- **Bug:** `extractEvidence()` returns empty arrays (0 containers, 0 boxes, 0 texts, 0 images) for all sites — the extraction rewrite broke it
- 11 of 12 test sites produced zero HTML
- Only buckssauce.com generated output (2.63% mismatch)

### better-site-swiper (`/tmp/better-site-swiper`)
- Pi skill + 6-script pipeline (auth, capture, crawl, assets, build-local, serve)
- 756 lines total
- Outputs static HTML mirror by rewriting origins
- Has multi-page crawling, asset mirroring
- No computed style capture, no Svelte generation

---

## Experiment Results (v1 vs better-site-swiper)

| Target | lzy-site-swiper (v1) | better-site-swiper | Notes |
|---|---|---|---|
| example.com | 0.19% | 0.00% | Static — better wins |
| lzy.dev | 2.26% | 2.57% | SvelteKit — lzy edges |
| unreel dashboard (SPA, auth) | 7.02% | 98.83% | React SPA — lzy 14× better |
| buckssauce.com | — | — | v2 only: 2.63% (v1 untested) |

better-site-swiper is 2.4-3× faster but lzy-site-swiper wins on SPA fidelity (14× better for JS-heavy dashboards because it captures computed styles, not raw HTML).

---

## Critical Issues Identified (lzy-site-swiper)

### Output Quality (v1)
1. No z-index/stacking context — elements render in source order, not visual order
2. Flex/grid layout flattened to absolute position — breaks responsive behavior
3. Text layers disconnected from their container boxes — render independently
4. Font-face declarations not captured — fonts render in fallback
5. No asset mirroring beyond `<img>` src — backgrounds, fonts, JS not downloaded

### Architecture
6. Monolithic 1,291-line file — no separation of concerns
7. No separate capture/build phases — can't rebuild without re-capturing
8. Generated Svelte requires npm install — adds 3-6s per run
9. All evidence in memory before writing — high memory, no partial output
10. No progress feedback — user can't tell if it's working or hung

### Non-Technical / Agent UX
11. "0 elements" is meaningless to a non-technical person
12. No "open in browser" after generation
13. No partial output — if capture fails, user gets nothing
14. No sanity gates — 70%+ mismatch should trigger a warning
15. No config file — every run requires 6+ CLI flags
16. No retry logic — one network blip kills the run
17. No framework detection — SPA vs static vs SSR requires different strategies
18. No portable output — HTML references live URLs, not relative assets
19. No link preservation — captured page is a static photo, not navigable
20. No summary for normal users explaining what to do with the output

### Specific Site Failures
- **jimdofree.com (70% mismatch):** JS-rendered WYSIWYG builder — captured blank shell before JS hydrated
- **wealthsimple.com:** SPA that needed longer wait time — can fail if JS is slow to load
- **Authenticated dashboards:** v1 handles them, v2 broke extraction so can't verify

---

## Test Sites File
`/home/corp/consultant/testsitesswipe.md`
```
https://buckssauce.com/
https://rajacolok.jimdofree.com/
https://www.wealthsimple.com/en-ca
https://www.datapopulator.com/
https://example.com
https://lzy.dev
https://www.datadoghq.com/
https://piccalil.li/
https://www.keboola.com/
https://caddyserver.com/
https://sqlite.org/index.html
https://www.radix-ui.com/
```

---

## Key Files

| File | Purpose |
|---|---|
| `src/harness.js` | v1 harness (working) |
| `src/harness-v2.js` | v2 harness (extraction broken) |
| `bin/recreate-site.js` | v1 CLI entry |
| `bin/recreate-site-v2.js` | v2 CLI entry |
| `extensions/recreate-site.ts` | Pi extension (slash commands) |
| `sites/experiment-v1/` | Experiment plan + v1-vs-better results |
| `sites/experiment-v1/results/` | Raw data from 3-target comparison |
| `sites/v2-tests/` | Visual test runner scripts |
| `sites/unreel-academy-dashboard/` | Generated v1 Svelte project (authenticated) |
| `sites/experiment-v1/experiment-plan.md` | Full experiment methodology |

---

## What's Deployed to lzy.dev
- Home page: `lzy.dev` — "notes, posts, and loose thoughts" with "why isaac is romani" link
- Experiment page: `lzy.dev/experiments/site-swiper-evaluation` — pushed to GitHub, **NOT deployed** (Cloudflare tokens expired)
  - Source: `src/routes/experiments/site-swiper-evaluation/+page.svelte` in lzy.dev-landing repo

---

## Deploy Blockers
- All Cloudflare API tokens in `/home/corp/lvrged/secrets/cloudflare.env` are expired
- Old working token: `oEqFv0eXtX_L3elZ2kuwyseTQh8h6XiNvdxsE9se` (also expired)
- Need fresh Cloudflare Pages token with `pages:write` scope to deploy lzy.dev

---

## Next Steps (for next session)

1. **Fix v2 `extractEvidence`** — the function returns empty arrays. Compare with v1's working extraction to find the bug
2. **Run full v1 vs v2 comparison** with fixed extraction to see if z-index/nesting improves mismatch
3. **Add the non-technical & agent UX improvements** — the list of 20 issues above
4. **Create fresh Cloudflare token** and deploy experiment page
5. **Test head-to-head** on all 12 sites from testsitesswipe.md
6. **Consider combining** v1's Svelte output with v2's static HTML speed as a dual-output mode
