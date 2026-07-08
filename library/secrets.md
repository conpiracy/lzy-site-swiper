# Secrets Inventory

Last updated: 2026-07-08

Secret values live only in `/home/corp/lvrged/secrets/`, which is ignored by `/home/corp/lvrged/.gitignore`.

## Files created

- `/home/corp/lvrged/secrets/cloudflare.env`
  - `CLOUDFLARE_ACCOUNT_ID`
  - `CLOUDFLARE_API_TOKEN`
  - `CLOUDFLARE_WORKERS_API_TOKEN`
  - `CLOUDFLARE_DNS_API_TOKEN`
  - `CLOUDFLARE_PAGES_API_TOKEN` — historical/stale; observed 401
  - `CLOUDFLARE_LZY_ZONE_ID`
  - `CLOUDFLARE_LVRGED_ZONE_ID`
  - R2/S3-compatible envs
- `/home/corp/lvrged/secrets/github.env`
  - `GITHUB_TOKEN`
  - `GH_TOKEN`
  - owner/user helper vars
- `/home/corp/lvrged/secrets/lzy-landing.env`
  - no runtime app secrets currently; deployment uses Cloudflare env
- `/home/corp/lvrged/secrets/lzy-jobboard.env`
  - historical/current jobboard Convex/Clerk/Vercel env snapshot
  - source only when working on `/home/corp/Dev/jobboard/jobboard`
- `/home/corp/lvrged/secrets/lvrged-fidelaiplatform.env`
  - current fidelaiplatform Convex env snapshot
  - source only when working on `/home/corp/Dev/fidelaiplatform`
- `/home/corp/lvrged/secrets/README.local.md`
  - local non-tracked instructions

## Permissions

- `/home/corp/lvrged/secrets/` set to `0700`.
- files under it set to `0600`.

## Source files used

- `/home/corp/cloudflaresecret.md`
- `/home/corp/.config/gh/hosts.yml`
- `/home/corp/.config/cloudflare/api_token.txt`
- `/home/corp/Dev/fidelaiplatform/agents/cloudflare.md`
- `/home/corp/Dev/jobboard/jobboard/.env*`
- `/home/corp/Dev/jobboard/jobboard/client/.env*`
- `/home/corp/Dev/fidelaiplatform/.env.local`
- `/home/corp/Dev/fidelaiplatform/client/.env.local`

## Security actions needed

1. Rotate the DNS token currently hardcoded in `/home/corp/Dev/fidelaiplatform/agents/cloudflare.md` and remove it from tracked docs.
2. Rotate old/stale Pages token in `/home/corp/.config/cloudflare/api_token.txt` if Pages management is still needed.
3. Rotate jobboard Vercel/Convex/Clerk-related keys before reusing that app in production; existing jobboard todos already flag exposed secrets.
4. Never print secret values in terminal output or tracked docs.
