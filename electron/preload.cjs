const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lodestar", {
  desktop: true,
  watchLog: () => ipcRenderer.invoke("watch-log"),
  chooseLog: () => ipcRenderer.invoke("choose-log"),
  stopWatch: () => ipcRenderer.invoke("stop-watch"),
  resumeWatch: () => ipcRenderer.invoke("resume-watch"),
  openOverlay: () => ipcRenderer.invoke("open-overlay"),
  pressKey: (key) => ipcRenderer.invoke("press-key", key),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  openToolWindow: (url, title) => ipcRenderer.invoke("open-tool-window", url, title),
  listMinimizedWindows: () => ipcRenderer.invoke("list-minimized-windows"),
  restoreLodestarWindow: (id) => ipcRenderer.invoke("restore-lodestar-window", id),
  toggleOverlayMaximize: (id) => ipcRenderer.invoke("toggle-overlay-maximize", id),
  onMinimizedWindows: (callback) => {
    const listener = (_event, windows) => callback(windows);
    ipcRenderer.on("minimized-windows", listener);
    return () => ipcRenderer.removeListener("minimized-windows", listener);
  },
  showMain: () => ipcRenderer.invoke("show-main"),
  quitApp: () => ipcRenderer.invoke("quit-app"),
  checkUpdate: () => ipcRenderer.invoke("check-update"),
  installUpdate: () => ipcRenderer.invoke("install-update"),
  syncOverlayWindows: (widgets, clickThrough) => ipcRenderer.invoke("sync-overlay-windows", widgets, clickThrough),
  moveOverlayWindow: (id, x, y) => ipcRenderer.invoke("move-overlay-window", { id, x, y }),
  resizeOverlayWindow: (id, height) => ipcRenderer.invoke("resize-overlay-window", { id, height }),
  getWatchStatus: () => ipcRenderer.invoke("watch-status"),
  getLogSnapshot: () => ipcRenderer.invoke("log-snapshot"),
  onLogChunk: (callback) => {
    const listener = (_event, chunk) => callback(chunk);
    ipcRenderer.on("log-chunk", listener);
    return () => ipcRenderer.removeListener("log-chunk", listener);
  },
  onWidgetVisibility: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("widget-visibility", listener);
    return () => ipcRenderer.removeListener("widget-visibility", listener);
  },
});
