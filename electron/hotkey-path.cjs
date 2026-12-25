const fs = require("node:fs");
const path = require("node:path");

function unpackedAsarPath(filePath) {
  return String(filePath || "").replace(/([\\/])app\.asar([\\/])/g, "$1app.asar.unpacked$2");
}

function insideAsar(filePath) {
  return /[\\/]app\.asar[\\/]/.test(String(filePath || ""));
}

function copyScriptOutOfAsar(bundledPath, userDataDir, folder, fileName) {
  if (!userDataDir) return null;
  const destDir = path.join(userDataDir, folder);
  const dest = path.join(destDir, fileName);
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(dest, fs.readFileSync(bundledPath));
  return dest;
}

function resolvePackagedScript(bundledPath, userDataDir, folder, fileName) {
  const unpacked = unpackedAsarPath(bundledPath);
  if (unpacked && unpacked !== bundledPath && fs.existsSync(unpacked)) return unpacked;
  if (!bundledPath || !fs.existsSync(bundledPath)) return null;
  if (!insideAsar(bundledPath)) return bundledPath;
  return copyScriptOutOfAsar(bundledPath, userDataDir, folder, fileName);
}

function resolveHotkeyHookScript(bundledPath, userDataDir) {
  return resolvePackagedScript(bundledPath, userDataDir, "hotkey", "hotkey-hook.ps1");
}

function resolvePressKeyScript(bundledPath, userDataDir) {
  return resolvePackagedScript(bundledPath, userDataDir, "press-key", "press-key.ps1");
}

module.exports = { resolveHotkeyHookScript, resolvePressKeyScript, unpackedAsarPath };
