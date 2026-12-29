const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fourYears', {
  isDesktop: true,
  read: (key) => ipcRenderer.sendSync('save:read', key),
  write: (key, value) => ipcRenderer.sendSync('save:write', key, value),
  remove: (key) => ipcRenderer.sendSync('save:remove', key),
  quit: () => ipcRenderer.send('app:quit'),
  savesPath: () => ipcRenderer.sendSync('save:path'),
});
