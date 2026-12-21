const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pop', { click: id => ipcRenderer.send('gia-pop-click', id), close: id => ipcRenderer.send('gia-pop-close', id) });
