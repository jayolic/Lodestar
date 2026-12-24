import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const output = path.join(root, "desktop-standalone");

if (!existsSync(path.join(standalone, "server.js"))) {
  throw new Error("Next standalone output is missing. Run next build first.");
}

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(standalone, output, { recursive: true });
cpSync(path.join(root, "public"), path.join(output, "public"), { recursive: true });
cpSync(path.join(root, ".next", "static"), path.join(output, ".next", "static"), { recursive: true });
cpSync(path.join(root, "vendor", "sc-telemetry"), path.join(output, "vendor", "sc-telemetry"), {
  recursive: true,
});

console.log(`Prepared desktop server in ${output}`);
