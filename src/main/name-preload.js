const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catName', {
  save: (name) => ipcRenderer.send('cat:save-name', name),
});
