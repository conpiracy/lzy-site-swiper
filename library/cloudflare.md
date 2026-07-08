# Cloudflare Inventory and Access

Last updated: 2026-07-08

## Account and zones

- Account name: `Conpiracy@proton.me's Account`.
- Account ID suffix: `88ba00` (full ID is in `secrets/cloudflare.env`).
- Zones:
  - `lzy.dev` — active full zone; nameservers `fatima.ns.cloudflare.com`, `houston.ns.cloudflare.com`.
  - `lvrged.dev` — active full zone; nameservers `fatima.ns.cloudflare.com`, `houston.ns.cloudflare.com`.

## Local credential sources

Secret values are copied into `/home/corp/lvrged/secrets/cloudflare.env`.

Sources found:

- `/home/corp/cloudflaresecret.md`
  - account ID
  - API token verified for zone listing, Workers listing, R2 bucket listing, Pages project reads, and Cloudflare Pages deployment
  - R2/S3 access key + secret + endpoint
  - limitation: this token returned 403 for DNS record reads and cache purge
- `/home/corp/Dev/fidelaiplatform/agents/cloudflare.md`
  - contains a hardcoded DNS token in tracked docs; move/rotate this ASAP
  - token was verified for DNS record reads
- `/home/corp/.config/cloudflare/api_token.txt`
  - has a Pages token-shaped env file but returned 401 on Pages API during this pass; treat as stale until rotated
- `/home/corp/.alchemy/credentials/default/*`
  - Alchemy Cloudflare OAuth/state-store credentials exist; use Alchemy profile `default` rather than copying these into docs

## Current DNS records that matter

### `lzy.dev`

- `lzy.dev` CNAME -> `lzy-dev-landing.pages.dev`, proxied.
- Cloudflare Pages project: `lzy-dev-landing`; production branch: `main`; latest manual deploy on 2026-07-08 for the personal document-grid site.
- `www.lzy.dev` has proxied A records to Vercel-ish IPs; live request currently returns Vercel `DEPLOYMENT_NOT_FOUND`.
- `*.lzy.dev` has proxied A records.
- `boris.lzy.dev` and `medvi.lzy.dev` are Worker custom domains.
- Mail records exist for Cloudflare Email Routing / SES / Resend; do not delete without review.

### `lvrged.dev`

- `lvrged.dev` A -> `192.64.119.218`, proxied; appears to be Namecheap parking and is not fit for the business site.
- `www.lvrged.dev` CNAME -> `parkingpage.namecheap.com`, proxied; live request returned Cloudflare 525.
- `sdr.lvrged.dev` CNAME -> `fidelaiplatform.pages.dev`, proxied; live 200.
- `ctx.lvrged.dev` CNAME -> `ctx-gen-neo-industrial-context-engine.pages.dev`, proxied.
- `shawn.lvrged.dev` CNAME -> `qualifierbot.pages.dev`, proxied.
- `fidelgpt.lvrged.dev` is a Worker custom domain.
- Mail records exist for Namecheap forwarding and SES/Resend auth test; do not delete without review.

## Workers / R2 findings

Cloudflare API with the token from `cloudflaresecret.md` listed Workers including:

- `alchemy-state-store`
- `fidel-edge-api-corp-api`
- `telegram-kb-cloudflare-corp-api`
- `fidelgpt`
- `fidelgpt-minimal`
- `fidelgpt-website-corp`
- `landing-better-t-web-corp`
- `landing-better-t-server-corp`
- other historical workers

Worker custom domains API showed:

- `medvi.lzy.dev` -> `medvi-galligator`
- `boris.lzy.dev` -> `boris-black-box-api-corp`
- `fidelgpt.lvrged.dev` -> `fidelgpt`

R2 buckets include:

- `adsresearch-artifacts-corp`
- `boris-black-box`
- `fidel-edge-api-corp-files`
- `fidel-edge-api-dev-files`
- `myapp-bucket-dev-corp-wndskjvcg4dnrbco` — created by `/home/corp/writing` Alchemy stack `MyApp/dev_corp`

## Access commands

Load Cloudflare envs:

```bash
set -a
source /home/corp/lvrged/secrets/cloudflare.env
set +a
```

Use Workers/R2 token:

```bash
curl -s "https://api.cloudflare.com/client/v4/zones?name=lzy.dev" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
```

Use DNS token for DNS record reads/edits:

```bash
curl -s "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_LVRGED_ZONE_ID/dns_records?name=sdr.lvrged.dev" \
  -H "Authorization: Bearer $CLOUDFLARE_DNS_API_TOKEN"
```

## Required cleanup

1. Rotate/remove the hardcoded DNS token from `/home/corp/Dev/fidelaiplatform/agents/cloudflare.md`.
2. Create/rotate a valid Cloudflare token with Pages read/write if any Pages projects remain outside Alchemy.
3. For the new setup, prefer Alchemy-managed Workers/static sites over manual Pages deployments.
4. Replace parking DNS records for `lvrged.dev` and `www.lvrged.dev` when the business site is ready.
5. Fix `www.lzy.dev` to point to/redirect to the personal site.
