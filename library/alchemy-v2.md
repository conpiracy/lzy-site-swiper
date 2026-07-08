# Alchemy v2 IaC Notes

Last updated: 2026-07-08

Primary docs: <https://v2.alchemy.run/>. Local package currently inspected from `/home/corp/writing/node_modules/alchemy`.

## Important current status

The 2026-07-08 personal `lzy.dev` content update was deployed through the existing Cloudflare Pages project (`lzy-dev-landing`) because that is the currently live production path. It was **not** migrated to Alchemy yet. The next infrastructure step is to adopt/recreate `lzy.dev` and `lvrged.dev` as Alchemy-managed `Cloudflare.StaticSite` resources.

## Current local Alchemy project

Path: `/home/corp/writing`

- `package.json` name: `lvrged-dev`.
- Depends on `alchemy@^2.0.0-beta.55`, Effect 4 beta, SvelteKit.
- `alchemy.run.ts` defines stack `MyApp` with:
  - `Cloudflare.providers()`
  - `Cloudflare.state()`
  - `Cloudflare.R2Bucket("Bucket")`
  - `Cloudflare.StaticSite("Website", { command: "bun run build", outdir: "build", main: "src/worker.ts", domain: ["lvrged.dev", "www.lvrged.dev"] })`
- Current Alchemy state:
  - stacks: `CloudflareStateStore`, `MyApp`
  - `MyApp` stage: `dev_corp`
  - `MyApp/dev_corp` resources: only `Bucket`
  - No `Website` resource present in state, so the lvrged static site deploy appears incomplete/not applied.
- R2 bucket created: `myapp-bucket-dev-corp-wndskjvcg4dnrbco`.

## CLI

From `/home/corp/writing`:

```bash
bun ./node_modules/alchemy/bin/alchemy.js --help
```

Important subcommands:

- `alchemy plan [main]`
- `alchemy deploy [main]`
- `alchemy dev [main]`
- `alchemy destroy [main]`
- `alchemy login [main]`
- `alchemy state stacks|stages|resources|get|tree|clear`
- `alchemy cloudflare bootstrap|create-token|state`

Useful flags:

- `--env-file file` — defaults to `.env`.
- `--stage string` — defaults to `dev_${USER}`.
- `--profile string` — defaults to `default` or `$ALCHEMY_PROFILE`.
- `deploy --dry-run` — safe no-op deployment preview.
- `deploy --adopt` — adopt pre-existing resources when importing infrastructure into fresh state.

## Cloudflare auth model

Alchemy Cloudflare provider supports:

- env auth: `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`
- stored API token/API key auth
- OAuth profile auth

Local profile exists:

- profile: `default`
- provider: Cloudflare OAuth
- state store: Cloudflare HTTP state store backed by Worker `alchemy-state-store`

For deterministic agent runs, prefer env-file auth from `/home/corp/lvrged/secrets/cloudflare.env`.

## StaticSite notes from local typings

`Cloudflare.StaticSite`:

- runs a build command
- hashes output directory
- deploys a Cloudflare Worker with static assets
- worker receives `ASSETS` binding
- accepts `domain: string | string[]` for custom hostnames; Cloudflare zone inferred from hostname
- accepts `dev: { command, cwd?, url? }`
- accepts `memo.include` to restrict rebuild hashing

Minimal asset passthrough worker:

```ts
type AssetFetcher = { fetch(request: Request): Response | Promise<Response> };

export default {
  fetch(request: Request, env: { ASSETS: AssetFetcher }) {
    return env.ASSETS.fetch(request);
  },
};
```

## Recommended IaC shape for restructure

Use one Alchemy repo/stack with explicit resources for both sites:

```ts
const personal = yield* Cloudflare.StaticSite("PersonalSite", {
  cwd: "sites/personal",
  command: "bun run build",
  outdir: "build",
  main: "sites/personal/src/worker.ts",
  domain: ["lzy.dev", "www.lzy.dev"],
});

const business = yield* Cloudflare.StaticSite("BusinessSite", {
  cwd: "sites/business",
  command: "bun run build",
  outdir: "build",
  main: "sites/business/src/worker.ts",
  domain: ["lvrged.dev", "www.lvrged.dev"],
});
```

Operational commands:

```bash
cd /path/to/iac-repo
bun install
bun ./node_modules/alchemy/bin/alchemy.js plan --env-file /home/corp/lvrged/secrets/cloudflare.env --stage prod
bun ./node_modules/alchemy/bin/alchemy.js deploy --env-file /home/corp/lvrged/secrets/cloudflare.env --stage prod --dry-run
bun ./node_modules/alchemy/bin/alchemy.js deploy --env-file /home/corp/lvrged/secrets/cloudflare.env --stage prod --yes
```

## Token scope implications

- The token from `cloudflaresecret.md` can list zones, Workers, and R2, but cannot read DNS records.
- DNS operations need `CLOUDFLARE_DNS_API_TOKEN` from `secrets/cloudflare.env` or a newly rotated equivalent.
- Pages API token currently appears stale. If staying with Pages for any project, rotate a valid Pages read/write token.
- For Alchemy-managed `StaticSite` custom domains, keep `zone:read`, Workers write/scopes, and any route/domain permissions required by Cloudflare Workers custom domains.
