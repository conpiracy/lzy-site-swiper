import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { spawn } from "node:child_process";
import process from "node:process";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { chromium } from "playwright";

const SECRET_KEY_RE = /(authorization|bearer|token|secret|session|password|passwd|pwd|key|cookie|jwt|sig|signature|auth|csrf)/i;
const DEFAULT_ROOT = join(homedir(), ".pi-recreate-site");
const AUTH_SIGNAL_CONTROL_ID = "__recreate_site_auth_signal";
const authSignalWaiters = new WeakMap();

export function parseCliArgs(argv) {
  const options = {
    url: undefined,
    outputDir: undefined,
    siteDir: undefined,
    profileDir: undefined,
    headless: process.env.CI === "1",
    minWatchMs: undefined,
    settleMs: 8000,
    maxWaitMs: 600000,
    waitForAuthConfirmation: false,
    waitForAuthSignal: false,
    authSignal: "authenticated",
    authSignalFile: undefined,
    postSignalSettleMs: 1500,
    viewport: { width: 1440, height: 1000 },
    iterations: 2,
    skipInstall: false,
    forceOverwriteSite: false,
    keepBrowser: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--headless") options.headless = true;
    else if (arg === "--headed") options.headless = false;
    else if (arg === "--skip-install") options.skipInstall = true;
    else if (arg === "--force-overwrite-site") options.forceOverwriteSite = true;
    else if (arg === "--wait-for-auth-confirmation" || arg === "--wait-for-auth") {
      options.waitForAuthConfirmation = true;
      options.headless = false;
      options.minWatchMs = 0;
    }
    else if (arg === "--wait-for-auth-signal") {
      options.waitForAuthSignal = true;
      options.headless = false;
      options.minWatchMs = 0;
    }
    else if (arg.startsWith("--keep-browser=")) options.keepBrowser = parseBoolean(arg.split("=", 2)[1]);
    else if (arg === "--keep-browser") options.keepBrowser = true;
    else if (arg === "--output-dir") options.outputDir = requireValue(argv, ++i, arg);
    else if (arg === "--site-dir") options.siteDir = requireValue(argv, ++i, arg);
    else if (arg === "--profile-dir") options.profileDir = requireValue(argv, ++i, arg);
    else if (arg === "--auth-signal") options.authSignal = requireValue(argv, ++i, arg);
    else if (arg === "--auth-signal-file") options.authSignalFile = requireValue(argv, ++i, arg);
    else if (arg === "--post-signal-settle-ms") options.postSignalSettleMs = parseInt(requireValue(argv, ++i, arg), 10);
    else if (arg === "--min-watch-ms") options.minWatchMs = parseInt(requireValue(argv, ++i, arg), 10);
    else if (arg === "--settle-ms") options.settleMs = parseInt(requireValue(argv, ++i, arg), 10);
    else if (arg === "--max-wait-ms") options.maxWaitMs = parseInt(requireValue(argv, ++i, arg), 10);
    else if (arg === "--iterations") options.iterations = parseInt(requireValue(argv, ++i, arg), 10);
    else if (arg === "--viewport") options.viewport = parseViewport(requireValue(argv, ++i, arg));
    else if (arg.startsWith("--")) throw new Error(`Unknown option: ${arg}`);
    else if (!options.url) options.url = arg;
    else throw new Error(`Unexpected argument: ${arg}`);
  }

  if (!options.help && !options.url) throw new Error("Missing URL. Usage: pi-recreate-site <url>");
  if (!options.help) options.url = normalizeUrl(options.url);
  if (options.minWatchMs === undefined) options.minWatchMs = options.headless ? 3000 : 45000;
  return options;
}

export async function runRecreateSite(options) {
  const startedAt = new Date();
  const runId = createRunId(options.url, startedAt);
  const outputDir = resolve(options.outputDir ?? join(DEFAULT_ROOT, "runs", runId));
  const profileDir = resolve(options.profileDir ?? join(DEFAULT_ROOT, "browser-profile"));
  const captureDir = join(outputDir, "captures");
  const projectDir = resolve(options.siteDir ?? join(outputDir, "rebuild"));
  const comparisonDir = join(outputDir, "comparison");
  const authSignalFile = resolve(options.authSignalFile ?? join(outputDir, "AUTHENTICATED"));

  await mkdir(captureDir, { recursive: true });
  await mkdir(comparisonDir, { recursive: true });
  await mkdir(profileDir, { recursive: true });
  if (options.waitForAuthConfirmation) {
    await writeAuthConfirmationInstructions(outputDir);
  } else if (options.waitForAuthSignal) {
    await writeAuthInstructions(outputDir, authSignalFile, options.authSignal);
  }

  log(`Run artifacts: ${outputDir}`);
  log(`Editable site project: ${projectDir}`);
  log(`Profile: ${profileDir}`);
  log(`Opening ${options.url}`);
  if (options.waitForAuthConfirmation) {
    log("A dedicated browser is open. Log in/navigate to the target screen.");
    log("When ready, return to this terminal and press Enter. No auth timeout is used.");
  } else if (options.waitForAuthSignal) {
    log("A dedicated browser is open. Log in/navigate to the target screen.");
    log(`When ready, click the floating '${options.authSignal}' button in the browser.`);
    log(`Fallback signal: echo ${options.authSignal} > ${authSignalFile}`);
  } else if (!options.headless) {
    log("A dedicated browser is open. Log in/navigate to the target screen, then leave it stable.");
    log(`Capture waits at least ${Math.round(options.minWatchMs / 1000)}s and then detects stability.`);
  }

  const network = createNetworkRecorder();
  const consoleMessages = [];
  let context;
  let page;
  let activePage;
  let capture;
  try {
    context = await chromium.launchPersistentContext(profileDir, {
      executablePath: getChromiumExecutablePath(),
      headless: options.headless,
      viewport: options.viewport,
      deviceScaleFactor: 1,
      acceptDownloads: false,
      ignoreHTTPSErrors: true,
      args: ["--disable-dev-shm-usage"],
    });
    const trackPage = (candidate) => {
      activePage = candidate;
      wirePage(candidate, network, consoleMessages);
      candidate.on("domcontentloaded", () => {
        activePage = candidate;
      });
      candidate.on("framenavigated", (frame) => {
        if (frame === candidate.mainFrame()) activePage = candidate;
      });
    };
    for (const existingPage of context.pages()) trackPage(existingPage);
    context.on("page", (newPage) => trackPage(newPage));

    if (options.waitForAuthSignal) await installAuthSignalControl(context, options);

    page = activePage ?? (await context.newPage());
    trackPage(page);

    await page.goto(options.url, { waitUntil: "domcontentloaded", timeout: 90000 }).catch((error) => {
      log(`Initial navigation warning: ${error.message}`);
    });

    let stable;
    if (options.waitForAuthConfirmation) {
      const confirmation = await waitForAuthConfirmation();
      activePage = getBestOpenPage(context, activePage ?? page);
      log(`Received auth confirmation via ${confirmation.source}; capturing current screen.`);
      stable = await waitForStableScreen(activePage, network, {
        ...options,
        headless: true,
        minWatchMs: 0,
        settleMs: options.postSignalSettleMs,
        maxWaitMs: Math.max(5000, options.postSignalSettleMs * 4),
      });
    } else if (options.waitForAuthSignal) {
      const signal = await waitForAuthSignal(context, authSignalFile, options);
      activePage = signal.page ?? getBestOpenPage(context, activePage ?? page);
      log(`Received '${options.authSignal}' signal via ${signal.source}; capturing current screen.`);
      await removeAuthSignalControls(context);
      stable = await waitForStableScreen(activePage, network, {
        ...options,
        headless: true,
        minWatchMs: 0,
        settleMs: options.postSignalSettleMs,
        maxWaitMs: Math.max(5000, options.postSignalSettleMs * 4),
      });
    } else {
      stable = await waitForStableScreen(page, network, options);
      if (!stable.stable) log("Max wait reached; capturing the best current screen.");
    }

    capture = await captureCurrentPage(activePage ?? page, context, {
      captureDir,
      network,
      consoleMessages,
      stable,
    });
  } finally {
    if (context && !options.keepBrowser) await context.close().catch(() => undefined);
  }

  await buildSvelteProject(capture, projectDir, { allowOverwrite: !options.siteDir || options.forceOverwriteSite });
  const local = await runAndCaptureLocal(projectDir, comparisonDir, capture, options);
  const comparison = await compareScreenshots(capture.screenshotPath, local.finalScreenshotPath, comparisonDir);

  const report = await writeReport({
    outputDir,
    projectDir,
    capture,
    local,
    comparison,
    options,
    startedAt,
    finishedAt: new Date(),
  });

  log(`Original screenshot: ${capture.screenshotPath}`);
  log(`Final screenshot: ${local.finalScreenshotPath}`);
  log(`Rebuilt project: ${projectDir}`);
  log(`Report: ${report}`);
  if (comparison) log(`Visual difference: ${(comparison.mismatchRatio * 100).toFixed(2)}% (${comparison.diffPath})`);
  return { outputDir, projectDir, report };
}

function requireValue(argv, index, flag) {
  const value = argv[index];
  if (!value) throw new Error(`Missing value for ${flag}`);
  return value;
}

function parseBoolean(value) {
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function parseViewport(value) {
  const match = /^(\d+)x(\d+)$/i.exec(value);
  if (!match) throw new Error("Viewport must be WIDTHxHEIGHT, e.g. 1440x1000");
  return { width: Number(match[1]), height: Number(match[2]) };
}

function normalizeUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

function createRunId(url, date) {
  const host = new URL(url).hostname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  const stamp = date.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return `${host || "site"}-${stamp}`;
}

function log(message) {
  console.log(`[recreate-site] ${message}`);
}

function createNetworkRecorder() {
  return {
    active: new Set(),
    entries: [],
    lastActivity: Date.now(),
  };
}

async function writeAuthConfirmationInstructions(outputDir) {
  await writeFile(
    join(outputDir, "AUTHENTICATE.md"),
    `# Manual authentication confirmation\n\nA headed browser is open. Log in and navigate to the screen you want recreated.\n\nWhen ready, return to the terminal running the harness and press Enter.\n\nThe harness waits indefinitely for this confirmation; no auth timeout is used.\n`,
  );
}

async function writeAuthInstructions(outputDir, authSignalFile, signalText) {
  await writeFile(
    join(outputDir, "AUTHENTICATE.md"),
    `# Manual authentication signal\n\nA headed browser is open. Log in and navigate to the screen you want recreated.\n\nWhen ready, either:\n\n1. Click the floating \`${signalText}\` button in the browser, or\n2. Run:\n\n\`\`\`bash\necho ${signalText} > ${authSignalFile}\n\`\`\`\n\nThe harness waits indefinitely for this signal; no auth timeout is used.\n`,
  );
}

function wirePage(page, network, consoleMessages) {
  if (page.__recreateSiteWired) return;
  page.__recreateSiteWired = true;
  page.on("request", (request) => {
    network.active.add(request);
    network.lastActivity = Date.now();
    network.entries.push({
      kind: "request",
      time: new Date().toISOString(),
      method: request.method(),
      url: redactUrl(request.url()),
      resourceType: request.resourceType(),
    });
  });
  page.on("requestfinished", (request) => {
    network.active.delete(request);
    network.lastActivity = Date.now();
  });
  page.on("requestfailed", (request) => {
    network.active.delete(request);
    network.lastActivity = Date.now();
    network.entries.push({
      kind: "requestfailed",
      time: new Date().toISOString(),
      method: request.method(),
      url: redactUrl(request.url()),
      resourceType: request.resourceType(),
      failure: request.failure()?.errorText ?? "unknown",
    });
  });
  page.on("response", async (response) => {
    network.lastActivity = Date.now();
    network.entries.push({
      kind: "response",
      time: new Date().toISOString(),
      status: response.status(),
      url: redactUrl(response.url()),
      contentType: safeContentType(response.headers()["content-type"]),
    });
  });
  page.on("console", (msg) => {
    consoleMessages.push({
      type: msg.type(),
      text: truncate(redactSecretish(msg.text()), 500),
      time: new Date().toISOString(),
    });
  });
}

async function waitForAuthConfirmation() {
  log("Waiting for terminal confirmation. Press Enter after the browser is authenticated and on the target screen.");
  if (!process.stdin.readable || process.stdin.destroyed) {
    throw new Error("Cannot wait for auth confirmation: stdin is not readable. Run in the foreground or use --wait-for-auth-signal.");
  }
  return await new Promise((resolvePromise, rejectPromise) => {
    const cleanup = () => {
      process.stdin.off("data", onData);
      process.stdin.off("end", onEnd);
      process.stdin.off("error", onError);
    };
    const onData = () => {
      cleanup();
      resolvePromise({ source: "stdin" });
    };
    const onEnd = () => {
      cleanup();
      rejectPromise(new Error("stdin closed before auth confirmation was received."));
    };
    const onError = (error) => {
      cleanup();
      rejectPromise(error);
    };
    process.stdin.setEncoding("utf8");
    process.stdin.once("data", onData);
    process.stdin.once("end", onEnd);
    process.stdin.once("error", onError);
    process.stdin.resume();
  });
}

async function installAuthSignalControl(context, options) {
  let resolved = false;
  let resolveSignal;
  const buttonPromise = new Promise((resolvePromise) => {
    resolveSignal = resolvePromise;
  });
  authSignalWaiters.set(context, buttonPromise);

  await context.exposeBinding("__recreateSiteSignal", (source, value) => {
    if (resolved) return;
    const received = String(value ?? "").trim().toLowerCase();
    const expected = String(options.authSignal).trim().toLowerCase();
    if (received !== expected) return;
    resolved = true;
    resolveSignal({ source: "browser-button", page: source.page });
  });

  await context.addInitScript(
    ({ id, signalText }) => {
      const install = () => {
        try {
          if (window.top !== window) return;
        } catch {
          return;
        }
        if (!document.documentElement || document.getElementById(id)) return;
        const button = document.createElement("button");
        button.id = id;
        button.type = "button";
        button.textContent = signalText;
        button.setAttribute("aria-label", `Signal ${signalText} to recreate-site harness`);
        button.style.cssText = [
          "position:fixed",
          "top:14px",
          "right:14px",
          "z-index:2147483647",
          "padding:10px 14px",
          "border:0",
          "border-radius:999px",
          "background:#16a34a",
          "color:#fff",
          "font:700 13px/1.2 system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif",
          "box-shadow:0 8px 28px rgba(0,0,0,.22)",
          "cursor:pointer",
        ].join(";");
        button.addEventListener("click", async () => {
          button.textContent = "capturing…";
          button.disabled = true;
          button.style.opacity = "0.7";
          try {
            await window.__recreateSiteSignal(signalText);
            button.remove();
          } catch (error) {
            button.disabled = false;
            button.textContent = signalText;
            alert(`Could not signal recreate-site: ${error?.message || error}`);
          }
        });
        document.documentElement.appendChild(button);
      };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
      else install();
      window.addEventListener("pageshow", install);
      window.setInterval(install, 2000);
    },
    { id: AUTH_SIGNAL_CONTROL_ID, signalText: options.authSignal },
  );
}

async function waitForAuthSignal(context, authSignalFile, options) {
  const buttonSignal = authSignalWaiters.get(context) ?? new Promise(() => undefined);
  const fileSignal = waitForSignalFile(authSignalFile, options.authSignal);
  return await Promise.race([buttonSignal, fileSignal]);
}

async function waitForSignalFile(signalFile, signalText) {
  const expected = String(signalText).trim().toLowerCase();
  while (true) {
    try {
      if (existsSync(signalFile)) {
        const text = await readFile(signalFile, "utf8");
        if (text.trim().toLowerCase().includes(expected)) return { source: `file:${signalFile}` };
      }
    } catch {
      // Keep waiting. Manual auth should not fail because of a transient read error.
    }
    await sleep(500);
  }
}

async function removeAuthSignalControls(context) {
  await Promise.all(
    context.pages().map((candidate) =>
      candidate
        .evaluate((id) => document.getElementById(id)?.remove(), AUTH_SIGNAL_CONTROL_ID)
        .catch(() => undefined),
    ),
  );
}

function getBestOpenPage(context, fallback) {
  const pages = context.pages().filter((candidate) => !candidate.isClosed());
  return [...pages].reverse().find((candidate) => candidate.url() && candidate.url() !== "about:blank") ?? fallback;
}

async function waitForStableScreen(page, network, options) {
  const start = Date.now();
  const earliest = start + options.minWatchMs;
  let lastSignature = "";
  let stableSince = Date.now();
  let lastProgressLog = 0;

  while (Date.now() - start < options.maxWaitMs) {
    await sleep(500);
    const signature = await page.evaluate(() => {
      const body = document.body;
      const text = body?.innerText?.replace(/\s+/g, " ").slice(0, 20000) ?? "";
      return JSON.stringify({
        href: location.href,
        title: document.title,
        ready: document.readyState,
        text,
        nodeCount: body?.getElementsByTagName("*").length ?? 0,
        width: innerWidth,
        height: innerHeight,
        scrollX,
        scrollY,
      });
    }).catch(() => `${Date.now()}`);

    if (signature !== lastSignature) {
      lastSignature = signature;
      stableSince = Date.now();
    }

    const quietNetwork = network.active.size === 0 && Date.now() - network.lastActivity >= Math.min(options.settleMs, 3000);
    const quietDom = Date.now() - stableSince >= options.settleMs;
    const minElapsed = Date.now() >= earliest;

    if (minElapsed && quietNetwork && quietDom) {
      return { stable: true, waitedMs: Date.now() - start, reason: "dom-and-network-stable" };
    }

    if (!options.headless && Date.now() - lastProgressLog > 10000) {
      const remain = Math.max(0, options.maxWaitMs - (Date.now() - start));
      log(`Watching... active requests=${network.active.size}, stableFor=${Math.round((Date.now() - stableSince) / 1000)}s, max remaining=${Math.round(remain / 1000)}s`);
      lastProgressLog = Date.now();
    }
  }

  return { stable: false, waitedMs: Date.now() - start, reason: "max-wait-reached" };
}

async function captureCurrentPage(page, context, { captureDir, network, consoleMessages, stable }) {
  await mkdir(join(captureDir, "assets"), { recursive: true });
  const screenshotPath = join(captureDir, "original.png");
  await page.screenshot({ path: screenshotPath, fullPage: false, animations: "disabled" });

  const evidence = await page.evaluate(() => {
    const transparent = "rgba(0, 0, 0, 0)";
    const viewport = { width: window.innerWidth, height: window.innerHeight, deviceScaleFactor: window.devicePixelRatio || 1 };
    const bodyStyle = getComputedStyle(document.body);
    const assetUrls = new Set();

    function cleanText(value) {
      return (value || "").replace(/\s+/g, " ").trim().slice(0, 500);
    }

    function roundedRect(rect) {
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    }

    function intersectsViewport(rect) {
      return rect.bottom > 0 && rect.right > 0 && rect.top < viewport.height && rect.left < viewport.width;
    }

    function visible(el, style, rect) {
      return Boolean(
        rect.width >= 1 &&
          rect.height >= 1 &&
          intersectsViewport(rect) &&
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          Number(style.opacity || "1") > 0.02,
      );
    }

    function ownText(el) {
      let text = "";
      for (const child of el.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) text += ` ${child.textContent || ""}`;
      }
      return cleanText(text);
    }

    function hasVisibleTextChild(el) {
      for (const child of el.children) {
        const childEl = child;
        const rect = childEl.getBoundingClientRect();
        const style = getComputedStyle(childEl);
        if (visible(childEl, style, rect) && cleanText(childEl.textContent).length > 0) return true;
      }
      return false;
    }

    function backgroundUrls(style) {
      const urls = [];
      const bg = style.backgroundImage || "";
      const re = /url\(["']?([^"')]+)["']?\)/g;
      let match;
      while ((match = re.exec(bg))) urls.push(match[1]);
      return urls;
    }

    function styleFor(el, style) {
      return {
        display: style.display,
        color: style.color,
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage === "none" ? "" : style.backgroundImage,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        letterSpacing: style.letterSpacing,
        textAlign: style.textAlign,
        textTransform: style.textTransform,
        borderRadius: style.borderRadius,
        borderTop: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
        borderRight: `${style.borderRightWidth} ${style.borderRightStyle} ${style.borderRightColor}`,
        borderBottom: `${style.borderBottomWidth} ${style.borderBottomStyle} ${style.borderBottomColor}`,
        borderLeft: `${style.borderLeftWidth} ${style.borderLeftStyle} ${style.borderLeftColor}`,
        boxShadow: style.boxShadow === "none" ? "" : style.boxShadow,
        opacity: style.opacity,
        objectFit: style.objectFit,
      };
    }

    const boxes = [];
    const texts = [];
    const images = [];
    const elements = Array.from(document.querySelectorAll("body *"));

    for (const el of elements) {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (!visible(el, style, rect)) continue;

      const tag = el.tagName.toLowerCase();
      const r = roundedRect(rect);
      const area = r.width * r.height;
      const text = cleanText(el.textContent);
      const own = ownText(el);
      const src = el instanceof HTMLImageElement ? el.currentSrc || el.src : "";
      const href = el instanceof HTMLAnchorElement ? el.href : "";
      const bgUrls = backgroundUrls(style);
      for (const url of bgUrls) assetUrls.add(url);

      if (src) {
        assetUrls.add(src);
        images.push({ tag, rect: r, src, alt: el.getAttribute("alt") || "", style: styleFor(el, style) });
      }

      const hasBg = style.backgroundColor && style.backgroundColor !== transparent;
      const hasBorder = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].some((w) => parseFloat(w) > 0);
      const semanticBox = ["button", "input", "textarea", "select", "header", "nav", "main", "section", "article", "aside", "footer", "canvas", "svg"].includes(tag);
      if ((hasBg || hasBorder || style.boxShadow !== "none" || semanticBox) && area > 64) {
        boxes.push({ tag, rect: r, text: tag === "input" ? el.value || el.getAttribute("placeholder") || "" : "", href, style: styleFor(el, style) });
      }

      const leafText = own || (!hasVisibleTextChild(el) ? text : "");
      if (leafText && !["script", "style", "noscript"].includes(tag)) {
        texts.push({ tag, rect: r, text: leafText, href, style: styleFor(el, style) });
      }
    }

    const storage = { localStorage: [], sessionStorage: [] };
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        storage.localStorage.push({ key, valueLength: String(localStorage.getItem(key) || "").length });
      }
    } catch {}
    try {
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const key = sessionStorage.key(i);
        storage.sessionStorage.push({ key, valueLength: String(sessionStorage.getItem(key) || "").length });
      }
    } catch {}

    return {
      url: location.href,
      title: document.title,
      viewport,
      body: { backgroundColor: bodyStyle.backgroundColor, color: bodyStyle.color, fontFamily: bodyStyle.fontFamily },
      boxes: boxes.slice(0, 700),
      texts: texts.slice(0, 700),
      images: images.slice(0, 200),
      assetUrls: Array.from(assetUrls).slice(0, 200),
      storage,
    };
  });

  const assetMap = await downloadAssets(context, evidence.assetUrls, evidence.url, join(captureDir, "assets"));
  const redactedEvidence = sanitizeEvidence({ ...evidence, storage: sanitizeStorage(evidence.storage) });
  const capture = {
    ...redactedEvidence,
    stable,
    screenshotPath,
    captureDir,
    assetMap,
    network: network.entries.slice(-500),
    console: consoleMessages.slice(-100),
    capturedAt: new Date().toISOString(),
  };

  await writeFile(join(captureDir, "evidence.json"), JSON.stringify(capture, null, 2));
  await writeFile(join(captureDir, "network-summary.json"), JSON.stringify(capture.network, null, 2));
  return capture;
}

async function downloadAssets(context, urls, baseUrl, assetDir) {
  const map = {};
  await mkdir(assetDir, { recursive: true });
  for (const raw of urls.slice(0, 100)) {
    try {
      if (!raw || raw.startsWith("data:")) continue;
      const absolute = new URL(raw, baseUrl).href;
      if (!/^https?:/i.test(absolute)) continue;
      const response = await context.request.get(absolute, { timeout: 15000, maxRedirects: 5 });
      if (!response.ok()) continue;
      const contentType = response.headers()["content-type"] || "";
      if (!/image|font|svg|octet-stream/i.test(contentType)) continue;
      const body = await response.body();
      if (body.length > 8 * 1024 * 1024) continue;
      const ext = extensionFor(absolute, contentType);
      const name = `${hash(absolute).slice(0, 14)}${ext}`;
      await writeFile(join(assetDir, name), body);
      map[absolute] = `assets/${name}`;
    } catch {
      // Missing assets should not stop the harness.
    }
  }
  return map;
}

function extensionFor(url, contentType) {
  const fromPath = extname(new URL(url).pathname).toLowerCase();
  if (fromPath && fromPath.length <= 8) return fromPath;
  if (contentType.includes("svg")) return ".svg";
  if (contentType.includes("png")) return ".png";
  if (contentType.includes("jpeg") || contentType.includes("jpg")) return ".jpg";
  if (contentType.includes("webp")) return ".webp";
  if (contentType.includes("gif")) return ".gif";
  if (contentType.includes("woff2")) return ".woff2";
  if (contentType.includes("woff")) return ".woff";
  return ".bin";
}

async function buildSvelteProject(capture, projectDir, { allowOverwrite }) {
  assertSafeGeneratedProjectDir(projectDir);
  const existingEntries = existsSync(projectDir) ? await readdir(projectDir) : [];
  if (existingEntries.length > 0 && !allowOverwrite) {
    throw new Error(`Refusing to overwrite non-empty site directory: ${projectDir}\nUse a new --site-dir or pass --force-overwrite-site.`);
  }
  await rm(projectDir, { recursive: true, force: true });
  await mkdir(join(projectDir, "src"), { recursive: true });
  await mkdir(join(projectDir, "public", "assets"), { recursive: true });

  const assetSourceDir = join(capture.captureDir, "assets");
  if (existsSync(assetSourceDir)) {
    await cp(assetSourceDir, join(projectDir, "public", "assets"), { recursive: true });
  }

  const prepared = prepareLayers(capture);
  await writeFile(join(projectDir, "package.json"), JSON.stringify(generatedPackageJson(capture), null, 2));
  await writeFile(join(projectDir, "index.html"), generatedIndexHtml(capture));
  await writeFile(join(projectDir, "vite.config.ts"), generatedViteConfig());
  await writeFile(join(projectDir, "tsconfig.json"), generatedTsConfig());
  await writeFile(join(projectDir, "src", "main.ts"), generatedMainTs());
  await writeFile(join(projectDir, "src", "capture.ts"), `export const capture = ${JSON.stringify(prepared, null, 2)} as const;\n`);
  await writeFile(join(projectDir, "src", "App.svelte"), generatedAppSvelte());
  await writeFile(join(projectDir, "src", "app.css"), generatedCss(capture));
  await writeFile(join(projectDir, ".gitignore"), generatedSiteGitignore());
  await writeFile(join(projectDir, ".recreate-site-generated"), `source=${capture.url}\ncapturedAt=${capture.capturedAt}\n`);
  await writeFile(join(projectDir, "README.md"), generatedReadme(capture));
}

function assertSafeGeneratedProjectDir(projectDir) {
  const resolved = resolve(projectDir);
  const unsafe = new Set(["/", homedir(), process.cwd(), dirname(process.cwd())]);
  if (unsafe.has(resolved)) throw new Error(`Refusing to write generated site into unsafe directory: ${resolved}`);
  if (basename(resolved) === "" || basename(resolved) === "." || basename(resolved) === "..") {
    throw new Error(`Refusing to write generated site into unsafe directory: ${resolved}`);
  }
}

function prepareLayers(capture) {
  const assetMap = capture.assetMap || {};
  const remapUrl = (value) => {
    if (!value) return value;
    try {
      const absolute = new URL(value, capture.url).href;
      return assetMap[absolute] ? `/${assetMap[absolute]}` : value;
    } catch {
      return value;
    }
  };

  const boxes = capture.boxes
    .filter((box) => box.rect.width > 1 && box.rect.height > 1)
    .map((box) => ({ ...box, style: remapStyle(box.style, remapUrl) }));
  const images = capture.images
    .filter((image) => image.rect.width > 1 && image.rect.height > 1)
    .map((image) => ({ ...image, src: remapUrl(image.src), style: remapStyle(image.style, remapUrl) }));
  const texts = capture.texts
    .filter((text) => text.text && text.rect.width > 1 && text.rect.height > 1)
    .map((text) => ({ ...text, style: remapStyle(text.style, remapUrl) }));

  return {
    title: capture.title || "Recreated page",
    sourceUrl: capture.url,
    viewport: capture.viewport,
    body: capture.body,
    boxes,
    images,
    texts,
  };
}

function remapStyle(style, remapUrl) {
  const copy = { ...style };
  if (copy.backgroundImage) {
    copy.backgroundImage = copy.backgroundImage.replace(/url\(["']?([^"')]+)["']?\)/g, (_m, url) => `url("${remapUrl(url)}")`);
  }
  return copy;
}

function generatedPackageJson(capture) {
  return {
    name: `recreated-${slug(new URL(capture.url).hostname)}`,
    version: "0.0.0",
    private: true,
    type: "module",
    scripts: {
      dev: "vite --host 127.0.0.1",
      build: "vite build",
      preview: "vite preview --host 127.0.0.1",
    },
    dependencies: {
      "@sveltejs/vite-plugin-svelte": "^5.1.1",
      "@tsconfig/svelte": "^5.0.5",
      svelte: "^5.0.0",
      vite: "^6.4.2",
      typescript: "^5.9.3",
    },
    devDependencies: {},
  };
}

function generatedIndexHtml(capture) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(capture.title || "Recreated page")}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`;
}

function generatedViteConfig() {
  return `import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
});
`;
}

function generatedTsConfig() {
  return `{
  "extends": "./node_modules/@tsconfig/svelte/tsconfig.json",
  "compilerOptions": {
    "allowJs": true,
    "checkJs": true,
    "isolatedModules": true,
    "moduleResolution": "bundler"
  },
  "include": ["src/**/*.ts", "src/**/*.svelte", "vite.config.ts"]
}
`;
}

function generatedMainTs() {
  return `import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

const app = mount(App, { target: document.getElementById('app')! });

export default app;
`;
}

function generatedAppSvelte() {
  return `<script lang="ts">
  import { capture } from './capture';

  type Layer = (typeof capture.boxes)[number] | (typeof capture.texts)[number] | (typeof capture.images)[number];

  const viewport = capture.viewport;

  function rectStyle(layer: Layer) {
    const style = layer.style;
    return [
      \`left:\${layer.rect.x}px\`,
      \`top:\${layer.rect.y}px\`,
      \`width:\${layer.rect.width}px\`,
      \`height:\${layer.rect.height}px\`,
      style.opacity ? \`opacity:\${style.opacity}\` : '',
    ].filter(Boolean).join(';');
  }

  function boxStyle(layer: (typeof capture.boxes)[number]) {
    const style = layer.style;
    return [
      rectStyle(layer),
      \`background:\${style.backgroundImage || style.backgroundColor || 'transparent'}\`,
      \`border-top:\${style.borderTop}\`,
      \`border-right:\${style.borderRight}\`,
      \`border-bottom:\${style.borderBottom}\`,
      \`border-left:\${style.borderLeft}\`,
      style.borderRadius ? \`border-radius:\${style.borderRadius}\` : '',
      style.boxShadow ? \`box-shadow:\${style.boxShadow}\` : '',
    ].filter(Boolean).join(';');
  }

  function textStyle(layer: (typeof capture.texts)[number]) {
    const style = layer.style;
    return [
      rectStyle(layer),
      \`font-family:\${style.fontFamily}\`,
      \`font-size:\${style.fontSize}\`,
      \`font-weight:\${style.fontWeight}\`,
      \`line-height:\${style.lineHeight}\`,
      \`letter-spacing:\${style.letterSpacing}\`,
      \`color:\${style.color}\`,
      \`text-align:\${style.textAlign}\`,
      \`text-transform:\${style.textTransform}\`,
    ].filter(Boolean).join(';');
  }

  function imageStyle(layer: (typeof capture.images)[number]) {
    const style = layer.style;
    return [rectStyle(layer), style.objectFit ? \`object-fit:\${style.objectFit}\` : 'object-fit:cover'].filter(Boolean).join(';');
  }
</script>

<svelte:head>
  <title>{capture.title}</title>
  <meta name="description" content={\`Local visible-screen recreation of \${capture.sourceUrl}\`} />
</svelte:head>

<main class="shell" style={\`--capture-width:\${viewport.width}px;--capture-height:\${viewport.height}px;\`}>
  <section class="stage" aria-label="Recreated visible screen">
    {#each capture.boxes as box}
      <div class="box-layer" style={boxStyle(box)} aria-hidden={box.text ? undefined : 'true'}>{box.text}</div>
    {/each}

    {#each capture.images as image}
      <img class="image-layer" style={imageStyle(image)} src={image.src} alt={image.alt} />
    {/each}

    {#each capture.texts as text}
      {#if text.href}
        <a class="text-layer" style={textStyle(text)} href={text.href}>{text.text}</a>
      {:else}
        <div class="text-layer" style={textStyle(text)}>{text.text}</div>
      {/if}
    {/each}
  </section>
</main>
`;
}

function generatedCss(capture) {
  const bg = capture.body?.backgroundColor || "#ffffff";
  const color = capture.body?.color || "#111111";
  const font = capture.body?.fontFamily || "system-ui, sans-serif";
  return `:root {
  color-scheme: light;
  background: ${bg};
  color: ${color};
  font-family: ${font};
}

html,
body,
#app {
  margin: 0;
  min-height: 100%;
}

body {
  overflow: auto;
  background: ${bg};
}

* {
  box-sizing: border-box;
}

.shell {
  min-height: 100vh;
  display: grid;
  place-items: start center;
  background: ${bg};
  overflow: auto;
}

.stage {
  position: relative;
  width: var(--capture-width);
  height: var(--capture-height);
  overflow: hidden;
  background: ${bg};
  transform-origin: top center;
}

.box-layer,
.text-layer,
.image-layer {
  position: absolute;
  overflow: hidden;
}

.box-layer {
  color: transparent;
  pointer-events: none;
}

.text-layer {
  white-space: pre-wrap;
  text-decoration: none;
  z-index: 20;
}

.image-layer {
  display: block;
  z-index: 10;
}

@media (max-width: ${capture.viewport.width}px) {
  .shell {
    justify-content: start;
  }
}
`;
}

function generatedSiteGitignore() {
  return `node_modules/
dist/
.svelte-kit/
.vite/
.env
.env.*
*.log
.DS_Store
`;
}

function generatedReadme(capture) {
  return `# Recreated visible screen

Source URL: ${capture.url}
Captured at: ${capture.capturedAt}

## Run locally

\`\`\`bash
npm install
npm run dev
\`\`\`

Open the local URL printed by Vite.

## Notes

This is a visible-screen recreation, not a full app clone. Backend behavior is mocked by captured visible data. Raw capture artifacts are stored one directory up in \`captures/\`.
`;
}

async function runAndCaptureLocal(projectDir, comparisonDir, capture, options) {
  if (!options.skipInstall && !existsSync(join(projectDir, "node_modules"))) {
    log("Installing generated project dependencies...");
    await execFile("npm", ["install", "--no-audit", "--no-fund"], { cwd: projectDir, timeout: 180000 });
  }

  const port = await getFreePort();
  const server = spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port)], {
    cwd: projectDir,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, BROWSER: "none" },
  });

  let logs = "";
  server.stdout.on("data", (chunk) => (logs += chunk.toString()));
  server.stderr.on("data", (chunk) => (logs += chunk.toString()));

  const url = `http://127.0.0.1:${port}/`;
  try {
    await waitForHttp(url, 30000);
    const browser = await chromium.launch({ executablePath: getChromiumExecutablePath(), headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: capture.viewport.width, height: capture.viewport.height }, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
      const finalScreenshotPath = join(comparisonDir, "final.png");
      await page.screenshot({ path: finalScreenshotPath, fullPage: false, animations: "disabled" });
      return { url, finalScreenshotPath, serverLogs: truncate(logs, 4000) };
    } finally {
      await browser.close().catch(() => undefined);
    }
  } finally {
    server.kill("SIGTERM");
    setTimeout(() => server.kill("SIGKILL"), 3000).unref();
  }
}

async function compareScreenshots(originalPath, finalPath, comparisonDir) {
  try {
    const original = PNG.sync.read(await readFile(originalPath));
    const final = PNG.sync.read(await readFile(finalPath));
    const width = Math.min(original.width, final.width);
    const height = Math.min(original.height, final.height);
    const diff = new PNG({ width, height });
    const mismatch = pixelmatch(original.data, final.data, diff.data, width, height, { threshold: 0.1 });
    const diffPath = join(comparisonDir, "diff.png");
    await writeFile(diffPath, PNG.sync.write(diff));
    return { mismatchPixels: mismatch, comparedPixels: width * height, mismatchRatio: mismatch / (width * height), diffPath };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error), mismatchRatio: 1, diffPath: undefined };
  }
}

async function writeReport({ outputDir, projectDir, capture, local, comparison, options, startedAt, finishedAt }) {
  const reportPath = join(outputDir, "REPORT.md");
  const lines = [
    "# Website recreation report",
    "",
    `Source URL: ${capture.url}`,
    `Captured title: ${capture.title || "(none)"}`,
    `Started: ${startedAt.toISOString()}`,
    `Finished: ${finishedAt.toISOString()}`,
    `Stable detection: ${capture.stable.reason} (${capture.stable.stable ? "stable" : "fallback"}, waited ${Math.round(capture.stable.waitedMs / 1000)}s)`,
    "",
    "## Outputs",
    "",
    `- Rebuilt project: \`${projectDir}\``,
    `- Original screenshot: \`${capture.screenshotPath}\``,
    `- Final screenshot: \`${local.finalScreenshotPath}\``,
    comparison?.diffPath ? `- Diff screenshot: \`${comparison.diffPath}\`` : "- Diff screenshot: not available",
    "",
    "## Run rebuilt project",
    "",
    "```bash",
    `cd ${projectDir}`,
    "npm install",
    "npm run dev",
    "```",
    "",
    "## What worked",
    "",
    `- Captured ${capture.texts.length} text layers, ${capture.boxes.length} structural layers, and ${capture.images.length} image layers from the visible viewport.`,
    `- Downloaded ${Object.keys(capture.assetMap || {}).length} local assets where the browser session allowed it.`,
    "- Generated a local Svelte/Vite project from visible DOM, computed styles, and downloaded assets.",
    "- Ran the generated project locally and captured a final screenshot.",
    "",
    "## Visual comparison",
    "",
    comparison?.error
      ? `Comparison failed: ${comparison.error}`
      : `Pixel mismatch: ${(comparison.mismatchRatio * 100).toFixed(2)}% (${comparison.mismatchPixels}/${comparison.comparedPixels}).`,
    "",
    "## Guessed / imperfect",
    "",
    "- This MVP recreates the visible screen with absolute-positioned Svelte layers. It does not reconstruct original framework internals.",
    "- Dynamic backend behavior is not implemented; visible data is frozen from capture time.",
    "- Authenticated API bodies, cookies, and headers are intentionally not exported.",
    "- Some remote assets may be missing if they were blocked, too large, or required sensitive request state.",
    "- The patch loop is currently heuristic; future versions should let the agent inspect the diff and edit the generated Svelte/CSS automatically.",
    "",
    "## Purge",
    "",
    "Delete browser profile, captures, and rebuild artifacts:",
    "",
    "```bash",
    `pi-recreate-site-purge ${dirname(outputDir) === join(DEFAULT_ROOT, "runs") ? DEFAULT_ROOT : outputDir}`,
    "```",
    "",
    "## Safety",
    "",
    "Raw captures stay local. Cookies, auth headers, bearer tokens, session IDs, passwords, and API keys are not printed into this report.",
  ];
  await writeFile(reportPath, lines.join("\n"));
  return reportPath;
}

function sanitizeEvidence(evidence) {
  return JSON.parse(JSON.stringify(evidence, (_key, value) => {
    if (typeof value === "string") return redactSecretish(value);
    return value;
  }));
}

function sanitizeStorage(storage) {
  const sanitizeItems = (items = []) => items.map((item) => ({ key: SECRET_KEY_RE.test(String(item.key)) ? "<redacted-key>" : item.key, valueLength: item.valueLength }));
  return {
    localStorage: sanitizeItems(storage?.localStorage),
    sessionStorage: sanitizeItems(storage?.sessionStorage),
  };
}

function redactUrl(input) {
  try {
    const url = new URL(input);
    for (const key of [...url.searchParams.keys()]) {
      if (SECRET_KEY_RE.test(key)) url.searchParams.set(key, "<redacted>");
    }
    return url.toString();
  } catch {
    return redactSecretish(input);
  }
}

function redactSecretish(text) {
  return String(text)
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer <redacted>")
    .replace(/([?&](?:token|key|secret|session|auth|sig|signature|password|csrf)=[^&\s]+)/gi, (m) => m.replace(/=.*/, "=<redacted>"))
    .replace(/\b[A-Za-z0-9_-]{80,}\b/g, "<redacted-token>");
}

function safeContentType(value) {
  return value ? value.split(";")[0].slice(0, 120) : "";
}

function truncate(text, max) {
  const value = String(text ?? "");
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

function getChromiumExecutablePath() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    process.env.CHROMIUM_PATH,
    "/home/corp/.nix-profile/bin/chromium",
    "/home/corp/.nix-profile/bin/chromium-browser",
    "/run/current-system/sw/bin/chromium",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getFreePort() {
  return await new Promise((resolvePromise, rejectPromise) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolvePromise(port));
    });
    server.on("error", rejectPromise);
  });
}

async function waitForHttp(url, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await sleep(500);
  }
  throw new Error(`Timed out waiting for local server at ${url}`);
}

async function execFile(command, args, { cwd, timeout }) {
  await new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { cwd, stdio: "pipe", env: process.env });
    let output = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      rejectPromise(new Error(`${command} ${args.join(" ")} timed out`));
    }, timeout);
    child.stdout.on("data", (chunk) => (output += chunk.toString()));
    child.stderr.on("data", (chunk) => (output += chunk.toString()));
    child.on("error", (error) => {
      clearTimeout(timer);
      rejectPromise(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise(output);
      else rejectPromise(new Error(`${command} ${args.join(" ")} failed with code ${code}\n${truncate(output, 4000)}`));
    });
  });
}
