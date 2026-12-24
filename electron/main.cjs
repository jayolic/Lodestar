const { app, BrowserWindow, dialog, globalShortcut, ipcMain, screen, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const CHANNELS = ["LIVE", "HOTFIX", "PTU", "EPTU", "TECH-PREVIEW"];

const OVERLAY_HOTKEY = "CommandOrControl+Shift+L";

let mainWindow = null;
let overlayWindow = null;
let overlayConsole = null;
let serverProcess = null;
let serverLog = "";
let serverUrl = null;
let watchPath = null;
let watchOffset = 0;
let watchTimer = null;
let watchText = "";
let pendingChunks = [];
let quitting = false;

function standaloneDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, "standalone");
  return path.join(__dirname, "..", "desktop-standalone");
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

function waitForServer(url, timeoutMs = 30000, hasExited = () => false) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const request = http.get(url, (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) {
          resolve();
          return;
        }
        retry();
      });
      request.on("error", retry);
    };
    const retry = () => {
      if (hasExited() || Date.now() - started > timeoutMs) {
        reject(new Error("Lodestar could not start its local server."));
        return;
      }
      setTimeout(tick, 250);
    };
    tick();
  });
}

async function startServer() {
  if (process.env.LODESTAR_DEV_URL) {
    serverUrl = process.env.LODESTAR_DEV_URL;
    await waitForServer(serverUrl);
    return;
  }

  const dir = standaloneDir();
  const boot = path.join(dir, "boot.cjs");
  const serverJs = path.join(dir, "server.js");
  const entry = fs.existsSync(boot) ? boot : serverJs;
  if (!fs.existsSync(serverJs) || (app.isPackaged && !fs.existsSync(path.join(dir, "modules", "next", "package.json")))) {
    throw new Error("Lodestar server files are missing from this install.");
  }

  const port = await freePort();
  serverUrl = `http://127.0.0.1:${port}`;
  serverLog = "";
  let exited = false;
  serverProcess = spawn(process.execPath, [entry], {
    cwd: dir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      NODE_ENV: "production",
    },
    stdio: "pipe",
  });
  const remember = (chunk) => {
    serverLog = `${serverLog}${chunk.toString("utf8")}`.slice(-1200);
  };
  serverProcess.stdout.on("data", remember);
  serverProcess.stderr.on("data", remember);
  serverProcess.on("exit", (code) => {
    exited = true;
    if (code && mainWindow && !mainWindow.isDestroyed()) {
      dialog.showErrorBox("Lodestar stopped", "The local Lodestar server exited unexpectedly.");
    }
  });
  try {
    await waitForServer(serverUrl, 30000, () => exited);
  } catch (error) {
    const detail = serverLog.trim();
    throw new Error(detail ? `${error.message}\n\n${detail}` : error.message);
  }
}

function candidateLogs() {
  const found = [];
  if (process.env.LODESTAR_GAME_LOG) found.push(process.env.LODESTAR_GAME_LOG);
  if (process.platform === "win32") {
    const roots = [process.env.ProgramFiles, "C:\\Program Files"].filter(Boolean);
    for (const root of roots) {
      for (const channel of CHANNELS) {
        found.push(path.join(root, "Roberts Space Industries", "StarCitizen", channel, "Game.log"));
      }
    }
  }
  return [...new Set(found)];
}

function findDefaultLog() {
  return candidateLogs().find((file) => fs.existsSync(file)) ?? null;
}

function sendChunk(chunk) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("log-chunk", chunk);
    return;
  }
  pendingChunks.push(chunk);
}

function flushChunks() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  for (const chunk of pendingChunks) mainWindow.webContents.send("log-chunk", chunk);
  pendingChunks = [];
}

function readWatch() {
  if (!watchPath) return;
  let stat;
  try {
    stat = fs.statSync(watchPath);
  } catch {
    return;
  }
  if (stat.size < watchOffset) {
    watchOffset = 0;
    watchText = "";
    sendChunk({ path: watchPath, text: "", reset: true });
  }
  if (stat.size === watchOffset) return;
  const length = stat.size - watchOffset;
  const buffer = Buffer.alloc(length);
  const fd = fs.openSync(watchPath, "r");
  try {
    fs.readSync(fd, buffer, 0, length, watchOffset);
  } finally {
    fs.closeSync(fd);
  }
  watchOffset = stat.size;
  const text = buffer.toString("utf8");
  watchText += text;
  sendChunk({ path: watchPath, text, reset: false });
}

function stopWatch() {
  if (watchTimer) clearInterval(watchTimer);
  watchTimer = null;
  watchPath = null;
  watchOffset = 0;
  watchText = "";
}

function startWatch(filePath) {
  stopWatch();
  watchPath = filePath;
  watchOffset = 0;
  readWatch();
  watchTimer = setInterval(readWatch, 1500);
  return { path: filePath };
}

function windowPreferences() {
  return {
    preload: path.join(__dirname, "preload.cjs"),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  };
}

function attachNavigation(window) {
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!serverUrl || !url.startsWith(serverUrl)) event.preventDefault();
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    title: "Lodestar",
    backgroundColor: "#070b10",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: windowPreferences(),
  });
  attachNavigation(mainWindow);
  mainWindow.on("close", (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow?.hide();
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.webContents.on("did-finish-load", () => flushChunks());
  mainWindow.on("page-title-updated", (event) => {
    event.preventDefault();
    mainWindow?.setTitle("Lodestar");
  });
  void mainWindow.loadURL(serverUrl);
}

function keepAbove(window) {
  try {
    window.setAlwaysOnTop(true, "screen-saver");
  } catch {
    window.setAlwaysOnTop(true);
  }
}

function openOverlayStage() {
  if (!serverUrl) return;
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.show();
    return;
  }
  const area = screen.getPrimaryDisplay().bounds;
  overlayWindow = new BrowserWindow({
    x: area.x,
    y: area.y,
    width: area.width,
    height: area.height,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    fullscreenable: false,
    title: "Lodestar overlay",
    backgroundColor: "#00000000",
    alwaysOnTop: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: windowPreferences(),
  });
  keepAbove(overlayWindow);
  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  attachNavigation(overlayWindow);
  overlayWindow.on("closed", () => {
    overlayWindow = null;
  });
  void overlayWindow.loadURL(`${serverUrl}/overlay`);
}

function openOverlayConsole() {
  if (!serverUrl) return;
  openOverlayStage();
  if (overlayConsole && !overlayConsole.isDestroyed()) {
    overlayConsole.show();
    overlayConsole.focus();
    return;
  }
  overlayConsole = new BrowserWindow({
    width: 420,
    height: 760,
    minWidth: 340,
    minHeight: 480,
    title: "Lodestar overlay",
    backgroundColor: "#070b10",
    autoHideMenuBar: true,
    alwaysOnTop: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: windowPreferences(),
  });
  keepAbove(overlayConsole);
  attachNavigation(overlayConsole);
  overlayConsole.on("closed", () => {
    overlayConsole = null;
  });
  overlayConsole.on("page-title-updated", (event) => {
    event.preventDefault();
    overlayConsole?.setTitle("Lodestar overlay");
  });
  void overlayConsole.loadURL(`${serverUrl}/overlay/console`);
}

function toggleOverlayConsole() {
  if (overlayConsole && !overlayConsole.isDestroyed() && overlayConsole.isVisible()) {
    overlayConsole.hide();
    return;
  }
  openOverlayConsole();
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function registerIpc() {
  ipcMain.handle("watch-status", () => (watchPath ? { path: watchPath } : null));
  ipcMain.handle("log-snapshot", () => (watchPath ? { path: watchPath, text: watchText } : null));
  ipcMain.handle("stop-watch", () => {
    stopWatch();
    return null;
  });
  ipcMain.handle("open-overlay", () => {
    openOverlayConsole();
    return Boolean(overlayConsole);
  });
  ipcMain.handle("show-main", () => {
    showMainWindow();
    return true;
  });
  ipcMain.handle("quit-app", () => {
    quitting = true;
    app.quit();
    return true;
  });
  ipcMain.handle("overlay-interactive", (_event, interactive) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return false;
    overlayWindow.setIgnoreMouseEvents(!interactive, { forward: true });
    return true;
  });
  ipcMain.handle("watch-log", async () => {
    const existing = findDefaultLog();
    if (existing) return startWatch(existing);
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: "Choose the Star Citizen folder that contains Game.log",
      properties: ["openDirectory"],
    });
    if (picked.canceled || !picked.filePaths[0]) return null;
    const gameLog = path.join(picked.filePaths[0], "Game.log");
    if (!fs.existsSync(gameLog)) {
      dialog.showErrorBox("Game.log not found", "That folder does not contain Game.log.");
      return null;
    }
    return startWatch(gameLog);
  });
  ipcMain.handle("choose-log", async () => {
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: "Open Game.log",
      properties: ["openFile"],
      filters: [{ name: "Game.log", extensions: ["log", "txt"] }],
    });
    if (picked.canceled || !picked.filePaths[0]) return null;
    return startWatch(picked.filePaths[0]);
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    registerIpc();
    try {
      await startServer();
    } catch (error) {
      dialog.showErrorBox("Lodestar could not start", error instanceof Error ? error.message : String(error));
      app.quit();
      return;
    }
    createMainWindow();
    const registered = globalShortcut.register(OVERLAY_HOTKEY, () => toggleOverlayConsole());
    if (!registered) {
      dialog.showErrorBox("Overlay hotkey unavailable", "Ctrl+Shift+L is already used by another app. Open the overlay from the Lodestar window.");
    }
  });

  app.on("window-all-closed", () => {
    stopWatch();
    globalShortcut.unregisterAll();
    if (serverProcess) serverProcess.kill();
    app.quit();
  });

  app.on("before-quit", () => {
    quitting = true;
    stopWatch();
    globalShortcut.unregisterAll();
    if (serverProcess) serverProcess.kill();
  });
}
