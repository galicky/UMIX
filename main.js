const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    autoHideMenuBar: true,
    backgroundColor: "#07070f",
    webPreferences: {
      webviewTag: true,
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "host-preload.js"),
    },
  });
  win.maximize();
  win.loadFile("mixer.html");
}

app.whenReady().then(() => {
  ipcMain.on("app-quit", () => app.quit());
  ipcMain.on("app-reload", (e) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    if (w) w.reload();
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
