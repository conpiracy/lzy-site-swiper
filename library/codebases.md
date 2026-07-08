# Codebase Inventory

Last updated: 2026-07-08

## Current domain intent

- `lzy.dev` => personal site.
- `lvrged.dev` => business site.

## What is live now

### `lzy.dev`

- Live root: `https://lzy.dev` now returns a minimal white personal site with a centered document grid and blog index.
- First home/blog link: `why isaac is romani` -> Rick Astley YouTube URL.
- DNS: `lzy.dev` CNAME -> `lzy-dev-landing.pages.dev`, proxied by Cloudflare.
- GitHub repo: `lzybums/lzy.dev-landing`.
- Local clone: `/home/corp/Dev/lzy.dev-landing`.
- Latest source commit pushed: `e78e5a2` (`Make lzy.dev personal document-grid site`).
- Deployed to Cloudflare Pages via Wrangler ad-hoc deploy on 2026-07-08; Cloudflare Pages production branch is `main`.
- Stack: SvelteKit 2, Svelte 5, Tailwind 4, `@sveltejs/adapter-cloudflare`.
- Key files:
  - `/home/corp/Dev/lzy.dev-landing/package.json`
  - `/home/corp/Dev/lzy.dev-landing/svelte.config.js`
  - `/home/corp/Dev/lzy.dev-landing/src/routes/+page.svelte`
  - `/home/corp/Dev/lzy.dev-landing/static/lzy-mark.svg`
- Fixed: repo `AGENTS.md` now says Cloudflare adapter and describes the personal document-grid site.
- Current issue: GitHub Actions workflow targets `master`, but clone and Cloudflare Pages production branch are `main`.

### `www.lzy.dev`

- DNS has proxied A records to Vercel-ish IPs.
- Live request returns Vercel `DEPLOYMENT_NOT_FOUND` 404.
- Fix during restructure: point `www.lzy.dev` to the same personal site as root, or redirect to root.

### `lvrged.dev` / `www.lvrged.dev`

- DNS currently points root to Namecheap parking IP and `www` to `parkingpage.namecheap.com`, both proxied.
- Live root/www are not usable for the business site; `www.lvrged.dev` returned Cloudflare 525 during probing.
- Fix during restructure: replace parking records with the business landing deployment.

### `sdr.lvrged.dev`

- Live app returns 200.
- DNS: `sdr.lvrged.dev` CNAME -> `fidelaiplatform.pages.dev`, proxied.
- Local codebase: `/home/corp/Dev/fidelaiplatform`.
- GitHub repo from repo docs: `conpiracy/fidelaiplatform`.
- Stack: Vite React + Convex backend + Cloudflare Pages frontend.
- Important config:
  - `/home/corp/Dev/fidelaiplatform/deploy.config.yaml`
  - `/home/corp/Dev/fidelaiplatform/agents/cloudflare.md`

## Business landing candidates

### Candidate A: recover previous business landing from Git history and move it to `lvrged.dev`

- Source: previous `/home/corp/Dev/lzy.dev-landing` commit before `e78e5a2`.
- Why: the old copy was business positioning (“Programmable task environments / Transform. Tailor. Harness.”), not personal.
- Work: restore/adapt that previous business page in a new business-site source, rename branding/copy to `lvrged.dev`, and wire Alchemy deploy to `lvrged.dev` + `www.lvrged.dev`.

### Candidate B: use existing LVRGED platform landing

- Source: `/home/corp/Dev/lvrged-monorepo/apps/landing`.
- GitHub repo: `conpiracy/dev-projects`.
- Stack: Next app in a monorepo.
- Current copy: “LVRGED PLATFORM / SDR OPERATING SYSTEM”.
- Related docs app: `/home/corp/Dev/lvrged-monorepo/apps/docs` for `docs.lvrged.dev`.

### Candidate C: use `/home/corp/writing`

- Source: `/home/corp/writing`.
- Stack: SvelteKit + Alchemy v2 beta.
- Current `alchemy.run.ts` already targets `lvrged.dev` and `www.lvrged.dev`.
- Current Alchemy state only shows an R2 bucket for stack `MyApp/dev_corp`; the static site is not in state, so assume deployment is incomplete.
- Caveat: git remote for this directory points to `https://github.com/lzybums/jobboard.git`, which is likely wrong for a lvrged business site.

## Historical/adjacent codebases

- `/home/corp/Dev/jobboard/jobboard` — `lzybums/jobboard` / contract curator; has Convex + Clerk envs. Not the current `lzy.dev` landing.
- `/home/corp/Dev/landing` — standalone copy of a LVRGED landing from `conpiracy/dev-projects`.
- `conpiracy/fidelgpt-alchemy` — GitHub repo references `fidelgpt.lvrged.dev`; not cloned locally during this pass.

## Recommendation

Use `lzybums/lzy.dev-landing` as the source of truth for the live personal `lzy.dev` site.

For `lvrged.dev`, either:

1. recover/adapt the previous business landing from `lzy.dev-landing` history; or
2. use `/home/corp/Dev/lvrged-monorepo/apps/landing`.

Do not move the new personal `lzy.dev` page to the business domain.
