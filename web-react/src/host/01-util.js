/* 공통 도우미 (날짜·문자열·저장소 등) */
function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function pad(n) {
    return String(n).padStart(2, '0');
}

function _k(t) {
    return new Date(new Date(t).getTime() + KSTMS);
} // KST로 shift해 getUTC*로 읽음

function dkey(t) { const d = _k(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`; }

function parseKey(k) {
    return new Date(k + 'T00:00:00+09:00');
} // 그 날 KST 자정의 시각

function addDays(k, n) { const d = new Date(k + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`; }
function fmtDate(k) { const d = new Date(k + 'T00:00:00Z'); return `${d.getUTCMonth()+1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`; }
function fmtTime(t) { const d = _k(t); let h = d.getUTCHours(); const ap = h < 12 ? '오전' : '오후'; h = h % 12 || 12; return `${ap} ${h}:${pad(d.getUTCMinutes())}`; }
function clock(s) { s = Math.max(0, Math.floor(s)); const h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`; }
function hm(min) { min = Math.max(0, Math.round(min)); const h = Math.floor(min/60), m = min%60; return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`; }
function ago(t) { const m = (Date.now() - new Date(t)) / 60000; return m < 1 ? '방금' : hm(m) + ' 전'; }

function digits(s) {
    return String(s || '').replace(/\D/g, '');
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function saveCache() {
  if (S.godView || VFAM) return;   // 👑 다른 가족/스페이스 보기 중엔 캐시에 저장하지 않음(복귀 후 잔상 방지)
  const uid = S.me?.user_id || '';
  const put = (nP, nM, withUrls) => {
    const snap = { ts: Date.now(), uid, famId: (ACTIVE_FAM || ''), fam: S.fam, members: S.members,
      posts: (S.posts || []).slice(-nP), allMsgs: msgsForCache(nM),
      feeds: (S.feeds || []).slice(-60), urls: withUrls ? S.urls : {},
      reads: S.readsReady ? S.reads : null, cleared: S.cleared || {},
      rooms: S.rooms || {}, overview: S.overview || [], famOut: S.famOut ? [...S.famOut] : null, famLeftSelf: !!S.famLeftSelf };
    localStorage.setItem(CKEY, JSON.stringify(snap));
  };
  try { put(200, 300, true); }
  catch { try { localStorage.removeItem(CKEY); put(80, 120, true); }
    catch { try { put(60, 100, false); } catch (e) { /* 포기 */ } } }
}
function openLegal(which) {
  return openReactSheet('legal', { key: 'lg' + which, which, date: LEGAL_DATE }, {});
}
function devPickerBody() {
  const opts = [0, 1, 2, 99];
  const sideRow = (S.dev && !isGod() && S.dev.chon !== 0) ? `
    <p class="muted" style="margin:14px 0 6px">어느 쪽 가족으로 볼까요?</p>
    <div class="devgrid" style="grid-template-columns:repeat(3,1fr)">${[['B', '👪', '양쪽'], ['P', '👨', '아빠쪽'], ['M', '👩', '엄마쪽']].map(([v, i, t]) => `<button class="ghost ${(S.dev.side || 'B') === v ? 'on' : ''}" data-ds="${v}"><b>${i}</b><small>${t}</small></button>`).join('')}</div>` : '';
  return `<button class="ghost ${isGod() ? 'on' : ''}" data-dc="god" style="width:100%;margin-bottom:10px;padding:12px"><b>👑 모든 권한</b><small style="display:block;color:var(--sub);font-size:12px;margin-top:2px">나만 보기 기록까지 모두 보기 · 모든 게시물·댓글·기록 수정/삭제</small></button>
    <div class="devgrid" style="grid-template-columns:repeat(4,1fr)">${opts.map(c => `<button class="ghost ${S.dev?.chon === c ? 'on' : ''}" data-dc="${c}"><b>${CHON[c].n}</b><small>${esc(CHON[c].who)}</small></button>`).join('')}</div>
    ${sideRow}
    ${S.dev ? '<button class="primary" id="devOff" style="margin-top:12px">원래대로 (개발자 모드 끄기)</button>' : ''}`;
}
function bindDevPicker() {
  $$('#sheet [data-dc]').forEach(b => b.onclick = async () => { await setDev(b.dataset.dc === 'god' ? 'god' : { chon: +b.dataset.dc }); refreshDevPicker(); });
  $$('#sheet [data-ds]').forEach(b => b.onclick = async () => { await setDev({ side: b.dataset.ds }); refreshDevPicker(); });
  $('#devOff') && ($('#devOff').onclick = async () => { await setDev(null); closeModal(); });
}
function refreshDevPicker() { const el = $('#devBody'); if (el) { el.innerHTML = devPickerBody(); bindDevPicker(); } }
function openJoinByCode() {
  return openReactSheet('joinByCode', { key: 'jc' }, {
    join: async code => {
      try { const { data, error } = await sb.rpc('join_by_code', { p_phone: S.me.phone, p_code: code }); if (error) throw error;
        const fid = data && data.family_id; toast('가족에 참여했어요! 이동 중…', 1500);
        if (fid) { try { localStorage.removeItem('jia_babyId'); } catch (_) {} setActiveFam(fid); }
        setTimeout(() => location.reload(), 700); return null;
      } catch (err) { const m = String(err.message || err);
        return m.includes('bad_code') ? '초대코드가 맞지 않아요. 다시 확인해주세요.' : m.includes('phone_not_verified') ? '전화번호 인증이 필요해요.' : '참여 실패: ' + m; } } });
}
function stkSet(v) {
  { const nv = v === 'toggle' ? !RF.stkOpen : !!v; if (nv === RF.stkOpen) return; RF.stkOpen = nv; try { renderChatBars(); } catch (_) {} return; }
}
// 고정 틀의 글자 한 조각: React면 Text 부품으로, 아니면 textContent
function setText(el, text) {
  if (!el) return;GiaReact.openSheet(el, 'text', { key: 't', text: String(text ?? '') }, {});
}
function fileToB64(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); }); }
function openDateGallery(date, idx) {
  // 날짜 구분 없이 앨범 전체를 이어서 → 그 날짜 다 봐도 다음 날짜로 계속 넘어감
  const list = S.posts.filter(matchFilter);
  const items = []; let offset = 0, acc = 0, hit = false;
  for (const p of list) { if (p.taken_on === date) { hit = true; } if (!hit) acc += p.post_photos.length;
    [...p.post_photos].sort((a, b) => a.sort - b.sort).forEach((ph, i) => items.push({ src: urlOf(ph.path), video: isVid(ph), poster: ph.poster ? urlOf(ph.poster) : '', name: 'gia_' + (p.taken_on || ''), date: p.taken_on, post: p.id, pidx: i })); }
  offset = acc;
  if (items.length) openViewer(items, { idx: Math.max(0, Math.min(items.length - 1, offset + (idx || 0))) });
}

function fmtMB(b) {
    return b >= 1073741824 ? (b / 1073741824).toFixed(2) + 'GB' : (b / 1048576).toFixed(1) + 'MB';
}

/* 모유 타이머 (기기에 저장 → 앱을 닫아도 유지) */
function T0() {
    return ({
      start: null,
      L: 0,
      R: 0,
      B: 0,
      side: null,
      sideAt: null,
      last: null,
      lastAt: null,
      botKind: 'formula',
      botMl: 60,
      botOn: false
    });
}

function noteFreq(n) { if (n === 'R') return 0; const m = /^([A-G])(#?)(\d)$/.exec(n); const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0); const midi = (+m[3] + 1) * 12 + pc; return 440 * Math.pow(2, (midi - 69) / 12); }

// 직접 스트림 큐레이션(한국에서도 잘 열리는 글로벌 CDN·https 위주, SomaFM 제외)
function RSWISS(s) {
    return `https://stream.srg-ssr.ch/m/${s}/mp3_128`;
}   // 스위스 공영(유럽 CDN, 매우 안정)

function RP(s) {
    return `https://stream.radioparadise.com/${s}`;
}          // Radio Paradise(글로벌 CDN)

function fmtDur(s) { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}시간 ${m}분` : m ? `${m}분` : `${s}초`; }

function addMonths(k, n) { const d = parseKey(k), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return dkey(d); }

function isOnline(phone) {
    return Object.values(S.members).some(x => x.phone === phone && S.online.has(x.user_id));
}

function shortAgo(t) { const m = (Date.now() - new Date(t)) / 6e4; return m < 1 ? '방금' : m < 60 ? `${Math.floor(m)}분` : m < 1440 ? `${Math.floor(m / 60)}시간` : `${Math.floor(m / 1440)}일`; }
// 탭 = 열기, 길게 누르기 = 방 정보
function bindLongPress(el, sel, onLong, onTap) {
  let t, fired = false, sx = 0, sy = 0;
  el.addEventListener('pointerdown', e => { const b = e.target.closest(sel); if (!b) return; fired = false; sx = e.clientX; sy = e.clientY;
    t = setTimeout(() => { fired = true; navigator.vibrate?.(15); onLong(b, e); }, 520); });
  el.addEventListener('pointermove', e => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 10) clearTimeout(t); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => clearTimeout(t)));
  el.addEventListener('contextmenu', e => { const b = e.target.closest(sel); if (b && b.classList.contains('media')) e.preventDefault(); });
  el.addEventListener('click', e => { const b = e.target.closest(sel); if (!b) return; if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; return; } onTap && onTap(b, e); }, true);
}

function toHref(u) {
    return /^https?:\/\//i.test(u) ? u : 'https://' + u;
}

function emojiOnly(str) {
  const s = (str || '').trim(); if (!s) return 0;
  try {
    const stripped = s.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{200D}\uFE0F\u20E3\s]/gu, '');
    if (stripped.length) return 0;
    const m = s.match(/\p{Extended_Pictographic}/gu);
    return m && m.length <= 8 ? m.length : 0;
  } catch (e) { return 0; }
}
function b64ToU8(b) { const p = '='.repeat((4 - b.length % 4) % 4); const s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...s].map(c => c.charCodeAt(0))); }
// 콜드스타트/OTA 리로드 직후 WebView가 100dvh를 잘못 잡아 입력창이 화면 밖으로 밀리는 문제 방지:
// 실제 innerHeight를 재서 .app 높이(--app-h)에 고정. 진입/복귀/리사이즈마다 재측정.
function setAppH() { try { const h = Math.round((window.visualViewport && window.visualViewport.height) || window.innerHeight); if (h > 80) document.documentElement.style.setProperty('--app-h', h + 'px'); } catch (_) {} }
function maybeShowInstall() {
  if (ENV.standalone) return;
  if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) return;  // 네이티브 앱은 이미 설치됨 → 안내 숨김
  try { if (sessionStorage.getItem('jia_inst_skip')) return; } catch {}
  renderInstall(); $('#install').classList.remove('hidden');
}
