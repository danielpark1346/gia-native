const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('giaDesktop', { version: '1.0.0', platform: process.platform });
