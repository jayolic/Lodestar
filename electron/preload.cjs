const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lodestar", {
  desktop: true,
  watchLog: () => ipcRenderer.invoke("watch-log"),
  chooseLog: () => ipcRenderer.invoke("choose-log"),
  stopWatch: () => ipcRenderer.invoke("stop-watch"),
  openOverlay: () => ipcRenderer.invoke("open-overlay"),
  showMain: () => ipcRenderer.invoke("show-main"),
  quitApp: () => ipcRenderer.invoke("quit-app"),
  setOverlayInteractive: (interactive) => ipcRenderer.invoke("overlay-interactive", Boolean(interactive)),
  getWatchStatus: () => ipcRenderer.invoke("watch-status"),
  getLogSnapshot: () => ipcRenderer.invoke("log-snapshot"),
  onLogChunk: (callback) => {
    const listener = (_event, chunk) => callback(chunk);
    ipcRenderer.on("log-chunk", listener);
    return () => ipcRenderer.removeListener("log-chunk", listener);
  },
});
