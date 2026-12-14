const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("app", {
  quit: () => ipcRenderer.send("app-quit"),
  reload: () => ipcRenderer.send("app-reload"),
});
