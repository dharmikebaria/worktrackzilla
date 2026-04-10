const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("agent", {
  captureScreenshot: () => ipcRenderer.invoke("agent:captureScreenshot"),
  getIdleSeconds: () => ipcRenderer.invoke("agent:getIdleSeconds"),
  getActiveWindow: () => ipcRenderer.invoke("agent:getActiveWindow")
});
