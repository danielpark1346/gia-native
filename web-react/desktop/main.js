// Gia PC 앱: 창 하나에 giafamilysns.com/app(로그인 화면부터)을 띄움. 화면·기능 업데이트는 웹과 똑같이 자동.
const { app, BrowserWindow, shell, Menu, session } = require('electron');
const path = require('path');
const HOME = 'https://giafamilysns.com/app';
const OURS = /^https:\/\/([a-z0-9-]+\.)?giafamilysns\.com\//i;
let win = null;

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.setAppUserModelId('com.giafamily.gia.desktop');
  app.whenReady().then(create);
  app.on('window-all-closed', () => app.quit());
}

function create() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1180, height: 820, minWidth: 380, minHeight: 600, backgroundColor: '#000000', show: false, autoHideMenuBar: true,
    title: 'Gia', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  // 카메라·마이크·알림은 우리 주소에서만 허용
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(OURS.test(d.requestingUrl || wc.getURL()) && ['media', 'notifications', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  // 바깥 링크(스토어·블로그 등)는 기본 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!OURS.test(url) && !url.startsWith('file:')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  // 소개 페이지로 빠지면 다시 앱 화면으로
  win.webContents.on('did-navigate', (e, url) => { try { const u = new URL(url); if (OURS.test(url) && (u.pathname === '/' || u.pathname === '/landing.html')) win.loadURL(HOME); } catch (_) {} });
  win.webContents.on('did-fail-load', (e, code, desc, url, main) => { if (main && code !== -3) win.loadFile(path.join(__dirname, 'offline.html')); });
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F5' || ((i.control || i.meta) && i.key.toLowerCase() === 'r')) { e.preventDefault(); win.loadURL(HOME); }
    if (i.key === 'F11') { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
  });
  win.loadURL(HOME);
}
