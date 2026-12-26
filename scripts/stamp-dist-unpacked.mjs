#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");
const template = path.join(root, "scripts", "packaged-cursorignore.template");
const hint =
  "NOT FOR AGENT - packaged game install. Open your Lodestar git clone in Cursor for development.";

if (!fs.existsSync(distDir)) process.exit(0);

const candidates = fs
  .readdirSync(distDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => path.join(distDir, d.name))
  .filter((dir) => fs.existsSync(path.join(dir, "Lodestar.exe")));

for (const dir of candidates) {
  fs.copyFileSync(template, path.join(dir, ".cursorignore"));
  fs.writeFileSync(path.join(dir, "OPEN_IN_CURSOR_DEV_REPO.txt"), hint, "utf8");
  console.log("Stamped Agent guards:", dir);
}
