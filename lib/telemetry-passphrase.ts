import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { lodestarDataDir } from "@/lib/data-dir";

const FILE = "telemetry-passphrase.json";
const PASSPHRASE = /^[\x20-\x7E]{1,128}$/;

function filePath() {
  return path.join(lodestarDataDir(), FILE);
}

export function isTelemetryPassphrase(value: string): boolean {
  return PASSPHRASE.test(value);
}

export async function telemetryPassphraseSaved(): Promise<boolean> {
  return (await readTelemetryPassphrase()) !== null;
}

export async function readTelemetryPassphrase(): Promise<string | null> {
  try {
    const parsed = JSON.parse(await readFile(filePath(), "utf8")) as { passphrase?: string };
    const passphrase = parsed.passphrase?.trim() ?? "";
    return isTelemetryPassphrase(passphrase) ? passphrase : null;
  } catch {
    return null;
  }
}

export async function saveTelemetryPassphrase(passphrase: string) {
  if (!isTelemetryPassphrase(passphrase)) {
    throw new Error("Passphrase must be 1 to 128 plain characters");
  }
  await mkdir(lodestarDataDir(), { recursive: true, mode: 0o700 });
  await writeFile(filePath(), JSON.stringify({ passphrase }), { mode: 0o600 });
}

export async function clearTelemetryPassphrase() {
  try {
    await unlink(filePath());
  } catch {
    // A missing file is already clear.
  }
}
