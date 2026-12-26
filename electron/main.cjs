const { app, BrowserWindow, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage, screen, shell } = require("electron");
const { execFileSync, spawn } = require("node:child_process");
const { checkForUpdate, installUpdate } = require("./update.cjs");
const { EMPTY_WATCH, readLogAdvance } = require("./log-watch.cjs");
const { resolveHotkeyHookScript, resolvePressKeyScript } = require("./hotkey-path.cjs");
const { mainWindowHotkeyAction } = require("./main-window-hotkey.cjs");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-webgl");
if (process.platform === "linux") {
  app.commandLine.appendSwitch("use-gl", "angle");
  app.commandLine.appendSwitch("use-angle", "swiftshader");
  app.commandLine.appendSwitch("enable-unsafe-swiftshader");
}

const CHANNELS = ["LIVE", "HOTFIX", "PTU", "EPTU", "TECH-PREVIEW"];

const OVERLAY_HOTKEY = "F6";
const MAIN_HOTKEY = "F7";

let mainWindow = null;
let overlayConsole = null;
const widgetWindows = new Map();
let serverProcess = null;
let serverLog = "";
let serverUrl = null;
let spotifyCallback = null;
const SPOTIFY_CALLBACK_PORT = 43821;
let spotifyRedirect = `http://127.0.0.1:${SPOTIFY_CALLBACK_PORT}/spotify/callback`;
let watchPath = null;
let watchCursor = { ...EMPTY_WATCH };
let watchTimer = null;
let watchText = "";
let pendingChunks = [];
let quitting = false;
let watchPaused = false;
let findTimer = null;
let tray = null;
let hotkeyProcess = null;
let hotkeyHookReady = false;
let lastOverlayHotkeyAt = 0;
let lastMainHotkeyAt = 0;
let overlayClickThrough = false;
let widgetHotkeys = new Map();
let lastWidgets = [];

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
  const lookHost = lanAddress();
  serverProcess = spawn(process.execPath, [entry], {
    cwd: dir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      PORT: String(port),
      HOSTNAME: "0.0.0.0",
      NODE_ENV: "production",
      LODESTAR_DATA_DIR: app.getPath("userData"),
      LODESTAR_SPOTIFY_REDIRECT: spotifyRedirect,
      LODESTAR_LOOK_URL: lookHost ? `http://${lookHost}:${port}/cockpit?look=1` : "",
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
  const roots = new Set();
  if (process.platform === "win32") {
    for (const root of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], "C:\\Program Files"]) {
      if (root) roots.add(root);
    }
    for (let code = 65; code <= 90; code += 1) {
      const drive = `${String.fromCharCode(code)}:\\`;
      roots.add(drive);
      roots.add(path.join(drive, "Program Files"));
      roots.add(path.join(drive, "Program Files (x86)"));
      roots.add(path.join(drive, "Games"));
    }
  }
  for (const root of roots) {
    for (const channel of CHANNELS) {
      found.push(path.join(root, "Roberts Space Industries", "StarCitizen", channel, "Game.log"));
    }
  }
  return [...new Set(found)];
}

function findDefaultLog() {
  let best = null;
  let bestTime = -1;
  for (const file of candidateLogs()) {
    try {
      const stat = fs.statSync(file);
      if (stat.mtimeMs >= bestTime) {
        best = file;
        bestTime = stat.mtimeMs;
      }
    } catch {
      // The channel folder is not on this drive.
    }
  }
  return best;
}

function windowsReady() {
  return [mainWindow, overlayConsole, ...widgetWindows.values()].filter((window) => window && !window.isDestroyed());
}

function sendChunk(chunk) {
  const windows = windowsReady();
  if (windows.length === 0) {
    pendingChunks.push(chunk);
    return;
  }
  for (const window of windows) window.webContents.send("log-chunk", chunk);
}

function flushChunks(window) {
  if (!window || window.isDestroyed()) return;
  for (const chunk of pendingChunks) window.webContents.send("log-chunk", chunk);
  pendingChunks = [];
}

function watchNewestLog() {
  if (watchPaused) return null;
  const existing = findDefaultLog();
  if (!existing) return null;
  if (watchPath === existing) return { path: existing };
  return startWatch(existing);
}

function startAutoWatch() {
  watchNewestLog();
  if (findTimer) return;
  findTimer = setInterval(() => {
    if (watchPaused) return;
    if (watchPath && fs.existsSync(watchPath)) {
      const newest = findDefaultLog();
      if (newest && newest !== watchPath) {
        try {
          if (fs.statSync(newest).mtimeMs > fs.statSync(watchPath).mtimeMs) startWatch(newest);
        } catch {
          // Keep the current log if the newer path disappeared.
        }
      }
      return;
    }
    watchNewestLog();
  }, 4000);
}

function readWatch() {
  if (!watchPath) return;
  let next;
  try {
    next = readLogAdvance(watchPath, watchCursor);
  } catch {
    return;
  }
  watchCursor = next.cursor;
  if (next.reset) {
    watchText = "";
    sendChunk({ path: watchPath, text: "", reset: true });
  }
  if (!next.text) return;
  watchText += next.text;
  sendChunk({ path: watchPath, text: next.text, reset: false });
}

function stopWatch() {
  if (watchTimer) clearInterval(watchTimer);
  watchTimer = null;
  watchPath = null;
  watchCursor = { ...EMPTY_WATCH };
  watchText = "";
}

function startWatch(filePath) {
  watchPaused = false;
  stopWatch();
  watchPath = filePath;
  watchCursor = { ...EMPTY_WATCH };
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
    backgroundThrottling: false,
  };
}

function mainWindowPreferences() {
  return {
    ...windowPreferences(),
    webviewTag: true,
  };
}

function safeGuestUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function attachGuestBrowser(contents) {
  contents.setWindowOpenHandler(({ url }) => {
    const href = safeGuestUrl(url);
    if (href) void contents.loadURL(href);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    if (!safeGuestUrl(url)) event.preventDefault();
  });
}

const toolWindows = new Map();
const managedWindows = new Map();
const maximizedWidgets = new Map();
let toolWindowSerial = 0;

function safeHttpUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function minimizedWindowList() {
  const list = [];
  for (const [id, entry] of managedWindows) {
    const window = entry.window;
    if (!window || window.isDestroyed()) continue;
    if (window.isMinimized()) list.push({ id, title: entry.title });
  }
  return list;
}

function broadcastMinimizedWindows() {
  const list = minimizedWindowList();
  const targets = [mainWindow, overlayConsole, ...toolWindows.values(), ...widgetWindows.values()];
  for (const window of targets) {
    if (!window || window.isDestroyed()) continue;
    try {
      if (!window.webContents || window.webContents.isDestroyed()) continue;
      window.webContents.send("minimized-windows", list);
    } catch {
      // A closed tool window can linger until the next open.
    }
  }
  refreshTrayMenu();
}

function watchManagedWindow(id, window, title) {
  managedWindows.set(id, { window, title });
  const sync = () => broadcastMinimizedWindows();
  window.on("minimize", sync);
  window.on("restore", sync);
  window.on("show", sync);
  window.on("hide", sync);
  window.on("closed", () => {
    if (managedWindows.get(id)?.window === window) managedWindows.delete(id);
    broadcastMinimizedWindows();
  });
}

function restoreManagedWindow(id) {
  const entry = managedWindows.get(id);
  if (!entry || !entry.window || entry.window.isDestroyed()) return false;
  try {
    if (entry.window.isMinimized()) entry.window.restore();
    entry.window.show();
    entry.window.focus();
  } catch {
    return false;
  }
  broadcastMinimizedWindows();
  return true;
}

function toolErrorPage(url, description) {
  const safeUrl = String(url || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  const safeDescription = String(description || "The site did not load.").replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return `data:text/html;charset=utf-8,${encodeURIComponent(
    `<!doctype html><html><body style="font-family:sans-serif;background:#070b10;color:#e7eef3;padding:2rem"><p>This site did not load inside Lodestar.</p><p>${safeDescription}</p><p>${safeUrl}</p></body></html>`,
  )}`;
}

function nativeWindowId(handle) {
  if (!handle || handle.length < 4) return 0;
  if (handle.length >= 8) {
    const wide = handle.readBigUInt64LE(0);
    if (wide > 0n && wide <= 0xffffffffn) return Number(wide);
  }
  return handle.readUInt32LE(0);
}

function nativeToolWindowPresent(window) {
  const handle = window.getNativeWindowHandle();
  const id = nativeWindowId(handle);
  if (!id) return false;
  if (process.platform !== "linux" || !process.env.DISPLAY) return true;
  try {
    execFileSync("xwininfo", ["-id", String(id)], { stdio: "ignore", timeout: 500 });
    return true;
  } catch (error) {
    if (error && error.code === "ENOENT") return true;
    return false;
  }
}

function toolWindowAlive(window) {
  if (!window || window.isDestroyed()) return false;
  try {
    if (!window.webContents || window.webContents.isDestroyed()) return false;
    if (!nativeToolWindowPresent(window)) return false;
    const bounds = window.getBounds();
    if (!bounds || bounds.width < 2 || bounds.height < 2) return false;
    if (!window.isMinimized() && !window.isVisible()) return false;
    return true;
  } catch {
    return false;
  }
}

function dropToolWindow(id, window) {
  if (toolWindows.get(id) === window) toolWindows.delete(id);
  if (managedWindows.get(id)?.window === window) managedWindows.delete(id);
  if (window && !window.isDestroyed()) {
    try {
      window.destroy();
    } catch {
      // The native window is already gone.
    }
  }
}

function showToolWindow(window) {
  try {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
    return toolWindowAlive(window) && window.isVisible();
  } catch {
    return false;
  }
}

function openToolWindow(url, title) {
  const href = safeHttpUrl(url);
  if (!href) return false;
  for (const [id, window] of [...toolWindows]) {
    if (!toolWindowAlive(window)) {
      dropToolWindow(id, window);
      continue;
    }
    if (window.lodestarToolHref !== href) continue;
    if (showToolWindow(window)) return true;
    dropToolWindow(id, window);
  }
  toolWindowSerial += 1;
  const id = `tool-${toolWindowSerial}`;
  const window = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    minimizable: true,
    maximizable: true,
    fullscreenable: true,
    skipTaskbar: false,
    title: title ? `Lodestar · ${title}` : "Lodestar tool",
    backgroundColor: "#070b10",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.lodestarToolHref = href;
  toolWindows.set(id, window);
  window.on("close", () => {
    if (toolWindows.get(id) === window) toolWindows.delete(id);
  });
  window.on("closed", () => {
    if (toolWindows.get(id) === window) toolWindows.delete(id);
  });
  watchManagedWindow(id, window, title ? `Lodestar · ${title}` : "Lodestar tool");
  window.webContents.setWindowOpenHandler(({ url: next }) => {
    const safe = safeHttpUrl(next);
    if (safe) void window.loadURL(safe);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, next) => {
    if (!safeHttpUrl(next)) event.preventDefault();
  });
  window.webContents.on("did-fail-load", (_event, code, description, failedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    void window.loadURL(toolErrorPage(failedUrl || href, description));
  });
  void window.loadURL(href);
  return true;
}

function attachNavigation(window) {
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      openToolWindow(url);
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
    minimizable: true,
    maximizable: true,
    fullscreenable: true,
    skipTaskbar: false,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: mainWindowPreferences(),
  });
  watchManagedWindow("main", mainWindow, "Lodestar");
  mainWindow.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    if (!safeGuestUrl(params.src)) event.preventDefault();
  });
  mainWindow.webContents.on("did-attach-webview", (_event, guest) => {
    attachGuestBrowser(guest);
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
  mainWindow.webContents.on("did-finish-load", () => flushChunks(mainWindow));
  mainWindow.on("hide", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.setAlwaysOnTop(false);
  });
  mainWindow.on("blur", () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isFocused()) return;
    mainWindow.setAlwaysOnTop(false);
  });
  const restoreMainChrome = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    void mainWindow.webContents.executeJavaScript(
      "window.scrollTo(0,0);document.documentElement.scrollTop=0;document.body.scrollTop=0;",
    );
  };
  mainWindow.on("focus", restoreMainChrome);
  mainWindow.on("restore", restoreMainChrome);
  mainWindow.on("show", restoreMainChrome);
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

function widgetHeight(id) {
  const window = widgetWindows.get(id);
  if (!window || window.isDestroyed()) return 220;
  return window.getBounds().height;
}

function applyWidgetClickThrough() {
  const pass = overlayClickThrough && !overlayIsOpen();
  for (const window of widgetWindows.values()) {
    if (!window || window.isDestroyed()) continue;
    window.setIgnoreMouseEvents(pass, { forward: true });
  }
}

function broadcastWidgetVisibility(id, visible) {
  const targets = [mainWindow, overlayConsole, ...widgetWindows.values()];
  for (const window of targets) {
    if (!window || window.isDestroyed()) continue;
    window.webContents.send("widget-visibility", { id, visible });
  }
}

function toggleWidgetByHotkey(key) {
  const id = widgetHotkeys.get(key);
  if (!id) return;
  const widget = lastWidgets.find((item) => item && item.id === id);
  if (!widget) return;
  widget.visible = widget.visible !== true;
  widget.minimized = false;
  broadcastWidgetVisibility(id, widget.visible === true);
  syncWidgetWindows(lastWidgets, overlayClickThrough);
}

function syncWidgetWindows(widgets, clickThrough) {
  overlayClickThrough = clickThrough === true;
  widgetHotkeys = new Map();
  if (Array.isArray(widgets)) lastWidgets = widgets;
  if (!serverUrl || !Array.isArray(widgets)) return;
  const area = screen.getPrimaryDisplay().bounds;
  const seen = new Set();
  for (const widget of widgets) {
    if (!widget || typeof widget.id !== "string") continue;
    if (typeof widget.hotkey === "string" && /^F(8|9|10|11|12)$/.test(widget.hotkey.trim().toUpperCase())) {
      widgetHotkeys.set(widget.hotkey.trim().toUpperCase(), widget.id);
    }
    if (widget.visible !== true) continue;
    seen.add(widget.id);
    const width = Math.max(180, Math.round(Number(widget.width) || 280));
    const x = area.x + Math.round(Number(widget.x) || 0);
    const y = area.y + Math.round(Number(widget.y) || 0);
    const existing = widgetWindows.get(widget.id);
    if (existing && !existing.isDestroyed()) {
      const height = widget.minimized === true ? 44 : Math.max(44, widgetHeight(widget.id));
      const maximized = maximizedWidgets.get(widget.id);
      if (maximized) {
        const areaNow = screen.getDisplayMatching(existing.getBounds()).workArea;
        existing.setBounds(areaNow);
      } else {
        existing.setBounds({ x, y, width, height });
      }
      existing.showInactive();
      existing.setIgnoreMouseEvents(overlayClickThrough && !overlayIsOpen(), { forward: true });
      continue;
    }
    const height = widget.minimized === true ? 44 : 220;
    const window = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      transparent: true,
      resizable: true,
      minimizable: false,
      maximizable: true,
      skipTaskbar: true,
      hasShadow: false,
      fullscreenable: false,
      thickFrame: false,
      title: "Lodestar widget",
      backgroundColor: "#00000000",
      alwaysOnTop: true,
      icon: path.join(__dirname, "icon.png"),
      webPreferences: windowPreferences(),
    });
    keepAbove(window);
    window.setBackgroundColor("#00000000");
    attachNavigation(window);
    window.webContents.on("did-finish-load", () => flushChunks(window));
    window.on("closed", () => {
      if (widgetWindows.get(widget.id) === window) widgetWindows.delete(widget.id);
      maximizedWidgets.delete(widget.id);
    });
    widgetWindows.set(widget.id, window);
    window.setIgnoreMouseEvents(overlayClickThrough && !overlayIsOpen(), { forward: true });
    void window.loadURL(`${serverUrl}/overlay/widget?id=${encodeURIComponent(widget.id)}`);
  }
  for (const [id, window] of widgetWindows) {
    if (seen.has(id)) continue;
    if (!window.isDestroyed()) window.close();
    widgetWindows.delete(id);
  }
  applyWidgetClickThrough();
}

function overlayDisplay() {
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

function raiseOverlayConsole() {
  if (!overlayConsole || overlayConsole.isDestroyed()) return;
  keepAbove(overlayConsole);
  if (overlayConsole.isMinimized()) overlayConsole.restore();
  overlayConsole.show();
  overlayConsole.moveTop();
  overlayConsole.focus();
}

function openOverlayConsole() {
  if (!serverUrl) return;
  if (overlayConsole && !overlayConsole.isDestroyed()) {
    raiseOverlayConsole();
    return;
  }
  const area = overlayDisplay().workArea;
  overlayConsole = new BrowserWindow({
    x: area.x + 40,
    y: area.y + 40,
    width: 420,
    height: 760,
    minWidth: 340,
    minHeight: 480,
    title: "Lodestar overlay",
    backgroundColor: "#070b10",
    autoHideMenuBar: true,
    minimizable: true,
    maximizable: true,
    fullscreenable: true,
    skipTaskbar: false,
    alwaysOnTop: true,
    show: false,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: windowPreferences(),
  });
  keepAbove(overlayConsole);
  attachNavigation(overlayConsole);
  overlayConsole.webContents.on("did-finish-load", () => flushChunks(overlayConsole));
  overlayConsole.once("ready-to-show", () => raiseOverlayConsole());
  watchManagedWindow("overlay", overlayConsole, "Lodestar overlay");
  overlayConsole.on("closed", () => {
    overlayConsole = null;
    applyWidgetClickThrough();
  });
  overlayConsole.on("hide", () => {
    applyWidgetClickThrough();
  });
  overlayConsole.on("page-title-updated", (event) => {
    event.preventDefault();
    overlayConsole?.setTitle("Lodestar overlay");
  });
  void overlayConsole.loadURL(`${serverUrl}/overlay/console`);
}

function overlayIsOpen() {
  return Boolean(overlayConsole && !overlayConsole.isDestroyed() && overlayConsole.isVisible());
}

function toggleOverlayConsole() {
  const now = Date.now();
  if (now - lastOverlayHotkeyAt < 250) return;
  lastOverlayHotkeyAt = now;
  if (overlayIsOpen()) {
    overlayConsole.hide();
    applyWidgetClickThrough();
    return;
  }
  openOverlayConsole();
  applyWidgetClickThrough();
}

function requestMainWindow() {
  const now = Date.now();
  if (now - lastMainHotkeyAt < 250) return;
  lastMainHotkeyAt = now;
  const action = mainWindowHotkeyAction({
    exists: Boolean(mainWindow && !mainWindow.isDestroyed()),
    visible: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()),
    minimized: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMinimized()),
  });
  if (action === "minimize") {
    mainWindow.minimize();
    return;
  }
  showMainWindow();
}

function stopHotkeyHook() {
  hotkeyHookReady = false;
  if (!hotkeyProcess) return;
  hotkeyProcess.kill();
  hotkeyProcess = null;
}

function startHotkeyHook() {
  if (process.platform !== "win32" || hotkeyProcess) return false;
  const script = resolveHotkeyHookScript(path.join(__dirname, "hotkey-hook.ps1"), app.getPath("userData"));
  if (!script || !fs.existsSync(script)) return false;
  hotkeyProcess = spawn("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", script], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, LODESTAR_PID: String(process.pid) },
  });
  hotkeyProcess.on("error", () => {
    hotkeyProcess = null;
    hotkeyHookReady = false;
  });
  let buffer = "";
  hotkeyProcess.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8").replace(/\u0000/g, "");
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const key = line.trim();
      if (key === "HOOK_OK") {
        hotkeyHookReady = true;
        globalShortcut.unregister(OVERLAY_HOTKEY);
        globalShortcut.unregister(MAIN_HOTKEY);
      }
      if (key === "HOOK_FAIL") hotkeyHookReady = false;
      if (key === "F6") toggleOverlayConsole();
      if (key === "F7") requestMainWindow();
      if (/^F([8-9]|1[0-2])$/.test(key)) toggleWidgetByHotkey(key);
    }
  });
  hotkeyProcess.on("exit", () => {
    hotkeyProcess = null;
    hotkeyHookReady = false;
  });
  return true;
}

function registerDesktopHotkeys() {
  const hooked = startHotkeyHook();
  const fallback = () => {
    if (hotkeyHookReady) return;
    const registered = globalShortcut.register(OVERLAY_HOTKEY, () => toggleOverlayConsole());
    if (!registered) {
      dialog.showErrorBox("Overlay hotkey unavailable", "F6 is already used by another app. Open the overlay from the Lodestar window.");
    }
    const mainRegistered = globalShortcut.register(MAIN_HOTKEY, () => requestMainWindow());
    if (!mainRegistered) {
      dialog.showErrorBox("Main window hotkey unavailable", "F7 is already used by another app. Use Open main window in the overlay editor, or the Lodestar tray icon.");
    }
    for (const key of ["F8", "F9", "F10", "F11", "F12"]) {
      globalShortcut.register(key, () => toggleWidgetByHotkey(key));
    }
  };
  if (!hooked) {
    fallback();
    return;
  }
  setTimeout(fallback, 10000);
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.setAlwaysOnTop(true, "screen-saver");
  mainWindow.moveTop();
  mainWindow.focus();
  if (!mainWindow.isVisible()) mainWindow.show();
}

function trayTemplate() {
  const minimized = minimizedWindowList();
  return [
    { label: "Open Lodestar", click: () => showMainWindow() },
    { label: "Overlay editor", click: () => openOverlayConsole() },
    ...(minimized.length
      ? [
          { type: "separator" },
          ...minimized.map((item) => ({
            label: `Restore ${item.title}`,
            click: () => restoreManagedWindow(item.id),
          })),
        ]
      : []),
    { type: "separator" },
    {
      label: "Quit Lodestar",
      click: () => {
        quitting = true;
        app.quit();
      },
    },
  ];
}

function refreshTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate(trayTemplate()));
}

function createTray() {
  if (tray) return;
  const icon = nativeImage.createFromPath(path.join(__dirname, "icon.png"));
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip("Lodestar");
  refreshTrayMenu();
  tray.on("click", () => showMainWindow());
}

function spotifyPage(message) {
  const text = String(message)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  return `<!doctype html><html><body style="font-family:sans-serif;background:#070b10;color:#e7eef3;padding:2rem"><p>${text}</p></body></html>`;
}

function replySpotify(response, status, body) {
  if (response.headersSent || response.writableEnded) return;
  response.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    connection: "close",
  });
  response.end(body);
}

function handleSpotifyCallback(request, response) {
  const reply = (status, body) => {
    try {
      replySpotify(response, status, body);
    } catch {
      if (!response.writableEnded) response.end();
    }
  };
  try {
    const port = spotifyCallback?.address()?.port || SPOTIFY_CALLBACK_PORT;
    const url = new URL(request.url || "/", `http://127.0.0.1:${port}`);
    if (url.pathname !== "/spotify/callback" && url.pathname !== "/api/spotify/callback") {
      reply(404, spotifyPage("Not found"));
      return;
    }
    if (!serverUrl) {
      reply(503, spotifyPage("Lodestar is still starting. Open the Spotify login again in a moment."));
      return;
    }
    const target = new URL(`/api/spotify/callback${url.search}`, serverUrl);
    const proxy = http.get(target, (result) => {
      const chunks = [];
      result.on("data", (chunk) => chunks.push(chunk));
      result.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        reply(result.statusCode || 502, text || spotifyPage("Lodestar could not finish the Spotify login."));
      });
      result.on("error", () => {
        reply(502, spotifyPage("Lodestar could not finish the Spotify login."));
      });
    });
    proxy.setTimeout(15000, () => {
      proxy.destroy();
      reply(504, spotifyPage("The Spotify login timed out. Start the login again."));
    });
    proxy.on("error", () => {
      reply(502, spotifyPage("Lodestar could not finish the Spotify login."));
    });
  } catch {
    reply(500, spotifyPage("Lodestar could not finish the Spotify login."));
  }
}

function listenSpotify(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handleSpotifyCallback);
    server.on("clientError", (_error, socket) => {
      if (socket.writable) {
        socket.end("HTTP/1.1 400 Bad Request\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\n\r\n" + spotifyPage("Spotify login did not return a code."));
      }
    });
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", reject);
      const address = server.address();
      const bound = typeof address === "object" && address ? address.port : port;
      resolve({ server, port: bound });
    });
  });
}

async function startSpotifyCallback() {
  if (spotifyCallback) return;
  let bound;
  try {
    bound = await listenSpotify(SPOTIFY_CALLBACK_PORT);
  } catch {
    bound = await listenSpotify(0);
  }
  spotifyCallback = bound.server;
  spotifyRedirect = `http://127.0.0.1:${bound.port}/spotify/callback`;
  spotifyCallback.on("error", () => {
    spotifyCallback = null;
  });
}

function stopSpotifyCallback() {
  if (!spotifyCallback) return;
  spotifyCallback.close();
  spotifyCallback = null;
}

function lanAddress() {
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) return entry.address;
    }
  }
  return null;
}

function pressKeyScript() {
  return resolvePressKeyScript(path.join(__dirname, "press-key.ps1"), app.getPath("userData"));
}

function registerIpc() {
  ipcMain.handle("press-key", async (_event, key) => {
    const normalized = String(key || "").trim().toUpperCase();
    if (!/^(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|SPACE|TAB|ENTER|SHIFT|CTRL|ALT|UP|DOWN|LEFT|RIGHT)$/.test(normalized)) {
      return { ok: false, error: "Use a letter, number, F1–F12, or a named key such as SPACE." };
    }
    if (process.platform !== "win32") return { ok: false, error: "Key presses run on the Windows Lodestar app." };
    const script = pressKeyScript();
    if (!script) return { ok: false, error: "The key press script is missing from this install." };
    await new Promise((resolve, reject) => {
      const child = spawn("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", script, "-Key", normalized], {
        windowsHide: true,
      });
      child.on("error", reject);
      child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("Windows did not press that key."))));
    });
    return { ok: true };
  });
  ipcMain.handle("watch-status", () => (watchPath ? { path: watchPath } : null));
  ipcMain.handle("log-snapshot", () => (watchPath ? { path: watchPath, text: watchText } : null));
  ipcMain.handle("stop-watch", () => {
    watchPaused = true;
    stopWatch();
    return null;
  });
  ipcMain.handle("resume-watch", () => {
    watchPaused = false;
    return watchNewestLog();
  });
  ipcMain.handle("open-external", (_event, url) => {
    if (typeof url !== "string" || !url.startsWith("https://accounts.spotify.com/")) return false;
    void shell.openExternal(url);
    return true;
  });
  ipcMain.handle("open-tool-window", (_event, url, title) => openToolWindow(url, typeof title === "string" ? title : ""));
  ipcMain.handle("list-minimized-windows", () => minimizedWindowList());
  ipcMain.handle("restore-lodestar-window", (_event, id) => restoreManagedWindow(typeof id === "string" ? id : ""));
  ipcMain.handle("toggle-overlay-maximize", (_event, id) => {
    if (typeof id !== "string") return false;
    const window = widgetWindows.get(id);
    if (!window || window.isDestroyed()) return false;
    const previous = maximizedWidgets.get(id);
    if (previous) {
      maximizedWidgets.delete(id);
      window.setBounds(previous);
      return false;
    }
    maximizedWidgets.set(id, window.getBounds());
    window.setBounds(screen.getDisplayMatching(window.getBounds()).workArea);
    return true;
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
  ipcMain.handle("check-update", () => checkForUpdate());
  ipcMain.handle("install-update", () => installUpdate());
  ipcMain.handle("sync-overlay-windows", (_event, widgets, clickThrough) => {
    syncWidgetWindows(widgets, clickThrough);
    return true;
  });
  ipcMain.handle("move-overlay-window", (_event, payload) => {
    const window = widgetWindows.get(payload?.id);
    if (!window || window.isDestroyed()) return false;
    window.setPosition(Math.round(payload.x), Math.round(payload.y));
    return true;
  });
  ipcMain.handle("resize-overlay-window", (_event, payload) => {
    const window = widgetWindows.get(payload?.id);
    if (!window || window.isDestroyed()) return false;
    if (maximizedWidgets.has(payload?.id)) return true;
    const bounds = window.getBounds();
    const height = Math.max(44, Math.min(720, Math.round(payload.height)));
    window.setBounds({ ...bounds, height });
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
      await startSpotifyCallback();
      await startServer();
    } catch (error) {
      dialog.showErrorBox("Lodestar could not start", error instanceof Error ? error.message : String(error));
      app.quit();
      return;
    }
    createMainWindow();
    createTray();
    startAutoWatch();
    registerDesktopHotkeys();
  });

  app.on("window-all-closed", () => {
    if (findTimer) clearInterval(findTimer);
    findTimer = null;
    stopWatch();
    stopHotkeyHook();
    globalShortcut.unregisterAll();
    if (serverProcess) serverProcess.kill();
    stopSpotifyCallback();
    app.quit();
  });

  app.on("before-quit", () => {
    quitting = true;
    if (findTimer) clearInterval(findTimer);
    findTimer = null;
    stopWatch();
    stopHotkeyHook();
    globalShortcut.unregisterAll();
    if (serverProcess) serverProcess.kill();
    stopSpotifyCallback();
  });
}
