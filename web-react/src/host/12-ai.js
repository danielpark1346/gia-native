// ===== 지아 AI (육아 비서) 1단계 =====
// 채팅 목록 맨 위에 고정된 방. 엄마·아빠만, 각자 자기 방.
// - 숫자는 서버가 계산한 것(ai_stats)을 그대로 보여줌. 이 단계에서는 AI 회사로 아기 기록을 보내지 않음
//   (말로 기록이 못 읽은 문장만 기존 '말로 기록'과 같은 방식으로 읽음: 이름을 지운 문장 한 줄)
// - 기록은 '말로 기록'과 같은 규칙으로 읽어 바로 저장하고, 카드의 '되돌리기'로 취소
// - 열·약·증상 같은 건강 질문에는 진단·용량을 말하지 않고 병원·119를 안내
const AI = { msgs: [], prefs: null, peek: null, no: false, loaded: false, busy: false, undo: {}, n: 0, rev: 0, peekAt: 0, regions: null };
const AI_MIC_SVG = '<svg class="i" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>';
const AI_LINK = 'https://www.bokjiro.go.kr';
const AI_DUE_TEXT = '부모급여와 아동수당은 태어난 날을 포함해 60일 안에 신청하면 태어난 달 것부터 받을 수 있어요. 60일이 지나면 신청한 달부터 받아요. 주민센터에 가거나 복지로·정부24에서 신청할 수 있어요. 받을 수 있는 조건과 금액은 신청할 때 꼭 확인해 주세요.';
const AI_HEALTH = /열(?:이|은|나|났|\s|$)|고열|해열제|약(?:을|은|\s|$)|용량|토(?:를|했|해)|구토|설사|발진|두드러기|경련|숨|호흡|기침|콧물|아파|아픈|다쳤|피가|응급|병원|진료|괜찮(?:을까|은가|아\?|나요)|정상/;

function aiCan() { return !!(S.me && isParent() && !S.dev && !VFAM && !AI.no); }
function aiBaby() { const b = currentBaby(); return { id: (b && b.id) || S.babyId || null, name: S.fam.baby_first || S.fam.baby_name || '아기', boy: S.fam.baby_gender === 'M', born: !!S.fam.baby_birth }; }
function aiDays() { return S.fam.baby_birth ? ageDays(dkey(new Date())) : null; }
function aiDueLeft() { const d = aiDays(); return d != null && d >= 0 && d <= 59 ? 59 - d : null; }   // 신청 기한(60일째 날)까지 남은 날

// 목록에 보여줄 것(마지막 말·안 읽은 수). 1분에 한 번까지
async function aiPeek(force) {
  if (!aiCan() || (!force && Date.now() - AI.peekAt < 60e3)) return;
  AI.peekAt = Date.now();
  try {
    const { data, error } = await DB.rpc.aiPeek(); if (error) return;
    if (data == null) { AI.no = true; } else AI.peek = data;
    const ib = $('#inbox'); if (ib) ib._sig = null;
    if (S.chatView === 'inbox') renderInbox(); renderBadge();
  } catch (_) {}
}
function aiUnread() { return aiCan() && AI.peek ? (AI.peek.unread || 0) : 0; }
function aiRowModel() {
  if (!aiCan()) return null;
  const b = aiBaby(), last = AI.peek && AI.peek.last;
  return { av: babyAvatarURI(S.fam.baby_gender), boy: b.boy, unread: aiUnread(),
    preview: last && last.body ? (last.role === 'me' ? '나: ' : '') + last.body : `${b.name}의 기록을 물어보거나 말로 남겨 보세요`, ago: last && last.at ? shortAgo(new Date(last.at).toISOString()) : '' };
}

// ----- 방 열기 -----
function aiOpen() {
  if (!aiCan()) return;
  if (VFAM) restoreVFAM();
  if (S.chatView !== 'room' && matchMedia('(max-width:900px)').matches) try { history.pushState({ gia: 'room' }, ''); } catch (e) {}
  S.room = 'ai'; S.chatView = 'room'; S._chatPh = '';
  renderChatAll(true);
  aiLoad();
}
function aiInRoom() { return S.chatView === 'room' && S.room === 'ai'; }
async function aiLoad() {
  try {
    const { data, error } = await DB.rpc.aiRoom({ p_after: 0 });
    if (error || !data) { AI.loaded = true; aiDraw(true); return; }
    const local = AI.msgs.filter(m => typeof m.id === 'string');   // 아직 서버 번호를 못 받은 것(보내는 중)
    AI.msgs = (data.msgs || []).concat(local); AI.prefs = data.prefs; AI.loaded = true;
    if (AI.peek) AI.peek.unread = 0;
    aiDraw(true); renderBadge();
    if (aiInRoom() && !document.hidden) DB.rpc.aiRead().then(() => {}, () => {});
    if (AI.prefs && !AI.prefs.gov_asked) aiRegions().then(() => aiDraw(true));   // 아직 안 물어봤으면 사는 곳을 물어볼 준비
  } catch (_) { AI.loaded = true; aiDraw(true); }
}

// ----- 화면에 넘길 것 -----
function aiKpi(l, v, d, up) { return { l, v, ...(d ? { d, up } : {}) }; }
function aiNightCard(c, many) {
  const n = c.night || {};
  if (c.dday != null) return { title: `${c.name}`, note: c.dday > 0 ? `출산 예정일까지 ${c.dday}일 남았어요.` : c.dday === 0 ? '오늘이 출산 예정일이에요.' : `예정일에서 ${-c.dday}일 지났어요.` };
  if (!(n.feeds || n.diapers || n.sleep_n)) return { title: many ? `${c.name} · 밤사이 기록` : '밤사이 기록', note: '어제 저녁 8시부터 남긴 기록이 없어요.' };
  return { title: many ? `${c.name} · 밤사이 기록` : '밤사이 기록',
    kpis: [aiKpi('🍼 수유', `${n.feeds || 0}회` + (n.ml > 0 ? ` · ${n.ml}ml` : '')), aiKpi('🧷 기저귀', `${n.diapers || 0}회`), aiKpi('😴 수면', n.sleep_min > 0 ? hm(n.sleep_min) : '기록 없음')] };
}
function aiItem(m) {
  const base = { key: 'a' + m.id, id: m.id, role: m.role, kind: m.kind, body: m.body || '', data: m.data || {} };
  if (m.role === 'me') return base;
  const d = m.data || {};
  if (m.kind === 'brief') {
    const cards = d.cards || [], c0 = cards[0] || {}, h = new Date(m.at).getHours();
    return { ...base, hello: `${h < 11 ? '좋은 아침이에요' : '안녕하세요'}, ${S.me.nickname || ''}${h < 11 ? '! ☀️' : '!'}`,
      sub: c0.dday != null ? '' : c0.days != null ? `${c0.name} 생후 ${c0.days}일이에요.` : '',
      cards: cards.map(c => aiNightCard(c, cards.length > 1)),
      gov: Array.isArray(d.gov) && d.gov.length ? aiGovRows(d.gov) : null,
      vax: Array.isArray(d.vax) && d.vax.length ? d.vax.map(v => ({ key: v.key, t: v.t, done: (d.vaxDone || []).includes(v.key),
        when: v.late ? `권장 시기(${fmtDate(String(v.to).slice(0, 10))}까지)가 지났어요. 받았나요?` : `${fmtDate(String(v.from).slice(0, 10))} ~ ${fmtDate(String(v.to).slice(0, 10))} 사이에 받아요` })) : null,
      due: d.due ? `부모급여·아동수당 신청 ${d.due.left === 0 ? '오늘까지' : 'D-' + d.due.left}` : '' };
  }
  if (m.kind === 'due') return { ...base, title: `부모급여·아동수당 신청 ${d.left === 0 ? '오늘까지' : d.left != null ? 'D-' + d.left : '안내'}`,
    body: (d.until ? `신청 기한은 ${fmtDate(String(d.until).slice(0, 10))}까지예요. ` : '') + AI_DUE_TEXT, link: AI_LINK, canOff: !!(AI.prefs && AI.prefs.due) && d.left != null };
  if (m.kind === 'rec') return { ...base, sub: d.sub || '', canUndo: !!AI.undo[m.id] && !d.undone && !d.ask && !d.cancel };
  if (m.kind === 'stat' && Array.isArray(d.gov)) return { ...base, rows: aiGovRows(d.gov), data: { ...d, note: d.note || '대상인지는 각 안내에서 확인해 주세요.' } };   // 서버가 보낸 '새 혜택'
  return base;
}
function aiGovRows(items) { return (items || []).slice(0, 12).map(x => ({ t: x.name, s: [x.org, x.kind, x.period].filter(Boolean).join(' · ').slice(0, 70), u: /^https:\/\//.test(x.url || '') ? x.url : '', g: x.grp })); }
async function aiRegions() {   // 고를 수 있는 지역 (하루에 한 번 바뀌는 자료라 한 번만 받음)
  if (AI.regions && AI.regions.sido.length) return AI.regions;
  try { const { data } = await DB.rpc.govRegions(); if (data) AI.regions = data; } catch (_) {}
  return AI.regions || { sido: [], sgg: [] };
}
function aiChips() {
  const out = [{ k: 'feed', t: '🍼 오늘 수유량은?' }, { k: 'night', t: '🌙 어젯밤 얼마나 잤어?' }, { k: 'week', t: '📊 이번 주 리포트' }, { k: 'vax', t: '💉 다음 예방접종' }];
  out.push({ k: 'gov', t: '🎁 받을 수 있는 혜택' }, { k: 'wed', t: '💍 신혼·부부 혜택' });
  { const d = aiDays(); if (d != null && d >= 0 && d < 730) out.push({ k: 'loan', t: '🏠 신생아 특례대출' }); }   // 태어난 지 2년 안
  if (aiDueLeft() != null) out.push({ k: 'due', t: '📌 부모급여·아동수당 신청' });
  return aiBaby().born ? out : [{ k: 'gov', t: '🎁 받을 수 있는 혜택' }, { k: 'wed', t: '💍 신혼·부부 혜택' }, { k: 'due', t: '📌 부모급여·아동수당 신청' }, { k: 'help', t: '무엇을 할 수 있어?' }];
}
function aiModel() {
  const b = aiBaby(), items = []; let day = '';
  AI.msgs.forEach(m => { const k = dkey(new Date(m.at)); if (k !== day) { day = k; items.push({ key: 's' + m.id, sep: fmtDate(k) }); } items.push(aiItem(m)); });
  return { key: 'ai', rev: AI.rev, loading: !AI.loaded && !AI.msgs.length, boy: b.boy, av: babyAvatarURI(S.fam.baby_gender),
    hello: `안녕하세요, ${b.name}의 육아 비서예요`, intro: b.born ? '"분유 80 먹었어"처럼 말하면 바로 기록하고, 아래 질문을 누르면 기록을 정리해 드려요.' : '아기가 태어나면 수유·수면·기저귀 기록을 도와드릴게요.',
    items, chips: aiChips(), busy: AI.busy,
    govAsk: AI.loaded && AI.prefs && !AI.prefs.gov_asked && AI.regions && AI.regions.sido.length ? { say: `${S.me.nickname || ''}님, 하나만 여쭤볼게요.`, prefs: AI.prefs } : null };
}
const aiActions = {
  chip: c => aiSend(c.t, c.k), ask: k => aiSend(k === 'due' ? '부모급여·아동수당 신청 알려줘' : '', k),
  undo: id => aiUndo(id), confirm: (id, yes) => aiConfirm(id, yes), dueOff: () => aiDueOff(),
  regions: () => aiRegions(), govSave: v => aiGovSave(v), govSkip: () => aiGovSave(null),
  vaxDone: (id, key) => aiVaxMark(id, key), vaxAdd: key => aiVaxAdd(key),
  go: t => { if (t === 'region') aiSettings(true); else if (t === 'cal') setTab('cal'); else if (t === 'feed') setTab('feed'); else setTab('today'); } };
function aiDraw(bottom) {
  if (!aiInRoom()) return;
  if (bottom) AI.rev++;
  GiaReact.live($('#chat'), 'aiRoom', { get: aiModel }, aiActions);
}
function aiHeadModel() { const b = aiBaby(); return { av: babyAvatarURI(S.fam.baby_gender), boy: b.boy, sub: `${b.name}의 기록을 기억하고 있어요` }; }

// ----- 말 주고받기 -----
function aiAdd(m) { const id = 't' + (++AI.n); const row = { id, at: Date.now(), role: m.role, kind: m.kind || 'text', body: m.body || '', data: m.data || null }; if (m.undo) AI.undo[id] = m.undo; AI.msgs.push(row); return row; }
async function aiStore(rows) {   // 서버에 남기고 진짜 번호로 바꿈 (안 되면 이 화면에만 남음)
  try {
    const { data, error } = await DB.rpc.aiSay({ p_items: rows.map(r => ({ role: r.role, kind: r.kind, body: r.body, ...(r.data ? { data: r.data } : {}) })) });
    if (error || !data || !Array.isArray(data.ids)) return;
    rows.forEach((r, i) => { const nid = data.ids[i]; if (nid == null) return; if (AI.undo[r.id]) { AI.undo[nid] = AI.undo[r.id]; delete AI.undo[r.id]; } r.id = nid; });
    const last = rows[rows.length - 1]; AI.peek = { ...(AI.peek || {}), unread: 0, last: { id: last.id, role: last.role, kind: last.kind, body: last.body, at: last.at } };
    const ib = $('#inbox'); if (ib) ib._sig = null;
    aiDraw();
  } catch (_) {}
}
async function aiSend(text, kind) {
  text = String(text || '').trim();
  if (AI.busy || (!text && !kind)) return !text;
  if (roGuard()) return false;
  const mine = text ? aiAdd({ role: 'me', body: text.slice(0, 300) }) : null;
  AI.busy = true; aiDraw(true);
  let reply;
  try { reply = kind ? await aiAsk(kind) : await aiAnswer(text); } catch (e) { console.warn('ai', e); reply = { body: '잠깐 문제가 생겼어요. 다시 말해 주세요.' }; }
  AI.busy = false;
  const out = aiAdd({ role: 'ai', ...reply });
  aiDraw(true);
  aiStore(mine ? [mine, out] : [out]);
  return true;
}
// 물음인지 → 어떤 물음인지
function aiIntent(text) {
  const s = String(text || '').replace(/\s+/g, '');
  const q = /[?？]|얼마|몇|언제|어때|어땠|알려|보여|정리|요약|뭐야|남았|어떻게돼/.test(s);
  if (/리포트|주간|이번주|일주일|한주/.test(s)) return 'week';
  if (/부모급여|아동수당|신청기한/.test(s)) return 'due';
  if (/특례|버팀목|디딤돌|대출|전세자금|주택자금/.test(s)) return 'loan';
  if (/신혼|부부|결혼|혼인|특공|특별공급|청약/.test(s)) return 'wed';
  if (/혜택|지원금|첫만남|바우처|장려금|받을수있/.test(s)) return 'gov';
  if (/도움말|뭐할수|무엇을할수|뭘할수|사용법/.test(s)) return 'help';
  if (!q) return null;
  if (/예방접종|접종|주사/.test(s)) return 'vax';
  if (/어젯밤|어제밤|밤사이|간밤|지난밤/.test(s) && /잤|잠|수면/.test(s)) return 'night';
  if (/잤|잠|수면|낮잠/.test(s)) return 'sleep';
  if (/다음수유|언제먹|마지막수유|수유시간|언제줘/.test(s)) return 'next';
  if (/수유|먹었|분유|모유|맘마|유축/.test(s)) return 'feed';
  if (/기저귀|소변|대변|응가/.test(s)) return 'diaper';
  return null;
}
async function aiAnswer(text) {
  const q = aiIntent(text);
  if (q) return aiAsk(q);
  if (!aiBaby().born) return { body: '아기가 태어나면 기록을 도와드릴게요. 지금은 아래 질문을 눌러 보세요.' };
  let r = await voiceParse(text);
  const ok = x => x && x.items && x.items.length && !(x.fails && x.fails.length);
  if (!ok(r) && r && r.aiOk) { try { if (await voiceFinal(text)) r = await voiceParse(text); } catch (_) {} }   // 규칙이 못 읽은 말: '말로 기록'과 같은 2단계
  if (ok(r)) {
    const label = r.items.map(it => `${it.icon} ${it.label}`).join(', '), whens = [...new Set(r.items.map(it => it.when))];
    if (r.confirm) return { kind: 'rec', body: `${label}${whens.length === 1 ? ' · ' + whens[0] : ''} — 기록할까요?`, data: { ask: true, why: r.why || '', text } };
    return aiRecord(text);
  }
  const fail = r && r.fails && r.fails[0], code = fail ? GiaReact.voice.failCode(fail) : 'what';
  if (AI_HEALTH.test(text) && (code === 'what' || /[?？]|얼마|어떻게|어떡|괜찮|되나|될까|해도|인가|일까|맞아|먹여도|줘도/.test(text))) return { body: '아기 건강에 대한 진단이나 약 용량은 제가 알려드릴 수 없어요. 걱정되면 소아과에 문의하시고, 숨쉬기 힘들어하거나 축 처지는 등 급한 상황이면 바로 119에 전화하세요.' };
  if (fail && code !== 'what') return { body: fail };   // 기록하려던 말인데 빠진 것이 있음 → 되물음
  return { body: '아직은 기록과 아래 질문에만 답할 수 있어요. "분유 80 먹었어", "방금 잠들었어"처럼 말하거나 아래 질문을 눌러 보세요.' };
}
async function aiRecord(text) {
  const r = await voiceSave(text, { card: true });
  if (typeof r === 'string') return { body: r };
  if (!r || !r.ok) return { body: '기록하지 못했어요. 다시 말해 주세요.' };
  return { kind: 'rec', body: `${r.label} 기록했어요`, data: { icon: r.icon, sub: r.sub }, undo: r.undo };
}
function aiVoiceDone(text, r) {   // 마이크(말로 기록 창)로 남긴 것도 방에 카드로
  const mine = aiAdd({ role: 'me', body: String(text || '').slice(0, 300) });
  const out = aiAdd({ role: 'ai', kind: 'rec', body: `${r.label} 기록했어요`, data: { icon: r.icon, sub: r.sub }, undo: r.undo });
  aiDraw(true); aiStore([mine, out]);
}
async function aiUndo(id) {
  const fn = AI.undo[id], m = AI.msgs.find(x => x.id === id); if (!fn || !m || aiUndo.busy) return;
  aiUndo.busy = true;
  try { await fn(); delete AI.undo[id]; m.data = { ...(m.data || {}), undone: true }; if (typeof id === 'number') DB.rpc.aiMark({ p_id: id, p_patch: { undone: true } }).then(() => {}, () => {}); }
  catch (e) { toast('되돌리지 못했어요: ' + ((e && e.message) || e)); }
  aiUndo.busy = false; aiDraw();
}
async function aiConfirm(id, yes) {
  const m = AI.msgs.find(x => x.id === id); if (!m || !m.data || !m.data.ask || AI.busy) return;
  const text = m.data.text;
  m.data = { ...m.data, ask: false, ...(yes ? {} : { cancel: true }) };
  if (typeof id === 'number') DB.rpc.aiMark({ p_id: id, p_patch: { ask: false, ...(yes ? {} : { cancel: true }) } }).then(() => {}, () => {});
  if (!yes) return aiDraw();
  m.body = m.body.replace(/ — 기록할까요\?$/, ''); m.data.sub = '확인하고 기록해요';
  AI.busy = true; aiDraw(true);
  let reply; try { reply = await aiRecord(text); } catch (e) { reply = { body: '기록하지 못했어요. 다시 말해 주세요.' }; }
  AI.busy = false;
  AI.msgs = AI.msgs.filter(x => x !== m);   // 물어본 카드는 결과 카드로 바뀜
  if (typeof id === 'number') DB.rpc.aiMark({ p_id: id, p_patch: { ask: false, cancel: false, done: true } }).then(() => {}, () => {});
  const out = aiAdd({ role: 'ai', ...reply }); aiDraw(true); aiStore([out]);
}
// 사는 곳·태어난 해를 저장(또는 '나중에')하고, 저장했으면 바로 혜택을 보여줌
async function aiGovSave(v) {
  if (AI.busy) return;
  const p = await aiPrefsSave({ ...(v || {}), gov_asked: true }); if (!p) return;
  aiDraw(true);
  if (v && (v.sido || v.married != null || v.birth_year)) { await aiSend('', 'gov'); if (v.married === true) aiSend('', 'wed'); } else toast('지아 AI 설정에서 언제든 알려주실 수 있어요');
}
// 접종·검진 '받았어요': 캘린더에 완료로 남기고, 그 카드에도 표시
async function aiVaxMark(id, key) {
  const m = AI.msgs.find(x => x.id === id); if (!m || aiVaxMark.busy) return;
  aiVaxMark.busy = true;
  try { const err = await aiVaxDone(key); if (err) { toast('남기지 못했어요: ' + err); return; }
    const done = [...new Set([...((m.data && m.data.vaxDone) || []), key])]; m.data = { ...(m.data || {}), vaxDone: done };
    if (typeof id === 'number') DB.rpc.aiMark({ p_id: id, p_patch: { vaxDone: done } }).then(() => {}, () => {});
    toast('캘린더에 완료로 남겼어요'); aiDraw(); }
  catch (e) { toast('남기지 못했어요'); } finally { aiVaxMark.busy = false; }
}
async function aiDueOff() {
  if (!await ask('신청 기한 알림을 끌까요?\n지아 AI 설정에서 다시 켤 수 있어요.', { ok: '알림 끄기', no: '그대로 두기' })) return;
  const p = await aiPrefsSave({ due: false }); if (p) toast('신청 기한 알림을 껐어요'); aiDraw();
}

// ----- 물음에 답하기: 숫자는 서버가 센 것 그대로 -----
async function aiStat(from, to) {
  const b = aiBaby(); if (!b.id) return null;
  const { data, error } = await DB.rpc.aiStats({ p_baby: b.id, p_from: new Date(from).toISOString(), p_to: new Date(to).toISOString() });
  return error ? null : data;
}
const aiFeedText = s => `${s.feeds}회` + (s.ml > 0 ? ` · ${s.ml}ml` : '');
async function aiAsk(kind) {
  const b = aiBaby(), now = Date.now(), day0 = parseKey(dkey(new Date())).getTime();
  if (kind === 'help') return { body: '이런 걸 할 수 있어요.\n· "분유 80 먹었어", "기저귀 갈았어", "방금 잠들었어"처럼 말하면 바로 기록해요. 잘못 남겼으면 카드의 되돌리기를 누르세요.\n· 오늘 수유량, 어젯밤 잠, 이번 주 리포트, 다음 예방접종을 알려드려요.\n· 아침마다 밤사이 기록을 정리해서 보내드려요. 오른쪽 위 ⓘ에서 시각을 바꾸거나 끌 수 있어요.' };
  if (kind === 'loan') {   // 신생아 특례대출: 숫자(금리·한도·소득 기준)는 자주 바뀌어서 말하지 않고, 정부 공식 안내로 연결만 함
    const d = aiDays(), in2y = d != null && d >= 0 && d < 730, M = 'https://www.myhome.go.kr/hws/portal/cont/';
    const when = in2y ? `${b.name} 기준으로는 태어난 지 2년이 안 돼서 시기 조건에 들어요(${fmtDate(addDays(String(S.fam.baby_birth).slice(0, 10), 729))}까지).` : d == null ? '아기가 태어난 뒤 2년 안에 신청하는 제도예요.' : `${b.name} 기준으로는 태어난 지 2년이 지나서 시기 조건에 들지 않아요. 일반 버팀목·디딤돌은 아래 주택금융 안내에서 볼 수 있어요.`;
    return { kind: 'stat', body: '신생아 특례대출 안내', data: { title: '🏠 신생아 특례대출 (주택도시기금)',
      rows: [{ t: '신생아 특례 버팀목대출', s: '전세 자금 · 국토교통부 마이홈 공식 안내', u: M + 'selectBabySpecialCaseCrutchLoneView.do', g: 3 },
        { t: '신생아 특례 디딤돌대출', s: '집 살 때 · 국토교통부 마이홈 공식 안내', u: M + 'selectBabySpecialCaseStepStoneLoneView.do', g: 3 },
        { t: '주택금융 전체 안내', s: '버팀목·디딤돌 등 · 국토교통부 마이홈', u: M + 'selectHousingFinanceView.do', g: 3 }],
      note: `대출을 신청하는 날 기준으로 2년 안에 아기를 낳은 집(2023년 1월 1일 이후 출생)이 대상인 제도예요. ${when} 그 밖에 무주택 여부, 부부 소득, 자산 기준이 있고 금리와 한도는 자주 바뀌어서, 실제로 되는지는 위 공식 안내와 은행 상담에서 꼭 확인해 주세요. 저는 대출을 권하거나 가능 여부를 판단하지 않아요.` } };
  }
  if (kind === 'wed') {   // 신혼·부부 혜택 (혼인신고를 했다고 알려준 사람에게)
    let g = null; try { const r = await DB.rpc.govList(); g = r.error ? null : r.data; } catch (_) {}
    if (!g) return { body: '혜택 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.as_of) return { body: '혜택 정보를 아직 받아오지 못했어요. 준비되면 여기서 바로 보여드릴게요.' };
    const home = { u: 'https://www.applyhome.co.kr', t: '청약홈 열기' }, homeNote = ' 신혼부부 특별공급처럼 실제 분양·청약 일정은 여기 없어요. 청약홈에서 확인해 주세요.';
    if (!(AI.prefs && AI.prefs.married === true)) return { kind: 'stat', body: '혼인신고 여부를 알려주세요', data: { title: '💍 신혼·부부 혜택', note: '혼인신고를 했는지, 언제 했는지 알려주시면 신혼·부부에게 해당할 수 있는 혜택을 골라 드려요.' + homeNote, go: 'region', goText: '우리 집 정보 알려주기', link: home } };
    const rows = aiGovRows(g.wed), asOf = fmtDate(dkey(new Date(g.as_of))), src = `출처: 행정안전부 공공서비스(혜택) 정보 · ${asOf}에 받아옴`;
    const where = g.sgg || g.sido, ask = where ? '' : ' 사는 곳을 알려주시면 우리 동네 혜택도 찾아드려요.';
    if (!rows.length) return { kind: 'stat', body: '지금 보여드릴 신혼·부부 혜택이 없어요', data: { title: '💍 신혼·부부 혜택', note: `조건에 맞는 혜택을 찾지 못했어요.${ask}${homeNote} ${src}`, link: home, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
    return { kind: 'stat', body: `신혼·부부 혜택 ${rows.length}건`, data: { title: '💍 확인해 볼 신혼·부부 혜택', rows,
      note: `해당할 수 있는 것을 고른 거예요. 혼인 기간·소득·무주택 같은 조건은 각 안내에서 꼭 확인해 주세요.${ask}${homeNote} ${src}`, link: home, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
  }
  if (kind === 'gov') {
    let g = null; try { const r = await DB.rpc.govList(); g = r.error ? null : r.data; } catch (_) {}
    if (!g) return { body: '혜택 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.as_of) return { body: '혜택 정보를 아직 받아오지 못했어요. 준비되면 여기서 바로 보여드릴게요.' };
    const rows = aiGovRows(g.items), asOf = fmtDate(dkey(new Date(g.as_of))), src = `출처: 행정안전부 공공서비스(혜택) 정보 · ${asOf}에 받아옴`;
    const where = g.sgg || g.sido, ask = where ? '' : ' 사는 곳을 알려주시면 우리 동네 혜택도 찾아드려요.';
    if (!rows.length) return { kind: 'stat', body: '지금 보여드릴 혜택이 없어요', data: { title: '🎁 받을 수 있는 혜택', note: `조건에 맞는 혜택을 찾지 못했어요.${ask} ${src}`, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
    return { kind: 'stat', body: `확인해 볼 혜택 ${rows.length}건`, data: { title: `🎁 ${b.name}네가 확인해 볼 혜택`, rows,
      note: `해당할 수 있는 것을 고른 거예요. 실제로 받을 수 있는지는 각 안내에서 꼭 확인해 주세요.${ask} ${src}`, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
  }
  if (kind === 'due') {
    const left = aiDueLeft(), d = aiDays();
    if (left != null) return { kind: 'due', body: `부모급여·아동수당 신청 기한이 ${left === 0 ? '오늘까지예요' : left + '일 남았어요'}`, data: { left, until: addDays(String(S.fam.baby_birth).slice(0, 10), 59), name: b.name } };
    return { kind: 'due', body: '부모급여·아동수당 신청 안내', data: { ...(d != null && d > 59 ? { late: true } : {}) } };
  }
  if (!b.born || !b.id) return { body: '아기가 태어나고 기록이 쌓이면 알려드릴게요.' };
  if (kind === 'vax') {
    let v = null; try { v = await aiVaxNext(); } catch (_) {}
    if (!v || !v.length) return { kind: 'stat', body: '다가오는 예방접종이 없어요', data: { title: '💉 다음 예방접종', note: '앞으로 두 달 안에 예정된 접종·검진이 없어요. 캘린더에서 전체 일정을 볼 수 있어요.', go: 'cal', goText: '캘린더 보기' } };
    return { kind: 'stat', body: `다음 예방접종: ${v[0].t}`, data: { title: '💉 다음 예방접종', kpis: v.slice(0, 3).map(x => aiKpi(x.when, x.t)), note: '표준 예방접종 일정으로 계산한 날짜예요. 실제 접종일은 병원과 상의해 주세요.', go: 'cal', goText: '캘린더 보기' } };
  }
  if (kind === 'week') {
    const a = await aiStat(day0 - 6 * 864e5, now), p = await aiStat(day0 - 13 * 864e5, day0 - 6 * 864e5);
    if (!a) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!(a.feeds || a.diapers || a.sleep_n)) return { kind: 'stat', body: '이번 주 기록이 없어요', data: { title: '📊 이번 주 리포트', note: '최근 7일 동안 남긴 기록이 없어요.' } };
    const per = x => Math.round(x / 7 * 10) / 10, had = p && (p.feeds || p.diapers || p.sleep_n);
    const diff = (x, y, unit, whole) => { if (!had) return ['', null]; const dv = whole ? Math.round((x - y) / 7) : Math.round((x - y) / 7 * 10) / 10; return dv === 0 ? ['지난주와 같아요', null] : [`지난주보다 ${Math.abs(dv)}${unit} ${dv > 0 ? '많아요' : '적어요'}`, dv > 0]; };
    const k = [];
    { const [d, up] = diff(a.feeds, p ? p.feeds : 0, '회'); k.push(aiKpi('🍼 하루 수유', `${per(a.feeds)}회`, d, up)); }
    if (a.ml > 0) { const [d, up] = diff(a.ml, p ? p.ml : 0, 'ml', true); k.push(aiKpi('🍼 하루 분유·유축', `${Math.round(a.ml / 7)}ml`, d, up)); }
    if (a.sleep_min > 0) { const dm = had ? Math.round((a.sleep_min - p.sleep_min) / 7) : 0; k.push(aiKpi('😴 하루 수면', hm(a.sleep_min / 7), had ? (dm === 0 ? '지난주와 같아요' : `지난주보다 ${hm(Math.abs(dm))} ${dm > 0 ? '많아요' : '적어요'}`) : '', had && dm !== 0 ? dm > 0 : null)); }
    { const [d, up] = diff(a.diapers, p ? p.diapers : 0, '회'); k.push(aiKpi('🧷 하루 기저귀', `${per(a.diapers)}회`, d, up)); }
    return { kind: 'stat', body: `이번 주 리포트: 하루 수유 ${per(a.feeds)}회`, data: { title: '📊 이번 주 리포트 (최근 7일 하루 평균)', kpis: k, note: '남긴 기록만으로 계산했어요. 빠진 기록이 있으면 실제와 다를 수 있어요.' } };
  }
  if (kind === 'night') {
    const from = day0 - 5 * 3600e3, to = Math.min(now, day0 + 9 * 3600e3), s = await aiStat(from, to);   // 어제 저녁 7시 ~ 오늘 아침 9시
    if (!s) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!s.sleep_n) return { kind: 'stat', body: '어젯밤 수면 기록이 없어요', data: { title: '🌙 어젯밤 잠', note: `어제 저녁 7시부터 남긴 수면 기록이 없어요.${s.feeds ? ` 그 사이 수유는 ${aiFeedText(s)}였어요.` : ''}` } };
    return { kind: 'stat', body: `어젯밤 ${hm(s.sleep_min)} 잤어요`, data: { title: '🌙 어젯밤 잠 (어제 저녁 7시 ~ 오늘 아침 9시)', kpis: [aiKpi('모두', hm(s.sleep_min)), aiKpi('가장 길게', hm(s.sleep_max)), aiKpi('잠든 횟수', `${s.sleep_n}번`), aiKpi('밤 수유', `${s.feeds}회`)] } };
  }
  const s = await aiStat(day0, now + 1000);
  if (!s) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
  if (kind === 'sleep') return s.sleep_n ? { kind: 'stat', body: `오늘 ${hm(s.sleep_min)} 잤어요`, data: { title: '😴 오늘 잠', kpis: [aiKpi('모두', hm(s.sleep_min)), aiKpi('가장 길게', hm(s.sleep_max)), aiKpi('잠든 횟수', `${s.sleep_n}번`)] } }
    : { kind: 'stat', body: '오늘 수면 기록이 없어요', data: { title: '😴 오늘 잠', note: '오늘은 아직 수면 기록이 없어요.' } };
  if (kind === 'diaper') return s.diapers ? { kind: 'stat', body: `오늘 기저귀 ${s.diapers}회`, data: { title: '🧷 오늘 기저귀', kpis: [aiKpi('모두', `${s.diapers}회`), ...(s.pee || s.poo ? [aiKpi('소변', `${s.pee}회`), aiKpi('대변', `${s.poo}회`)] : [])] } }
    : { kind: 'stat', body: '오늘 기저귀 기록이 없어요', data: { title: '🧷 오늘 기저귀', note: '오늘은 아직 기저귀 기록이 없어요.' } };
  // 수유(오늘) · 다음 수유
  const r = await aiStat(now - 48 * 3600e3, now + 1000), last = r && r.last_feed;
  const lastNote = last ? `마지막 수유는 ${hm((now - last) / 6e4)} 전(${fmtTime(new Date(last).toISOString())})이에요. 다음 수유는 ${fmtTime(new Date(last + intervalMin() * 6e4).toISOString())}쯤이에요.` : '최근 이틀 동안 수유 기록이 없어요.';
  if (kind === 'next') return { kind: 'stat', body: last ? `마지막 수유 ${hm((now - last) / 6e4)} 전` : '수유 기록이 없어요', data: { title: '🍼 다음 수유', note: lastNote } };
  if (!s.feeds) return { kind: 'stat', body: '오늘 수유 기록이 없어요', data: { title: '🍼 오늘 수유', note: '오늘은 아직 수유 기록이 없어요. ' + lastNote } };
  return { kind: 'stat', body: `오늘 수유 ${aiFeedText(s)}`, data: { title: '🍼 오늘 수유',
    kpis: [aiKpi('모두', `${s.feeds}회`), ...(s.bottle ? [aiKpi('분유·유축', `${s.bottle}회` + (s.ml > 0 ? ` · ${s.ml}ml` : ''))] : []), ...(s.breast ? [aiKpi('모유', `${s.breast}회` + (s.breast_min > 0 ? ` · ${hm(s.breast_min)}` : ''))] : [])], note: lastNote } };
}

// ----- 설정 (ⓘ) -----
async function aiPrefsSave(patch) {
  try { const { data, error } = await DB.rpc.aiPrefsSet({ p: patch }); if (error || !data) { toast('저장하지 못했어요'); return null; } AI.prefs = data; return data; }
  catch (_) { toast('저장하지 못했어요'); return null; }
}
function aiSettings(edit) {
  const b = aiBaby();
  openReactSheet('aiSet', { key: 'as' + Date.now(), edit: !!edit, prefs: AI.prefs || { talk: true, brief: true, brief_min: 480, due: true, quiet: true }, av: babyAvatarURI(S.fam.baby_gender), boy: b.boy, name: b.name }, { save: p => aiPrefsSave(p), regions: () => aiRegions() }, true);
}
function aiMic() { openVoiceLog(); }
