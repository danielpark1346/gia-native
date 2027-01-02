const { contextBridge, ipcRenderer } = require('electron');
let onClick = null;
ipcRenderer.on('gia-notify-click', (e, id) => { try { onClick && onClick(id); } catch (_) {} });
contextBridge.exposeInMainWorld('giaDesktop', { version: '1.2.1', platform: process.platform,
  theme: t => ipcRenderer.send('gia-theme', t === 'dark' ? 'dark' : 'light'),
  show: () => ipcRenderer.send('gia-show'),
  notify: n => ipcRenderer.send('gia-notify', { id: String(n && n.id || ''), title: String(n && n.title || ''), body: String(n && n.body || '') }),
  onNotifyClick: cb => { onClick = cb; } });
