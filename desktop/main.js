// Gia PC 앱: 창 하나에 giafamilysns.com/app(로그인 화면부터)을 띄움. 화면·기능 업데이트는 웹과 똑같이 자동.
const { app, BrowserWindow, shell, Menu, session, Tray, ipcMain, screen, Notification, nativeImage, nativeTheme } = require('electron');
const MAC = process.platform === 'darwin';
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
    nativeTheme.themeSource = savedTheme();   // 창 맨 위 줄: Windows 설정이 아니라 앱의 밝은/어두운 테마를 따라감
    // Windows 알림이 뜨려면 시작 메뉴 바로가기에 앱 ID가 들어 있어야 함 → 바로가기에 직접 적어 둠
    if (process.platform === 'win32' && app.isPackaged && !process.windowsStore) { try { const fs = require('fs');
      const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Gia.lnk');
      shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? 'update' : 'create', { target: process.execPath, appUserModelId: 'com.giafamily.gia.desktop', icon: process.execPath, iconIndex: 0, description: 'Gia' }); } catch (_) {} }
    create();
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
  app.on('activate', showWin);   // Mac: 독 아이콘을 누르면 숨겨 둔 창 다시 열기
  ipcMain.on('gia-theme', (e, t) => setTheme(t));
  ipcMain.on('gia-show', showWin);
  ipcMain.on('gia-notify', (e, n) => popup(n || {}));
  ipcMain.on('gia-pop-click', (e, id) => { closePop(id); showWin(); if (win) win.webContents.send('gia-notify-click', id); });
  ipcMain.on('gia-pop-close', (e, id) => closePop(id));
}

// 앱에서 고른 테마를 기억해 두었다가 다음에 켤 때 처음부터 그 색으로 (고른 적이 없으면 밝게)
const themeFile = () => path.join(app.getPath('userData'), 'theme');
function savedTheme() { try { return require('fs').readFileSync(themeFile(), 'utf8') === 'dark' ? 'dark' : 'light'; } catch (_) { return 'light'; } }
const winBg = () => (nativeTheme.themeSource === 'dark' ? '#000000' : '#F3EEE7');
function setTheme(t) {
  if (t !== 'dark' && t !== 'light') return;
  if (nativeTheme.themeSource !== t) nativeTheme.themeSource = t;
  try { if (win) win.setBackgroundColor(winBg()); } catch (_) {}
  try { if (savedTheme() !== t) require('fs').writeFileSync(themeFile(), t); } catch (_) {}
}

function create() {
  // Mac은 메뉴가 없으면 복사·붙여넣기(⌘C/⌘V) 단축키가 안 됨
  Menu.setApplicationMenu(!MAC ? null : Menu.buildFromTemplate([
    { label: 'Gia', submenu: [{ role: 'about', label: 'Gia에 관하여' }, { type: 'separator' }, { role: 'hide', label: 'Gia 가리기' }, { role: 'hideOthers', label: '다른 앱 가리기' }, { role: 'unhide', label: '모두 보기' }, { type: 'separator' }, { role: 'quit', label: 'Gia 종료' }] },
    { label: '편집', submenu: [{ role: 'undo', label: '실행 취소' }, { role: 'redo', label: '다시 실행' }, { type: 'separator' }, { role: 'cut', label: '오려두기' }, { role: 'copy', label: '복사' }, { role: 'paste', label: '붙여넣기' }, { role: 'selectAll', label: '전체 선택' }] },
    { label: '보기', submenu: [{ label: '새로고침', accelerator: 'Cmd+R', click: () => win && win.loadURL(HOME) }, { role: 'togglefullscreen', label: '전체 화면' }] },
    { role: 'windowMenu', label: '윈도우', submenu: [{ role: 'minimize', label: '최소화' }, { role: 'close', label: '닫기' }, { type: 'separator' }, { label: 'Gia 열기', click: showWin }] }]));
  win = new BrowserWindow({
    width: 1180, height: 820, minWidth: 380, minHeight: 600, backgroundColor: winBg(), show: false, autoHideMenuBar: true,
    title: 'Gia', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => { if (!HIDDEN) win.show(); });
  // 창을 닫아도 꺼지지 않고 트레이에 남아 알림을 받음 (완전히 끄기: 트레이 아이콘 오른쪽 클릭 → 종료)
  win.on('close', e => { if (!quitting) { e.preventDefault(); if (MAC && win.isFullScreen()) { win.once('leave-full-screen', () => win.hide()); win.setFullScreen(false); } else win.hide(); } });
  const auto = () => app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin;
  const setAuto = on => app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });
  const fs = require('fs'), flag = path.join(app.getPath('userData'), 'autostart-set');
  if (!MAC && app.isPackaged && !process.windowsStore && !fs.existsSync(flag)) { try { setAuto(true); fs.writeFileSync(flag, '1'); } catch (_) {} }   // 처음 한 번만 자동 실행 켬 (트레이 메뉴에서 끌 수 있음)
  tray = new Tray(MAC ? nativeImage.createFromPath(path.join(__dirname, 'trayTemplate.png')) : path.join(__dirname, 'tray.png')); tray.setToolTip('Gia');
  const menu = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Gia 열기', click: showWin },
    ...(process.windowsStore ? [] : [{ label: '컴퓨터 켤 때 자동 실행 (알림 받기)', type: 'checkbox', checked: auto(), click: i => { setAuto(i.checked); menu(); } }]),
    { type: 'separator' }, { label: '종료', click: () => { quitting = true; app.quit(); } }]));
  menu(); if (!MAC) tray.on('click', showWin);   // Mac은 누르면 메뉴가 열림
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

/* ── 카톡처럼 화면 오른쪽 아래(작업 표시줄 위)에 뜨는 네모 알림 ── */
const POPS = [], PW = 360, PH = 92, GAP = 10;
function layoutPops() {
  const a = screen.getPrimaryDisplay().workArea;
  POPS.forEach((p, i) => { try { p.w.setBounds({ x: a.x + a.width - PW - 14, y: a.y + a.height - (PH + GAP) * (i + 1) - 4, width: PW, height: PH }); } catch (_) {} });
}
function closePop(id) {
  const i = POPS.findIndex(p => p.id === id); if (i < 0) return;
  const p = POPS.splice(i, 1)[0]; clearTimeout(p.t); try { if (!p.w.isDestroyed()) p.w.destroy(); } catch (_) {} layoutPops();
}
const MACN = new Map();   // Mac: 시스템 알림 센터로 (누르면 해당 화면으로)
function popup(n) {
  const id = String(n.id || Date.now() + ':' + Math.random());
  if (MAC) { if (MACN.has(id) || !Notification.isSupported()) return;
    const x = new Notification({ title: String(n.title || 'Gia').slice(0, 60), body: String(n.body || '').slice(0, 140) }); MACN.set(id, x); if (MACN.size > 50) MACN.delete(MACN.keys().next().value);
    x.on('click', () => { showWin(); if (win) win.webContents.send('gia-notify-click', id); }); x.show(); return; }
  if (POPS.some(p => p.id === id)) return;
  while (POPS.length >= 4) closePop(POPS[POPS.length - 1].id);   // 최대 4개 (오래된 것부터 닫음)
  const w = new BrowserWindow({ width: PW, height: PH, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
    skipTaskbar: true, alwaysOnTop: true, focusable: false, show: false, hasShadow: false,
    webPreferences: { preload: path.join(__dirname, 'popup-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  w.setAlwaysOnTop(true, 'screen-saver');
  const p = { id, w, t: setTimeout(() => closePop(id), 6000) };
  POPS.unshift(p); layoutPops();
  w.loadFile(path.join(__dirname, 'popup.html'), { query: { id, title: String(n.title || 'Gia').slice(0, 60), body: String(n.body || '').slice(0, 140) } });
  w.once('ready-to-show', () => { try { w.showInactive(); } catch (_) {} });
  try { if (win && !win.isFocused()) win.flashFrame(true); } catch (_) {}
}
