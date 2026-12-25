// 지아 앨범 서비스 워커 — 앱 화면 캐시(오프라인) + 푸시 알림
const VERSION = 'gia-v526';   // release.sh가 채움
const SHELL = ['./','./index.html','./react/gia-react.js?v=gia-v526','./host.js?v=gia-v526','./host/album.js?v=gia-v526','./host/cal.js?v=gia-v526','./host/chat.js?v=gia-v526','./host/today.js?v=gia-v526','./react/chunks/Calendar-CShqgxiy.js','./react/chunks/Chat-zaQtQwBA.js','./react/chunks/ChatSheets-RYtIZtwP.js','./react/chunks/FeedTab-z4Cyi2Bx.js','./react/chunks/Legal-o8ls4iiB.js','./react/chunks/PhotoEditor-B3u5v6fW.js','./react/chunks/Settings-DAY7O-iL.js','./react/chunks/StickerMaker-pPuQGcHO.js','./react/chunks/Story-D2CrijgM.js','./react/chunks/StoryViewer-BIQDgzDZ.js','./react/chunks/Today-D2i45zGC.js','./react/chunks/Upload-CIFU91BQ.js','./react/chunks/VideoTrimmer-Cbx-qKbj.js','./react/chunks/core-N6urjbPc.js','./vendor/supabase-2.120.1.js','./vendor/tus-4.3.1.min.js','./manifest.json','./icons/gia-192.png','./icons/gia-512.png'];   // release.sh가 채움: 앱 파일 전부(화면별 묶음 포함) — 오프라인에서도 안 열어본 화면이 뜨게   // React 화면 파일도 함께 (index.html의 ?v=와 같게)
const VAPID_PUBLIC = 'BDeGadkhm587baex4vs8JORBE9keKFiwt4w9mu5Ixx9dqLqO3T_4pFuf8SW_SOrxFjRWyX1S4Dk08Fhh5r8XF9c';
const ROTATE_URL = 'https://xrnlmqfcojiupshfuhdc.supabase.co/functions/v1/rotate-sub';
function b64u8(b) { const pad = '='.repeat((4 - b.length % 4) % 4); const s = (b + pad).replace(/-/g, '+').replace(/_/g, '/'); const raw = atob(s); const u = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i); return u; }

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

const MEDIA = 'gia-media'; // 사진 캐시 — 버전이 바뀌어도 지우지 않아 재방문 시 즉시 표시
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== MEDIA).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 앱에서 현재 서비스워커 버전을 물어볼 때 응답 (설정 화면 진단용)
self.addEventListener('message', e => {
  if (e.data === 'version') { try { (e.ports && e.ports[0] ? e.ports[0] : e.source).postMessage({ swVersion: VERSION }); } catch (_) {} }
});

async function trimMedia() {   // 캐시 과다 방지: 최근 1000개 유지(많이 캐시 → 재방문 시 즉시 표시)
  try { const c = await caches.open(MEDIA); const keys = await c.keys(); for (let i = 0; i < keys.length - 1000; i++) await c.delete(keys[i]); } catch (_) {}
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) {
    // 스토리지 사진(이미지)만 캐시 우선. 서명 토큰(?...)을 뺀 경로로 캐시해서, 세션마다 토큰이 바뀌어도 한 번 받으면 계속 즉시 표시
    if (url.pathname.includes('/storage/v1/') && req.destination === 'image') {
      const ku = new URL(req.url); ku.searchParams.delete('token');   // 토큰만 제거, width 등 변환옵션은 키에 유지(크기별 캐시 분리)
      const key = ku.toString();
      e.respondWith((async () => {
        const c = await caches.open(MEDIA);
        const hit = await c.match(key);
        if (hit) return hit;
        try { const res = await fetch(req); if (res && res.status === 200) { c.put(key, res.clone()); trimMedia(); } return res; }
        catch (err) { return hit || Response.error(); }
      })());
    }
    return; // 그 외 supabase 요청(데이터·영상 스트리밍)은 캐시 안 함
  }

  if (url.origin === location.origin) {
    // 앱 화면(/, /app, /index.html)과 앱 파일만 다룸. 약관·초대·블로그·관리자 같은 다른 페이지와 OTA 묶음은 그대로 통과
    // (예전엔 이런 페이지를 처음 열면 앱 화면이 대신 떴음)
    if (req.mode === 'navigate' ? !/^\/(app|index\.html)?$/.test(url.pathname) : !/^\/(host|react|vendor|icons|stickers|fonts)\/|^\/(host\.js|manifest\.json|share\.html|favicon\.ico)$/.test(url.pathname)) return;
    // 캐시 우선(stale-while-revalidate): 캐시가 있으면 즉시 반환(앱이 바로 열림) + 백그라운드로 최신 받아 갱신.
    // 새 버전은 새 SW 제어권 획득 시 앱이 자동 새로고침(controllerchange)으로 반영 → 최신성 유지.
    e.respondWith((async () => {
      const cached = await caches.match(req) || (req.mode === 'navigate' ? await caches.match('./index.html') : null);
      const netP = fetch(req).then(res => { if (!res.ok) return cached || res; const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; }).catch(() => null);
      return cached || (await netP) || caches.match('./index.html');
    })());
    return;
  }
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('gstatic.com') || url.hostname === 'fonts.googleapis.com') {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res;
    })));
  }
});

// iOS 등에서 푸시 구독이 자동 교체될 때 → 새 구독으로 다시 등록하고 서버에 반영
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil((async () => {
    try {
      const oldEp = e.oldSubscription && e.oldSubscription.endpoint;
      const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u8(VAPID_PUBLIC) });
      const j = sub.toJSON();
      await fetch(ROTATE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old: oldEp || null, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }) });
    } catch (_) {}
  })());
});

// 포커스된 창에게 "지금 이 알림 화면을 보고 있어?" 물어봄 (채팅 방 억제용)
function askSuppress(client, d) {
  return new Promise(resolve => {
    let done = false; const fin = v => { if (!done) { done = true; resolve(v); } };
    try { const ch = new MessageChannel(); ch.port1.onmessage = ev => fin(!!(ev.data && ev.data.suppress)); client.postMessage({ type: 'ask-suppress', push: d }, [ch.port2]); }
    catch (_) { return fin(false); }
    setTimeout(() => fin(false), 300);
  });
}
// 서버에서 온 푸시 → 알림 표시 (단, 채팅 알림은 그 방을 보고 있으면 생략)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: '지아 앨범', body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const focusedClient = wins.find(w => w.focused && w.visibilityState === 'visible');
    const isIOS = /iphone|ipad|ipod/i.test(self.navigator.userAgent || '');
    // 채팅(room) 알림을 바로 그 방을 열어둔 채로 받으면 띄우지 않음. iOS는 구독 유지 위해 항상 표시
    let suppress = false;
    if (focusedClient && !isIOS && d.room) suppress = await askSuppress(focusedClient, d);
    if (!suppress) {
      let body = d.body || '', count = 1;
      // 카톡처럼: 같은 방(tag) 알림이 쌓이면 "새 메시지 N개"로 묶어서 표시
      if (d.room && d.tag) {
        try { const ex = await self.registration.getNotifications({ tag: d.tag }); count = ex.reduce((a, n) => a + ((n.data && n.data.count) || 1), 0) + 1; } catch (_) {}
        if (count > 1) body = `💬 새 메시지 ${count}개`;
      }
      await self.registration.showNotification(d.title || 'Gia', {
        body, tag: d.tag || undefined, renotify: !!d.tag,
        icon: 'icons/gia-192.png', badge: 'icons/gia-badge.png', vibrate: [120, 60, 120],
        data: { url: d.url || './', room: d.room || '', target: d.target || '', count },
      });
    }
    await syncBadge();
    wins.forEach(w => { try { w.postMessage({ push: true, room: d.room || '' }); } catch (_) {} });
    // iOS는 보고 있을 때 띄운 걸 바로 닫아 중복 배너 방지 (안드로이드는 알림함에 남겨둠)
    if (focusedClient && !suppress && isIOS) { const ns = await self.registration.getNotifications(d.tag ? { tag: d.tag } : {}); ns.forEach(n => n.close()); }
  })());
});

// 앱 아이콘 숫자 = 알림 센터에 남아 있는 알림 수
async function syncBadge() {
  try {
    const n = (await self.registration.getNotifications()).length;
    if (self.navigator.setAppBadge) n ? await self.navigator.setAppBadge(n) : await self.navigator.clearAppBadge();
  } catch {}
}
self.addEventListener('notificationclose', e => e.waitUntil(syncBadge()));

async function setPendingNav(nav) {   // iOS 등에서 앱이 start_url로만 열려 해시가 날아가도, 부팅 때 읽어서 이동
  try { const c = await caches.open('gia-nav'); await c.put('pending-nav', new Response(JSON.stringify({ ...nav, ts: Date.now() }), { headers: { 'Content-Type': 'application/json' } })); } catch (_) {}
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {};
  const url = data.url || './';
  const tab = (url.split('#')[1] || '').trim(), room = data.room || '', target = data.target || '';
  const base = url.split('#')[0];
  let openUrl = url;
  if (room) openUrl = base + '#room=' + encodeURIComponent(room);
  else if (target.startsWith('post-')) openUrl = base + '#post=' + encodeURIComponent(target.slice(5));
  else if (target.startsWith('cmt-')) openUrl = base + '#post=' + encodeURIComponent(target.slice(4));
  else if (target.startsWith('log-')) openUrl = base + '#log=' + encodeURIComponent(target.slice(4));
  else if (target.startsWith('cal-')) openUrl = base + '#calev=' + encodeURIComponent(target.slice(4));
  else if (target) openUrl = base + '#' + encodeURIComponent(target);
  // 단일 waitUntil — 앱 열기(openWindow)를 반드시 보장 (종류 상관없이 동일 동작)
  e.waitUntil((async () => {
    await setPendingNav({ tab, room, target });   // 부팅/복귀 때 읽어서 이동 (해시 유실·타이밍 대비)
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // 활성 창 우선 → 없으면 아무 창. 열린 창이 있으면 포커스+이동, 없으면 새 창
      const client = list.find(c => c.focused) || list.find(c => c.visibilityState === 'visible') || list[0];
      if (client) {
        try { client.postMessage({ tab, room, target }); } catch (_) {}
        try { if ('navigate' in client) await client.navigate(openUrl); } catch (_) {}   // 해시 변경으로 이동 보장
        if ('focus' in client) { try { await client.focus(); return; } catch (_) {} }   // focus 실패하면 아래 openWindow로
      }
      if (self.clients.openWindow) await self.clients.openWindow(openUrl);   // 앱 열기 반드시 시도
    } catch (_) {
      try { if (self.clients.openWindow) await self.clients.openWindow(openUrl); } catch (__) {}
    } finally { try { await syncBadge(); } catch (_) {} }
  })());
});
