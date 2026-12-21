const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('giaDesktop', { version: '1.1.2', platform: process.platform, show: () => ipcRenderer.send('gia-show') });
