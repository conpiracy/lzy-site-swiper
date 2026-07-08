# AGENTS.md

## Mission

Rebuild the Pi package that can recreate a website from what the user is seeing in a dedicated browser.

The package should run like an autonomous harness, not a supervised assistant.

The user opens a browser, logs in if needed, navigates to the screen they want copied, and leaves. The system captures what matters, rebuilds the interface, compares the result, patches it, and produces a working local recreation with a short report.

## Product Standard

The user should be able to run:

```bash
pi recreate-site <url>
```

The package should launch a dedicated persistent browser, watch the session, detect the final stable screen, capture enough evidence, rebuild the visible interface, run it locally, compare it against the original, patch it repeatedly, and save the result.

The user should not need to understand DevTools, cookies, headers, HAR files, Playwright, CDP, or browser internals.

## Core Principle

Do not build a scraper.

Do not build MCP.

Do not build a general browser automation framework.

Build a self-sufficient website recreation harness.

The browser already receives the code, assets, styles, data, and rendered state. The package’s job is to expose that to the agent in a useful form and let the agent rebuild from it.

## Autonomy Rule

Assume the user is away.

Do not stop to ask questions unless the task is impossible without human action, such as login, 2FA, CAPTCHA, or choosing the target screen.

When uncertain, make the best reasonable decision, continue, and document the uncertainty in the final report.

A completed imperfect rebuild is better than a stalled perfect plan.

## Intended Flow

```txt
open dedicated browser
→ user logs in and navigates
→ background watcher collects browser evidence
→ system detects stable final screen
→ capture current page
→ summarize what matters
→ build local recreation
→ run it
→ screenshot it
→ compare against original
→ patch automatically
→ finish with working files and report
```

## Implementation Direction

Use a dedicated headed browser with persistent session storage.

Playwright or direct CDP can be used internally, but the package should expose simple Pi commands, not browser-framework concepts.

The package should capture whatever is useful for reconstruction: screenshot, DOM, styles, assets, network activity, storage, console logs, and visible data. The exact capture format is an implementation detail. Choose whatever makes the agent most effective.

## Rebuild Direction

Default to recreating the current visible screen, not the entire website.

Default to Svelte unless the user requests another target.

Mock backend behavior using captured visible data and API shapes.

Prioritize visual fidelity over internal app correctness.

The first version should be allowed to be rough. The loop should improve it by comparing the generated page against the original screenshot and patching the differences.

## What Matters

The rebuild should get these right:

* structure
* spacing
* typography
* colors
* component hierarchy
* visible data
* assets
* responsive basics

Do not waste time perfectly cloning implementation details that do not affect the visible result.

## What To Avoid

Avoid turning this into a giant crawler.

Avoid asking the user for technical input.

Avoid dumping huge raw artifacts into the model without summarizing them.

Avoid exposing secrets, cookies, tokens, or auth headers.

Avoid stopping because some asset, API body, or style detail is missing.

Avoid optimizing for elegance before the end-to-end loop works.

## Safety

Authenticated captures are sensitive.

Keep raw captures local.

Redact secrets before giving data to the model.

Never print cookies, auth headers, bearer tokens, session IDs, passwords, or API keys into normal logs or briefs.

Provide a purge command that deletes the browser profile, captures, and rebuild artifacts.

## Success Criteria

The package works when a non-technical user can:

```txt
run one command
log in normally
leave the browser on the desired screen
walk away
come back to a working local recreation
```

The final output must include:

* the rebuilt project
* instructions to run it
* original screenshot
* final screenshot
* a short honest report describing what worked, what was guessed, and what remains imperfect

## Taste

Bias toward simple, durable machinery.

Use the browser as the source of truth.

Let the agent figure out low-level details.

Keep the harness small.

Make the loop work before making it fancy.
