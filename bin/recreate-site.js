#!/usr/bin/env node
import { runRecreateSite, parseCliArgs } from "../src/harness.js";

try {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`pi-recreate-site <url> [options]

Autonomous browser-to-local-Svelte recreation harness.

Options:
  --output-dir <dir>       Run artifact directory. Default: ~/.pi-recreate-site/runs/<site>-<timestamp>
  --site-dir <dir>         Editable generated Svelte project directory. Default: <output-dir>/rebuild
  --profile-dir <dir>      Persistent browser profile. Default: ~/.pi-recreate-site/browser-profile
  --headless               Run browser headless. Default headed unless CI=1
  --headed                 Force headed browser
  --min-watch-ms <ms>      Minimum observation time before stable capture. Default headed 45000, headless 3000
  --settle-ms <ms>         Required stable period. Default 8000
  --max-wait-ms <ms>       Max wait before capturing best current screen. Default 600000
  --wait-for-auth          Open headed browser and wait indefinitely for Enter in terminal
  --wait-for-auth-confirmation Same as --wait-for-auth
  --wait-for-auth-signal   Legacy: wait for browser/file signal instead of terminal input
  --auth-signal <text>     Legacy signal text/button label. Default: authenticated
  --auth-signal-file <p>   Legacy fallback file signal path. Default: <output-dir>/AUTHENTICATED
  --post-signal-settle-ms <ms> Stability wait after auth confirmation. Default 1500
  --viewport <WxH>         Browser viewport. Default 1440x1000
  --iterations <n>         Compare/patch iterations. Default 2
  --skip-install           Do not npm install generated project before local screenshot
  --force-overwrite-site   Allow replacing a non-empty --site-dir
  --keep-browser=<bool>    Keep capture browser open after run. Default false
  --help                   Show this help

Examples:
  pi-recreate-site https://example.com
  pi recreate-site https://example.com   # when the Pi package extension is loaded
`);
    process.exit(0);
  }
  await runRecreateSite(options);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
