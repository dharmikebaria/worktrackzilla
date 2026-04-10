const { app, BrowserWindow, ipcMain, powerMonitor, Tray, Menu, nativeImage } = require("electron");
const path = require("path");
const screenshot = require("screenshot-desktop");
const activeWin = require("active-win");

let mainWindow = null;
let tray = null;

async function createWindow() {
  if (mainWindow) return;
  mainWindow = new BrowserWindow({
    width: 520,
    height: 680,
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js")
    }
  });
  mainWindow.on("close", (e) => {
    if (!app.isQuiting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
  await mainWindow.loadFile(path.join(__dirname, "..", "index.html"));
}

function createTray() {
  if (tray) return;
  const iconPath = path.join(__dirname, "..", "icon.png");
  let image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) {
    image = nativeImage.createEmpty();
  }
  tray = new Tray(image);
  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Open WorkTrackZilla Agent",
      click: () => {
        if (!mainWindow) {
          void createWindow();
        } else {
          mainWindow.show();
        }
      }
    },
    {
      label: "Quit",
      click: () => {
        app.isQuiting = true;
        app.quit();
      }
    }
  ]);
  tray.setToolTip("WorkTrackZilla Agent");
  tray.setContextMenu(contextMenu);
  tray.on("double-click", () => {
    if (!mainWindow) {
      void createWindow();
    } else {
      mainWindow.show();
    }
  });
}

ipcMain.handle("agent:captureScreenshot", async () => {
  const img = await screenshot({ format: "png" });
  return img.toString("base64");
});

ipcMain.handle("agent:getIdleSeconds", async () => {
  return powerMonitor.getSystemIdleTime();
});

ipcMain.handle("agent:getActiveWindow", async () => {
  try {
    const info = await activeWin();
    if (!info) {
      return { appName: "", windowTitle: "" };
    }
    return {
      appName: info.owner && info.owner.name ? info.owner.name : "",
      windowTitle: info.title || ""
    };
  } catch {
    return { appName: "", windowTitle: "" };
  }
});

app.whenReady().then(async () => {
  await createWindow();
  createTray();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (!mainWindow) {
    void createWindow();
  } else {
    mainWindow.show();
  }
});
