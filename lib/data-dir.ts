import os from "node:os";
import path from "node:path";

export function lodestarDataDir(): string {
  const configured = process.env.LODESTAR_DATA_DIR?.trim();
  return configured || path.join(os.homedir(), ".lodestar");
}
