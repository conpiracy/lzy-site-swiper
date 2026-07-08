# lzy.dev / lvrged.dev Restructure Plan

Last updated: 2026-07-08

## Target split

- `lzy.dev` — personal site.
- `lvrged.dev` — business site.

## Current status

- `lzy.dev` now serves the requested minimal personal page from `lzybums/lzy.dev-landing`.
- `lvrged.dev` root/www are still effectively parked/broken.
- Business app already exists at `sdr.lvrged.dev`.
- Remaining mismatch: the business root site still needs to be built/deployed to `lvrged.dev`.

## Recommended path

### Phase 1 — stabilize sources

1. Treat `/home/corp/Dev/lzy.dev-landing` as source of truth for the live personal `lzy.dev` site.
2. Pick one business landing source:
   - recover/adapt the previous business copy from `/home/corp/Dev/lzy.dev-landing` Git history; or
   - platform-specific: use `/home/corp/Dev/lvrged-monorepo/apps/landing`.
3. Keep `/home/corp/Dev/fidelaiplatform` as the `sdr.lvrged.dev` app, not the root marketing site.

### Phase 2 — move deployment to Alchemy v2

1. Create an IaC-focused project or normalize `/home/corp/writing` if keeping it.
2. Define two `Cloudflare.StaticSite` resources:
   - `PersonalSite` => `lzy.dev`, `www.lzy.dev`
   - `BusinessSite` => `lvrged.dev`, `www.lvrged.dev`
3. Use `/home/corp/lvrged/secrets/cloudflare.env` via `--env-file`.
4. Use `alchemy plan` and `deploy --dry-run` before any real deployment.
5. Use `--adopt` only when intentionally importing existing Workers/domains into Alchemy state.

### Phase 3 — DNS cutover

1. `lzy.dev`
   - currently updated via Cloudflare Pages (`lzy-dev-landing.pages.dev`).
   - future desired state: adopt/recreate the personal site as an Alchemy-managed `Cloudflare.StaticSite`.
   - fix `www.lzy.dev` Vercel 404 by pointing it to the personal site or redirecting to root.
2. `lvrged.dev`
   - remove/replace Namecheap parking root A record.
   - remove/replace `www` parking CNAME.
   - attach root/www to the business site deployment.
3. Preserve existing subdomains unless deliberately migrating:
   - `sdr.lvrged.dev`
   - `ctx.lvrged.dev`
   - `shawn.lvrged.dev`
   - `fidelgpt.lvrged.dev`
   - `boris.lzy.dev`
   - `medvi.lzy.dev`
4. Preserve mail-related MX/TXT/CAA records unless reviewed.

### Phase 4 — cleanup

1. Rotate/remove hardcoded Cloudflare DNS token from old docs.
2. Fix remaining `lzy.dev-landing` workflow drift:
   - CI targets `master`; repo branch and Cloudflare Pages production branch are `main`.
3. Clarify git repo boundaries. `/home/corp` is a git root; do not accidentally commit home-directory artifacts.
4. Decide whether `/home/corp/writing` is kept, moved, or deleted. Its current git remote is suspicious for lvrged work.

## Suggested final repo layout

```text
site-iac/
  alchemy.run.ts
  package.json
  sites/
    personal/      # lzy.dev
    business/      # lvrged.dev
  src/
    workers/       # shared static asset passthrough workers if needed
```

Alternative: keep separate app repos and have IaC point `cwd` to those clones, but this is more fragile for reproducible deployments.

## Decision needed

Choose business landing source:

- **Option A:** recover the previous `lzy.dev` business landing from Git history and adapt it to `lvrged.dev`.
- **Option B:** use LVRGED SDR landing for `lvrged.dev`.

Option A is fastest if the “programmable task environments” positioning is the actual business positioning.
