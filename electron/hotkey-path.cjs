const fs = require("node:fs");
const path = require("node:path");

function unpackedAsarPath(filePath) {
  return String(filePath || "").replace(/([\\/])app\.asar([\\/])/g, "$1app.asar.unpacked$2");
}

function insideAsar(filePath) {
  return /[\\/]app\.asar[\\/]/.test(String(filePath || ""));
}

function copyHookOutOfAsar(bundledPath, userDataDir) {
  if (!userDataDir) return null;
  const destDir = path.join(userDataDir, "hotkey");
  const dest = path.join(destDir, "hotkey-hook.ps1");
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(dest, fs.readFileSync(bundledPath));
  return dest;
}

function resolveHotkeyHookScript(bundledPath, userDataDir) {
  const unpacked = unpackedAsarPath(bundledPath);
  if (unpacked && unpacked !== bundledPath && fs.existsSync(unpacked)) return unpacked;
  if (!bundledPath || !fs.existsSync(bundledPath)) return null;
  if (!insideAsar(bundledPath)) return bundledPath;
  return copyHookOutOfAsar(bundledPath, userDataDir);
}

module.exports = { resolveHotkeyHookScript, unpackedAsarPath };
