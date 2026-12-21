// Gia PC 앱: 창 하나에 giafamilysns.com/app(로그인 화면부터)을 띄움. 화면·기능 업데이트는 웹과 똑같이 자동.
const { app, BrowserWindow, shell, Menu, session, Tray, ipcMain } = require('electron');
const path = require('path');
const HOME = 'https://giafamilysns.com/app';
const OURS = /^https:\/\/([a-z0-9-]+\.)?giafamilysns\.com\//i;
let win = null, tray = null, quitting = false;
const HIDDEN = process.argv.includes('--hidden');   // 컴퓨터 켤 때 자동 실행: 창 없이 트레이에서 시작
const showWin = () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWin);
  const STORE = !!process.windowsStore;   // Microsoft Store 판: 앱 ID·바로가기·자동 실행은 Windows가 관리
  if (!STORE) app.setAppUserModelId('com.giafamily.gia.desktop');
  app.whenReady().then(() => {
    // Windows 알림이 뜨려면 시작 메뉴 바로가기에 앱 ID가 들어 있어야 함 → 바로가기에 직접 적어 둠
    if (process.platform === 'win32' && app.isPackaged && !process.windowsStore) { try { const fs = require('fs');
      const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Gia.lnk');
      shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? 'update' : 'create', { target: process.execPath, appUserModelId: 'com.giafamily.gia.desktop', icon: process.execPath, iconIndex: 0, description: 'Gia' }); } catch (_) {} }
    create();
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
  ipcMain.on('gia-show', showWin);
}

function create() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1180, height: 820, minWidth: 380, minHeight: 600, backgroundColor: '#000000', show: false, autoHideMenuBar: true,
    title: 'Gia', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => { if (!HIDDEN) win.show(); });
  // 창을 닫아도 꺼지지 않고 트레이에 남아 알림을 받음 (완전히 끄기: 트레이 아이콘 오른쪽 클릭 → 종료)
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  const auto = () => app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin;
  const setAuto = on => app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });
  const fs = require('fs'), flag = path.join(app.getPath('userData'), 'autostart-set');
  if (app.isPackaged && !process.windowsStore && !fs.existsSync(flag)) { try { setAuto(true); fs.writeFileSync(flag, '1'); } catch (_) {} }   // 처음 한 번만 자동 실행 켬 (트레이 메뉴에서 끌 수 있음)
  tray = new Tray(path.join(__dirname, 'tray.png')); tray.setToolTip('Gia');
  const menu = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Gia 열기', click: showWin },
    ...(process.windowsStore ? [] : [{ label: '컴퓨터 켤 때 자동 실행 (알림 받기)', type: 'checkbox', checked: auto(), click: i => { setAuto(i.checked); menu(); } }]),
    { type: 'separator' }, { label: '종료', click: () => { quitting = true; app.quit(); } }]));
  menu(); tray.on('click', showWin);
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
