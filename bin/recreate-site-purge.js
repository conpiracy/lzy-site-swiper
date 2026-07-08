#!/usr/bin/env node
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { homedir } from "node:os";

const args = process.argv.slice(2);
const target = args[0] ? resolve(args[0]) : join(homedir(), ".pi-recreate-site");

if (target === "/" || target.length < 8) {
  console.error(`Refusing to purge suspicious path: ${target}`);
  process.exit(1);
}

await rm(target, { recursive: true, force: true });
console.log(`Purged ${target}`);
