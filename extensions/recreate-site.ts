import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@mariozechner/pi-coding-agent";

const extensionDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(extensionDir, "..");
const recreateBin = resolve(packageRoot, "bin", "recreate-site.js");
const purgeBin = resolve(packageRoot, "bin", "recreate-site-purge.js");

export default function recreateSiteExtension(pi: ExtensionAPI) {
  async function runScript(script: string, args: string[], ctx: ExtensionContext, label: string) {
    ctx.ui.notify(`${label} started. This can take several minutes.`, "info");
    const running = runNode(script, args, packageRoot);
    if (args.includes("--wait-for-auth") || args.includes("--wait-for-auth-confirmation")) {
      const confirmed = await ctx.ui.confirm(
        "Authentication ready?",
        "A headed browser has been opened. Log in and navigate to the screen to recreate, then confirm here to continue capture.",
      );
      if (confirmed) running.stdin.write("\n");
      else running.stdin.end();
    }
    const result = await running.result;
    if (result.exitCode === 0) {
      const tail = lastInterestingLines(result.output, 8);
      ctx.ui.notify(`${label} finished.\n${tail}`, "info");
      return;
    }
    ctx.ui.notify(`${label} failed with exit code ${result.exitCode}.\n${lastInterestingLines(result.output, 12)}`, "error");
  }

  pi.registerCommand("recreate-site", {
    description: "Launch the autonomous browser-to-local-Svelte website recreation harness",
    getArgumentCompletions: (prefix) => {
      if (!prefix) return [{ value: "https://academy.unreel.ai/dashboard", label: "academy.unreel.ai dashboard" }];
      return null;
    },
    handler: async (args, ctx) => {
      const argv = splitShellArgs(args.trim());
      if (argv.length === 0) {
        ctx.ui.notify("Usage: /recreate-site <url> [--headed|--headless]", "error");
        return;
      }
      await runScript(recreateBin, argv, ctx, "recreate-site");
    },
  });

  pi.registerCommand("recreate-site-purge", {
    description: "Delete recreate-site browser profile, captures, and rebuild artifacts",
    handler: async (args, ctx) => {
      await runScript(purgeBin, splitShellArgs(args.trim()), ctx, "recreate-site purge");
    },
  });

  pi.on("input", async (event, ctx) => {
    const text = event.text.trim();
    if (text.startsWith("recreate-site ")) {
      await runScript(recreateBin, splitShellArgs(text.slice("recreate-site ".length)), ctx, "recreate-site");
      return { action: "handled" };
    }
    if (text === "recreate-site-purge" || text.startsWith("recreate-site-purge ")) {
      await runScript(purgeBin, splitShellArgs(text.replace(/^recreate-site-purge\s*/, "")), ctx, "recreate-site purge");
      return { action: "handled" };
    }
    return { action: "continue" };
  });
}

function runNode(script: string, args: string[], cwd: string) {
  const child = spawn(process.execPath, [script, ...args], {
    cwd,
    env: process.env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const result = new Promise<{ exitCode: number; output: string }>((resolvePromise) => {
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", (error) => {
      resolvePromise({ exitCode: 1, output: String(error.stack || error.message || error) });
    });
    child.on("close", (code) => {
      resolvePromise({ exitCode: code ?? 1, output });
    });
  });
  return { stdin: child.stdin, result };
}

function lastInterestingLines(text: string, maxLines: number) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.slice(-maxLines).join("\n").slice(0, 3500);
}

function splitShellArgs(input: string) {
  const args: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let escaping = false;

  for (const ch of input) {
    if (escaping) {
      current += ch;
      escaping = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      escaping = true;
      continue;
    }
    if ((ch === "'" || ch === '"') && !quote) {
      quote = ch;
      continue;
    }
    if (quote === ch) {
      quote = null;
      continue;
    }
    if (/\s/.test(ch) && !quote) {
      if (current) args.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (current) args.push(current);
  return args;
}
