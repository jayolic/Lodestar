import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);
const { resolveHotkeyHookScript, resolvePressKeyScript, unpackedAsarPath } = require("../electron/hotkey-path.cjs") as {
  resolveHotkeyHookScript: (bundledPath: string, userDataDir: string) => string | null;
  resolvePressKeyScript: (bundledPath: string, userDataDir: string) => string | null;
  unpackedAsarPath: (filePath: string) => string;
};
const { mainWindowHotkeyAction } = require("../electron/main-window-hotkey.cjs") as {
  mainWindowHotkeyAction: (state: { exists?: boolean; visible?: boolean; minimized?: boolean }) => string;
};

test("asar hook paths rewrite to the unpacked folder", () => {
  const bundled = path.join("C:", "Lodestar", "resources", "app.asar", "electron", "hotkey-hook.ps1");
  assert.equal(
    unpackedAsarPath(bundled),
    path.join("C:", "Lodestar", "resources", "app.asar.unpacked", "electron", "hotkey-hook.ps1"),
  );
});

test("the unpacked hook file is preferred over the asar copy", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "lodestar-hook-unpacked-"));
  try {
    const unpacked = path.join(dir, "app.asar.unpacked", "electron", "hotkey-hook.ps1");
    await mkdir(path.dirname(unpacked), { recursive: true });
    await writeFile(unpacked, "unpacked-hook");
    const bundled = path.join(dir, "app.asar", "electron", "hotkey-hook.ps1");
    assert.equal(resolveHotkeyHookScript(bundled, path.join(dir, "user-data")), unpacked);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a hook sitting inside a real asar folder is copied to user data", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "lodestar-hook-copy-"));
  try {
    const bundled = path.join(dir, "app.asar", "electron", "hotkey-hook.ps1");
    await mkdir(path.dirname(bundled), { recursive: true });
    await writeFile(bundled, "packed-hook");
    const userData = path.join(dir, "user-data");
    const resolved = resolveHotkeyHookScript(bundled, userData);
    assert.equal(resolved, path.join(userData, "hotkey", "hotkey-hook.ps1"));
    assert.equal(await readFile(resolved as string, "utf8"), "packed-hook");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a press-key script inside a real asar folder is copied to user data", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "lodestar-press-copy-"));
  try {
    const bundled = path.join(dir, "app.asar", "electron", "press-key.ps1");
    await mkdir(path.dirname(bundled), { recursive: true });
    await writeFile(bundled, "press-key");
    const userData = path.join(dir, "user-data");
    const resolved = resolvePressKeyScript(bundled, userData);
    assert.equal(resolved, path.join(userData, "press-key", "press-key.ps1"));
    assert.equal(await readFile(resolved as string, "utf8"), "press-key");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("F7 minimizes an open main window and opens one that is closed or hidden", () => {
  assert.equal(mainWindowHotkeyAction({ exists: true, visible: true, minimized: false }), "minimize");
  assert.equal(mainWindowHotkeyAction({ exists: true, visible: false, minimized: false }), "show");
  assert.equal(mainWindowHotkeyAction({ exists: true, visible: true, minimized: true }), "show");
  assert.equal(mainWindowHotkeyAction({ exists: false, visible: false, minimized: false }), "show");
});

test("a development hook path is used as-is", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "lodestar-hook-dev-"));
  try {
    const bundled = path.join(dir, "electron", "hotkey-hook.ps1");
    await mkdir(path.dirname(bundled), { recursive: true });
    await writeFile(bundled, "dev-hook");
    assert.equal(resolveHotkeyHookScript(bundled, path.join(dir, "user-data")), bundled);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
