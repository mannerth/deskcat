const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catSettings', {
  onState: (callback) => { ipcRenderer.on('settings:state', (_event, state) => callback(state)); },
  onError: (callback) => { ipcRenderer.on('settings:error', (_event, key, message) => callback(key, message)); },
  update: (key, value) => ipcRenderer.send('settings:update', key, value),
  saveName: (value) => ipcRenderer.invoke('settings:save-name', value),
  importSkin: () => ipcRenderer.send('settings:import-skin'),
});
