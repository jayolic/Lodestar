import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const output = path.join(root, "desktop-standalone");

if (!existsSync(path.join(standalone, "server.js"))) {
  throw new Error("Next standalone output is missing. Run next build first.");
}

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(standalone, output, { recursive: true, dereference: true });
cpSync(path.join(root, "public"), path.join(output, "public"), { recursive: true });
cpSync(path.join(root, ".next", "static"), path.join(output, ".next", "static"), { recursive: true });
cpSync(path.join(root, "vendor", "sc-telemetry"), path.join(output, "vendor", "sc-telemetry"), {
  recursive: true,
});

const modules = path.join(output, "node_modules");
if (!existsSync(modules)) {
  throw new Error("Standalone server dependencies are missing.");
}
// electron-builder drops a folder named node_modules from extra resources.
renameSync(modules, path.join(output, "modules"));
writeFileSync(
  path.join(output, "boot.cjs"),
  `const path = require("node:path");
const Module = require("node:module");
const modules = path.join(__dirname, "modules");
process.env.NODE_PATH = [modules, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
Module._initPaths();
require("./server.js");
`,
);

console.log(`Prepared desktop server in ${output}`);
