# Site Swiper Experiment: Systematic Evaluation Plan

## Objective

Compare **lzy-site-swiper** (this repo, a package + harness) vs **better-site-swiper** (external repo, a package + skill + scripts) on architecture, output quality, and performance when recreating the same target website from browser capture.

Both tools aim at the same problem: let a user log into a website in a headed browser, then automatically capture and rebuild the visible screen locally. Their approaches differ significantly.

## Hypotheses

1. **Architectural complexity**: lzy-site-swiper is a single self-contained harness script; better-site-swiper is a modular pipeline of 6 scripts + a skill. lzy-site-swiper should have less code and fewer moving parts.
2. **Output fidelity**: For a single-page capture (the visible viewport), lzy-site-swiper's Svelte-generated recreation should be closer to the original screenshot than better-site-swiper's static-HTML rewrite, because lzy-site-swiper captures computed styles and reconstructs the layout in Svelte rather than just rewriting HTML.
3. **Performance**: lzy-site-swiper should be faster for single-page capture because it does everything in one pass. better-site-swiper should be slower per page but scale better for multi-page crawl because it separates concerns.
4. **Output artifact size**: better-site-swiper's static HTML mirror preserves more raw page content; lzy-site-swiper's Svelte recreation is smaller but is a reconstructed approximation.

## Metrics

### Architecture metrics
- **Total lines of code** (excluding node_modules, generated files)
- **Number of entry points / scripts** a user must invoke
- **Number of abstraction layers** (harness scripts, utilities, config files)
- **Dependency depth** (package.json dependency count)
- **Configuration surface** (number of environment variables or CLI flags)

### Performance metrics
- **Cold start time** (npm install from scratch)
- **Capture time** (page load -> screenshot -> evidence collected)
- **Build time** (generate local project from captured data)
- **Total end-to-end time**: headless capture + build + screenshot
- **Peak memory** during capture (RSS)

### Output quality metrics
- **Pixel mismatch ratio** (original screenshot vs final recreation screenshot)
- **Text layer count** preserved from original
- **Structural box count** preserved
- **Image asset count** successfully mirrored
- **Asset download success rate** (% of candidate assets successfully mirrored)
- **HTML size** of output (raw rendered HTML vs generated Svelte project size)
- **Navigable routes** preserved (for multi-page)

### Fidelity metrics (subjective but documented)
- Visible layout structure: same grid/positioning?
- Typography: fonts matched?
- Colors: background/text/accents matched?
- Interactive elements: rendered as static approximations?
- Responsive basics: viewport preserved?

## Test targets

1. **example.com** (static, no auth) — baseline
2. **https://academy.unreel.ai/dashboard** (authenticated, SPA) — real-world logged-in target
3. **lzy.dev** (custom SvelteKit, known structure) — known control

## Controlled variables per test

- Same target URL
- Same viewport: 1440x1000
- Same device scale factor: 1
- Same Playwright version (same node_modules)
- Same headless mode
- Same machine (NixOS, same hardware)
- Same browser binary (Nix chromium)
- Same persistent profile (for authenticated tests)
- Same wait/settle timings (2s settle after signal)
- Fresh capture for each run (no cache bleed)
