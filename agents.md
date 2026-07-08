# Agent Operating Notes

Last updated: 2026-07-08

## Scope

This file applies to the workspace rooted at `/home/corp/lvrged`.

Keep this file current whenever structure, tooling, domain ownership, Cloudflare access, GitHub access, secrets handling, or Alchemy IaC changes.

## Current mission

We are restructuring domains:

- `lzy.dev` = personal site.
- `lvrged.dev` = business site.

Non-secret context is maintained in `/home/corp/lvrged/library/`.
Secret env files are maintained in `/home/corp/lvrged/secrets/` and are gitignored.

## High-value context docs

Read these before touching domain/deploy work:

- `library/codebases.md`
- `library/cloudflare.md`
- `library/github.md`
- `library/alchemy-v2.md`
- `library/secrets.md`
- `library/restructure-plan.md`

## Secrets rule

Never print, paste, or commit secret values.

Secrets live here only:

```text
/home/corp/lvrged/secrets/
```

That folder is intentionally ignored by `.gitignore`.

Load envs explicitly, one file at a time:

```bash
set -a
source /home/corp/lvrged/secrets/cloudflare.env
set +a
```

Important files:

- `secrets/cloudflare.env` — Cloudflare account/API/DNS/R2 envs.
- `secrets/github.env` — GitHub API/CLI token envs.
- `secrets/lzy-landing.env` — no app runtime secrets currently.
- `secrets/lzy-jobboard.env` — historical/current jobboard env snapshot; rotate before production reuse.
- `secrets/lvrged-fidelaiplatform.env` — current SDR/fidelaiplatform env snapshot.

## Cloudflare access

Cloudflare account and zones are documented in `library/cloudflare.md`.

Operational facts:

- `lzy.dev` and `lvrged.dev` are both active Cloudflare full zones.
- `lzy.dev` currently points root to `lzy-dev-landing.pages.dev`.
- `lvrged.dev` root/www currently point to parking/broken records.
- `sdr.lvrged.dev` currently points to `fidelaiplatform.pages.dev` and is live.
- DNS operations require the DNS token from `secrets/cloudflare.env`.
- The general token from `cloudflaresecret.md` can list zones/Workers/R2 but could not read DNS records.
- A hardcoded DNS token exists in old fidelaiplatform docs; rotate/remove it.

## GitHub access

GitHub access is documented in `library/github.md`.

Operational facts:

- `gh` is logged in as `conpiracy` using HTTPS.
- Token scopes: `repo`, `read:org`, `gist`.
- `lzybums/lzy.dev-landing` was cloned to `/home/corp/Dev/lzy.dev-landing`.
- `conpiracy/dev-projects` contains LVRGED landing/docs candidates.
- `/home/corp` itself appears to be a git worktree; run git commands in explicit codebase paths using `git -C <path> ...`.

## Codebase map

- Current live `lzy.dev`: `/home/corp/Dev/lzy.dev-landing` (`lzybums/lzy.dev-landing`), latest personal document-grid site commit `e78e5a2`.
- Business app `sdr.lvrged.dev`: `/home/corp/Dev/fidelaiplatform` (`conpiracy/fidelaiplatform`).
- Business landing candidates:
  - `/home/corp/Dev/lzy.dev-landing` adapted/rebranded for `lvrged.dev`.
  - `/home/corp/Dev/lvrged-monorepo/apps/landing`.
  - `/home/corp/writing` after repo hygiene cleanup.

## Alchemy v2 standard

Use Alchemy v2 for new IaC.

Current inspected package:

```text
/home/corp/writing/node_modules/alchemy
```

Preferred deploy flow:

```bash
cd <iac-project>
bun install
bun ./node_modules/alchemy/bin/alchemy.js plan --env-file /home/corp/lvrged/secrets/cloudflare.env --stage prod
bun ./node_modules/alchemy/bin/alchemy.js deploy --env-file /home/corp/lvrged/secrets/cloudflare.env --stage prod --dry-run
bun ./node_modules/alchemy/bin/alchemy.js deploy --env-file /home/corp/lvrged/secrets/cloudflare.env --stage prod --yes
```

Do not run real Alchemy deploys without an explicit cutover decision. The current `lzy.dev` production path is still Cloudflare Pages project `lzy-dev-landing`; migrate/adopt it into Alchemy deliberately, not accidentally.

## Environment

- Host environment: NixOS.
- Prefer reproducible development environments using `flake.nix`, `shell.nix`, or `nix develop`.
- Do not assume Debian/Ubuntu tools such as `apt`, globally installed binaries, or mutable system packages.
- If a required tool is missing, add it to the project Nix environment rather than relying on global installation.

## Working style

- Build clean, minimal, reproducible systems.
- Keep package boundaries explicit.
- Prefer small deployable units over coupled mega-apps.
- Document decisions in `library/` and update this file when operating rules change.
- Use exact paths in notes and final responses.

## Pi package work

When building Pi packages, extensions, skills, themes, SDK integrations, or custom tools:

- Read the relevant Pi documentation before implementing.
- Use installed Pi docs as source of truth:
  - Main docs: `/nix/store/jxl3pw46n1mr71h4hfxq3cg89hzg2cb6-pi-coding-agent-0.73.0/lib/node_modules/pi-monorepo/README.md`
  - Additional docs: `/nix/store/jxl3pw46n1mr71h4hfxq3cg89hzg2cb6-pi-coding-agent-0.73.0/lib/node_modules/pi-monorepo/docs`
  - Examples: `/nix/store/jxl3pw46n1mr71h4hfxq3cg89hzg2cb6-pi-coding-agent-0.73.0/lib/node_modules/pi-monorepo/examples`
- Follow related cross-references in the docs before implementing.
- Keep Pi package code compatible with documented APIs and package conventions.

## Repository hygiene

- Prefer `README.md` files for user-facing package documentation.
- Prefer `CHANGELOG.md` once packages have public releases.
- Prefer tests or runnable smoke checks for every package.
- Keep generated files, caches, and build outputs out of version control.
- Add/update `.gitignore` when new toolchains are introduced.
- Keep `/home/corp/lvrged/secrets/` ignored forever.

## Maintenance rule

Update `agents.md` and the relevant `library/*.md` file when any of these change:

- Repo layout or package structure
- Build/test/deploy commands
- Nix environment setup
- Cloudflare zones, DNS, Workers, Pages, R2, or Alchemy state
- GitHub owners/repos/remotes/auth strategy
- Secret file inventory
- Domain ownership decisions
- Release/versioning strategy
- Important architecture decisions
