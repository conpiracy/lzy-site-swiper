# lvrged/lzy Context Library

Last updated: 2026-07-08

This folder is the non-secret operating context for the lzy.dev/lvrged.dev restructure.

## Documents

- [`codebases.md`](codebases.md) — local/GitHub codebase inventory and what currently powers each domain.
- [`cloudflare.md`](cloudflare.md) — Cloudflare account, zones, DNS, Workers/Pages/R2 findings, and access model.
- [`github.md`](github.md) — GitHub auth, owners, relevant repos, local clones/remotes.
- [`alchemy-v2.md`](alchemy-v2.md) — Alchemy v2 IaC notes and commands for this workspace.
- [`secrets.md`](secrets.md) — secret file inventory; no secret values.
- [`restructure-plan.md`](restructure-plan.md) — recommended domain/codebase restructure path.

## Operating rule

Keep secret values only in `/home/corp/lvrged/secrets/`. That folder is gitignored. Do not paste tokens into tracked docs.
