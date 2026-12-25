const { app } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const LATEST_RELEASE_URL = "https://api.github.com/repos/jayolic/Lodestar/releases/latest";
const RELEASES_PAGE = "https://github.com/jayolic/Lodestar/releases";

function normalizeVersion(value) {
  return String(value || "").trim().replace(/^v/i, "");
}

function compareVersions(left, right) {
  const a = normalizeVersion(left).split(".").map((part) => Number.parseInt(part, 10) || 0);
  const b = normalizeVersion(right).split(".").map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const delta = (a[index] || 0) - (b[index] || 0);
    if (delta !== 0) return delta > 0 ? 1 : -1;
  }
  return 0;
}

async function checkForUpdate() {
  const currentVersion = app.getVersion();
  const response = await fetch(LATEST_RELEASE_URL, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "Lodestar",
    },
  });
  if (response.status === 404 || response.status === 401 || response.status === 403) {
    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      canInstall: false,
      releaseUrl: RELEASES_PAGE,
      httpStatus: response.status,
      checkedUrl: LATEST_RELEASE_URL,
      message:
        "GitHub did not return the latest Lodestar release. A private repository hides that release unless the request is signed in. Lodestar does not store a GitHub token. After jayolic/Lodestar and its release are public, this check can read the release and install the Windows zip.",
    };
  }
  if (!response.ok) {
    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      canInstall: false,
      releaseUrl: RELEASES_PAGE,
      httpStatus: response.status,
      checkedUrl: LATEST_RELEASE_URL,
      message: `GitHub release check failed with status ${response.status}.`,
    };
  }
  const body = await response.json();
  const latestVersion = normalizeVersion(body.tag_name);
  const assetName = `Lodestar-${latestVersion}-windows.zip`;
  const asset = (body.assets || []).find((item) => item.name === assetName) || null;
  const newer = compareVersions(latestVersion, currentVersion) > 0;
  return {
    currentVersion,
    latestVersion,
    updateAvailable: newer,
    canInstall: newer && Boolean(asset) && process.platform === "win32" && app.isPackaged,
    releaseUrl: body.html_url || RELEASES_PAGE,
    assetUrl: asset ? asset.browser_download_url : null,
    assetName: asset ? asset.name : null,
    httpStatus: response.status,
    checkedUrl: LATEST_RELEASE_URL,
    message: newer
      ? asset
        ? `Lodestar ${latestVersion} is available.`
        : `Lodestar ${latestVersion} is published, but the Windows zip is missing.`
      : `Lodestar ${currentVersion} is the latest release.`,
  };
}

async function downloadFile(url, destination) {
  const response = await fetch(url, {
    headers: { "user-agent": "Lodestar", accept: "application/octet-stream" },
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`Download failed with status ${response.status}.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(destination, bytes);
}

function writeWindowsInstaller(zipPath, installDir, pid) {
  const scriptPath = path.join(os.tmpdir(), "lodestar-apply-update.ps1");
  const stage = path.join(os.tmpdir(), "lodestar-update-stage");
  const script = `
$ErrorActionPreference = "Stop"
$pidToWait = ${pid}
$zip = ${JSON.stringify(zipPath)}
$dest = ${JSON.stringify(installDir)}
$stage = ${JSON.stringify(stage)}
while (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 1 }
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
Expand-Archive -Path $zip -DestinationPath $stage -Force
Copy-Item -Path (Join-Path $stage "*") -Destination $dest -Recurse -Force
Start-Process -FilePath (Join-Path $dest "Lodestar.exe")
`;
  fs.writeFileSync(scriptPath, script);
  return scriptPath;
}

async function installUpdate() {
  const check = await checkForUpdate();
  if (!check.updateAvailable || !check.assetUrl) return { ...check, installed: false };
  if (process.platform !== "win32" || !app.isPackaged) {
    return {
      ...check,
      installed: false,
      message: `${check.message} Installing the Windows zip needs the packaged Windows app.`,
    };
  }
  const zipPath = path.join(os.tmpdir(), check.assetName);
  await downloadFile(check.assetUrl, zipPath);
  const scriptPath = writeWindowsInstaller(zipPath, path.dirname(process.execPath), process.pid);
  spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath], {
    detached: true,
    stdio: "ignore",
  }).unref();
  setTimeout(() => app.quit(), 400);
  return { ...check, installed: true, message: `Installing Lodestar ${check.latestVersion}. Quit Lodestar from the tray if it is still running.` };
}

module.exports = { checkForUpdate, installUpdate };
