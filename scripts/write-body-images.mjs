import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const payload = JSON.parse(await readFile(path.join(root, "data", "body-images.json"), "utf8"));
const dir = path.join(root, "public", "bodies");
await mkdir(dir, { recursive: true });
for (const [name, encoded] of Object.entries(payload)) {
  await writeFile(path.join(dir, name), Buffer.from(String(encoded), "base64"));
}
console.log(`Wrote ${Object.keys(payload).length} planet and moon images`);
