# GitHub Access and Repositories

Last updated: 2026-07-08

## Local auth

- `gh` is installed.
- `gh auth status -h github.com` reports logged in as `conpiracy`.
- Git operations protocol: HTTPS.
- Token scopes reported by `gh`: `repo`, `read:org`, `gist`.
- Token source: `/home/corp/.config/gh/hosts.yml`.
- Local env copy: `/home/corp/lvrged/secrets/github.env`.

Load GitHub envs only when needed:

```bash
set -a
source /home/corp/lvrged/secrets/github.env
set +a
```

SSH keys also exist under `/home/corp/.ssh/`, including GitHub-specific Ed25519 keys, but current `gh` config uses HTTPS.

## Relevant GitHub owners

- `lzybums` — personal/old lzy projects.
- `conpiracy` — business/platform projects.

## Relevant repositories

### `lzybums/lzy.dev-landing`

- Purpose: currently live `lzy.dev` personal site.
- Local clone: `/home/corp/Dev/lzy.dev-landing`.
- Remote: `https://github.com/lzybums/lzy.dev-landing.git`.
- Branch: `main`.
- Latest pushed commit: `e78e5a2` (`Make lzy.dev personal document-grid site`).
- Stack: SvelteKit + Cloudflare adapter.

### `lzybums/jobboard`

- Purpose: historical/current jobboard/contract curator, not current lzy.dev landing.
- Local locations observed:
  - `/home/corp/Dev/jobboard/jobboard`
  - `/home/corp/writing` and `/home/corp/lvrged` are inside a larger git root whose remote currently points to this repo; treat that as suspect repo hygiene.
- Uses Convex + Clerk envs.

### `conpiracy/dev-projects`

- Purpose: umbrella repo with LVRGED landing/docs and other projects.
- Local relevant paths:
  - `/home/corp/Dev/lvrged-monorepo`
  - `/home/corp/Dev/landing`
  - `/home/corp/Dev/fideldocs`
  - other project folders
- Contains LVRGED landing candidates for the business site.

### `conpiracy/fidelaiplatform`

- Purpose: SDR app at `sdr.lvrged.dev`.
- Local path: `/home/corp/Dev/fidelaiplatform`.
- Deployment docs: `/home/corp/Dev/fidelaiplatform/agents/cloudflare.md` and `deploy.config.yaml`.
- Uses Convex + Cloudflare Pages.

### `conpiracy/fidelgpt-alchemy`

- Purpose: Alchemy-first FidelGPT deployment for `fidelgpt.lvrged.dev`.
- Found by GitHub code search; not cloned locally during this pass.

## Git hygiene notes

- `/home/corp` itself appears to be a Git working tree. Be careful with `git status` from inside nested folders: it may show unrelated files across the entire home directory.
- Prefer running `git -C <specific-codebase> status` in the actual project clone.
- Do not put new long-lived source code directly under `/home/corp/lvrged` unless the repo boundary is clarified. Use `/home/corp/Dev/<repo>` for external clones.
