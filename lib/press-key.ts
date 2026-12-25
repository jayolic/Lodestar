import { spawn } from "node:child_process";
import path from "node:path";
import { normalizeGameKey } from "@/lib/game-keys";

export async function pressGameKey(rawKey: string): Promise<{ ok: boolean; error?: string }> {
  const key = normalizeGameKey(rawKey);
  if (!key) return { ok: false, error: "Use a letter, number, F1–F12, or a named key such as SPACE." };
  if (process.platform !== "win32") {
    return { ok: false, error: "Key presses run on the Windows Lodestar app." };
  }
  const script = path.join(process.cwd(), "electron", "press-key.ps1");
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", script, "-Key", key],
      { windowsHide: true },
    );
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error("Windows did not press that key."));
    });
  });
  return { ok: true };
}
