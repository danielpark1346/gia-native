// ===== 나모 (육아 비서) =====
// 채팅 목록 맨 위에 고정된 방. 엄마·아빠만, 각자 자기 방.
// - 숫자는 서버가 계산한 것(ai_stats)을 그대로 보여줌
// - 앱이 스스로 답할 수 없는 질문만 Claude에게 물어봄(gia-ai 함수). 선택 동의한 사람만, 이름·연락처는 서버에서 지우고 보냄
// - 기록은 '말로 기록'과 같은 규칙으로 읽어 바로 저장하고, 카드의 '되돌리기'로 취소
// - 급한 증상과 '죽고 싶다' 같은 말은 AI에게 묻지 않고 정해 둔 안내(119·109)를 바로 보여줌
const AI = { msgs: [], prefs: null, peek: null, no: false, loaded: false, busy: false, undo: {}, n: 0, rev: 0, peekAt: 0, regions: null, consent: null, keep: {}, fin: null, step: null, seen: true, doing: '' };
const AI_MIC_SVG = '<svg class="i" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>';
const AI_LINK = 'https://www.bokjiro.go.kr';
const AI_DUE_TEXT = '부모급여와 아동수당은 태어난 날을 포함해 60일 안에 신청하면 태어난 달 것부터 받을 수 있어요. 60일이 지나면 신청한 달부터 받아요. 주민센터에 가거나 복지로·정부24에서 신청할 수 있어요. 받을 수 있는 조건과 금액은 신청할 때 꼭 확인해 주세요.';
const AI_HEALTH = /열(?:이|은|나|났|\s|$)|고열|해열제|약(?:을|은|이|\s*먹)|용량|구토|설사|발진|두드러기|기침|콧물|아파|아픈|다쳤|피가|응급|병원|진료/;
// 아래 두 가지는 서버(gia-ai)와 같은 규칙. 인터넷이 안 되거나 동의하지 않았어도 바로 안내함
const AI_CRISIS = /죽고\s*싶|죽어\s*버리|자살|자해|살기\s*싫|사라지고\s*싶|목숨을\s*끊|(?:아기|애|아이|지아).{0,8}(?:죽이|해치|던지고\s*싶|때리고\s*싶)/;
const AI_CRISIS_TEXT = '많이 힘드셨겠어요. 이렇게 말해 주셔서 다행이에요.\n지금 혼자 버티지 않으셔도 돼요. 자살예방상담전화 109는 24시간 전화를 받아요. 지금 당장 위험하다고 느끼면 119에 전화해 주세요.\n아기와 함께 있다면 아기를 안전한 침대에 눕혀 두고, 가까운 사람에게 지금 와 달라고 해 주세요.\n지금 안전한 곳에 계세요? 옆에 누가 있나요?';
const AI_URGENT = /경련|발작|숨을?\s*(?:안|못|잘\s*못)\s*쉬|숨쉬기\s*(?:힘|어려)|호흡\s*곤란|입술.{0,6}(?:파래|파랗|보라)|얼굴이?\s*(?:파래|파랗)|의식이?\s*(?:없|이상)|반응이?\s*없|축\s*(?:처|쳐)|(?:건전지|배터리|세제|약|자석).{0,6}(?:삼켰|삼킨|먹어\s*버)/;
const AI_URGENT_TEXT = '지금 바로 119에 전화하세요. 전화하면서 아기의 상태를 그대로 말하면 어떻게 해야 하는지 안내해 줘요.\n삼킨 것이 있으면 억지로 토하게 하지 말고, 제품이나 포장을 가지고 계세요.';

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
const aiNew = () => !!(AI.peek && !AI.peek.last && !LS.get('gia_ai_met', ''));   // 아직 한 번도 안 열어 본 사람: 인사 한 줄이 와 있는 것으로
function aiUnread() { return aiCan() && AI.peek ? (AI.peek.unread || (aiNew() ? 1 : 0)) : 0; }
function aiRowModel() {
  if (!aiCan()) return null;
  const b = aiBaby(), last = AI.peek && AI.peek.last;
  return { av: GiaReact.NAMO, boy: b.boy, unread: aiUnread(),
    preview: last && last.body ? (last.role === 'me' ? '나: ' : '') + last.body : aiNew() ? '안녕하세요, 저는 육아 비서 나모예요! 어떤 소식이 궁금하세요?' : `${b.name}의 기록을 물어보거나 말로 남겨 보세요`, ago: last && last.at ? shortAgo(new Date(last.at).toISOString()) : '' };
}

// ----- 방 열기 -----
function aiOpen() {
  if (!aiCan()) return;
  if (VFAM) restoreVFAM();
  if (S.chatView !== 'room' && matchMedia('(max-width:900px)').matches) try { history.pushState({ gia: 'room' }, ''); } catch (e) {}
  AI.talked = false; AI.step = null; AI.seen = true; LS.set('gia_ai_met', '1'); S.room = 'ai'; S.chatView = 'room'; S._chatPh = '';
  renderChatAll(true);
  aiLoad(); aiAgreeOnce();
}
function aiInRoom() { return S.chatView === 'room' && S.room === 'ai'; }
// 나모를 처음 열 때 한 번만 묻는 이용 동의. 가입할 때 이미 답한 사람에게는 묻지 않음
async function aiAgreeOnce() {
  if (aiAgreeOnce.on) return; aiAgreeOnce.on = true;
  try { const { data: c, error } = await DB.rpc.aiConsent(); if (error || !c) return; AI.consent = c; if (c.chat ? c.dataAsked : c.asked) return; if (!aiInRoom()) return;
    openReactSheet('aiAgree', { key: 'ag', av: GiaReact.NAMO, boy: aiBaby().boy }, { legal: () => { S._afterModal = () => aiAgreeOnce(); openLegal('privacy'); },
      agree: async on => { const x = on || !c.chat ? await aiAgree(on) : await aiDataSet(false); if (!x) return false; AI.consent = x; closeModal(); if (on) toast('고마워요! 이제 무엇이든 물어보세요'); return true; } }, true);
  } catch (_) {} finally { aiAgreeOnce.on = false; }
}
async function aiLoad() {
  try {
    const { data, error } = await DB.rpc.aiRoom({ p_after: 0 });
    if (error || !data) { AI.loaded = true; aiDraw(true); return; }
    const local = AI.msgs.filter(m => typeof m.id === 'string' && !m.ask);   // 아직 서버 번호를 못 받은 것(보내는 중)
    AI.msgs = (data.msgs || []).concat(local); AI.prefs = data.prefs; AI.loaded = true;
    if (AI.peek) AI.peek.unread = 0;
    aiDraw(true); renderBadge();
    const pc = AI.msgs.slice(-60).flatMap(m => (m.data && Array.isArray(m.data.pics) ? m.data.pics : [])); if (pc.length) aiPicSign(pc).then(() => aiDraw(true));
    (async () => { for (const m of AI.msgs.filter(x => x.data && x.data.chart && !AI.keep[x.id]).slice(-2)) { try { AI.keep[m.id] = { chart: (await aiChart(m.data.chart.to, m.data.chart.n)).url }; aiDraw(); } catch (_) {} } })();
    if (aiInRoom() && !document.hidden) DB.rpc.aiRead().then(() => {}, () => {});
    if (AI.consent == null) DB.rpc.aiConsent().then(r => { if (r && r.data) AI.consent = r.data; }, () => {});
    if (AI.fin == null) DB.rpc.finList({ p_kind: 'saving' }).then(r => { AI.fin = !!(r && r.data && (r.data.items || []).length); if (AI.fin) aiDraw(); }, () => {});
    if (AI.prefs && AI.prefs.topics == null && !AI.talked && !AI.step) aiIntro();   // 처음: 인사하고 알고 싶은 소식부터 하나씩 물어봄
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
  { const k = AI.keep[m.id] || {}; if (d.chart) base.chart = k.chart || ''; if (d.book) base.book = { thumb: k.thumb || '', ready: !!k.book }; }
  if (Array.isArray(d.pics)) base.pics = d.pics.map(x => ({ src: x.v ? (x.o ? urlOf(x.o) : '') : dispUrl(x.p, 800), v: !!x.v }));
  if (m.kind === 'brief') {
    const cards = d.cards || [], c0 = cards[0] || {}, h = new Date(m.at).getHours();
    return { ...base, hello: `${h < 11 ? '좋은 아침이에요' : '안녕하세요'}, ${S.me.nickname || ''}${h < 11 ? '! ☀️' : '!'}`,
      sub: c0.dday != null ? '' : c0.days != null ? `${c0.name} ${GiaReact.ageText(c0.days)}이에요.` : '', stage: c0.dday == null ? GiaReact.stageTip(c0.days) : null,
      cards: cards.map(c => aiNightCard(c, cards.length > 1)),
      ...(() => { const home = (Array.isArray(d.home) ? d.home : []).slice(0, (d.gov || d.tip) ? 1 : 3), n = 3 - home.length, tips = d.tip ? [].concat(d.tip).slice(0, n) : [], gov = Array.isArray(d.gov) ? d.gov.slice(0, n - tips.length) : [];   // 소식은 다 합쳐 세 개까지
        return { home: home.length ? aiHomeRows(home) : null, gov: gov.length ? aiGovRows(gov) : null, tips: tips.length ? tips.slice(0, 1).map(aiBen) : null }; })(),
      vax: Array.isArray(d.vax) && d.vax.length ? d.vax.map(v => ({ key: v.key, t: v.t, done: (d.vaxDone || []).includes(v.key),
        when: v.late ? `권장 시기(${fmtDate(String(v.to).slice(0, 10))}까지)가 지났어요. 받았나요?` : `${fmtDate(String(v.from).slice(0, 10))} ~ ${fmtDate(String(v.to).slice(0, 10))} 사이에 받아요` })) : null,
      due: d.due ? `부모급여·아동수당 신청 ${d.due.left === 0 ? '오늘까지' : 'D-' + d.due.left}` : '' };
  }
  if (m.kind === 'due') return { ...base, title: `부모급여·아동수당 신청 ${d.left === 0 ? '오늘까지' : d.left != null ? 'D-' + d.left : '안내'}`,
    body: (d.until ? `신청 기한은 ${fmtDate(String(d.until).slice(0, 10))}까지예요. ` : '') + AI_DUE_TEXT, link: AI_LINK, canOff: !!(AI.prefs && AI.prefs.due) && d.left != null };
  if (m.kind === 'rec') return { ...base, sub: d.sub || '', canUndo: !!AI.undo[m.id] && !d.undone && !d.ask && !d.cancel };
  if (m.kind === 'stat' && m.body === '내 맞춤 소식' && Array.isArray(d.rows)) return { ...base, rows: GiaReact.pickFew(d.rows) };
  if (m.kind === 'stat' && Array.isArray(d.gov)) return { ...base, rows: aiGovRows(d.gov), data: { ...d, note: d.note || '대상인지는 각 안내에서 확인해 주세요.' } };   // 서버가 보낸 '새 혜택'
  return base;
}
// 오늘 아침 브리핑이 없는 날에도 방을 열면 시기에 맞는 인사가 먼저 (저장하지 않음)
function aiHi(items) {
  const b = aiBaby(), d = aiDays(), t0 = parseKey(dkey(new Date())).getTime(); if (!AI.loaded || !b.born || d == null || d < 0 || AI.step || !AI.prefs || AI.prefs.topics == null) return items;
  const td = AI.msgs.filter(m => m.at >= t0); if (td.some(m => m.kind === 'brief' || (m.role === 'ai' && m.data && m.data.intro && !m.data.app))) return items;
  const h = new Date().getHours(), hi = h < 5 ? '아직 깨어 계시네요' : h < 11 ? '좋은 아침이에요' : h < 18 ? '안녕하세요' : '오늘도 고생 많으셨어요';
  const it = { key: 'hi', role: 'ai', kind: 'hi', hello: `${hi}, ${S.me.nickname || ''}${h < 11 && h >= 5 ? '! ☀️' : h < 5 || h >= 18 ? '. 🌙' : '!'}`, sub: `${b.name} ${GiaReact.ageText(d)}이에요.`, stage: GiaReact.stageTip(d) };
  const i = td.length ? items.findIndex(x => x.key === 's' + td[0].id) : -1;
  return i >= 0 ? [...items.slice(0, i + 1), it, ...items.slice(i + 1)] : [...items, { key: 'shi', sep: fmtDate(dkey(new Date())) }, it];
}
const AI_NTH = ['', '첫째', '둘째', '셋째', '넷째'], aiWon = x => { const b = x.brief; return b && b.won ? b.won * (b.monthly ? 12 : 1) : 0; };
// 혜택 하나: 무엇을 받는지 먼저, 누르면 조건·기한·신청 방법까지. (brief: 서버가 원문을 정리해 둔 것. 아직 없으면 요약)
function aiBen(x) {
  const b = x.brief || {}, n = Math.min(+x.kids || 0, 4), form = (/바우처|이용권|현금|지역화폐|상품권|포인트/.exec(b.get || '') || [])[0], mine = b.per && n && b.per[n] && (n > 1 || /둘째/.test(b.get || '')) ? (/원$/.test(b.per[n]) ? `${AI_NTH[n]}는 ${b.per[n]}을 ${form ? form + (/현금|상품권|이용권/.test(form) ? '으로 ' : '로 ') : ''}받아요` : `${AI_NTH[n]}: ${b.per[n]}`) : '', all = b.per ? Object.entries(b.per).map(([k, v]) => `${AI_NTH[k]} ${v}`).join(', ') : '', ok = v => (v && !/^상시|상관없|제한\s*없|직접\s*입력/.test(v) ? v : '');
  const d = [['받는 것', b.get ? (mine || b.get) : x.summary || ''], ['아이마다', n ? '' : all], ['조건', ok(b.who)], ['언제까지', ok(b.until)], ['신청 방법', ok(b.how) || ok(b.where)], ['준비물', ok(b.docs)]].filter(r => r[1]);
  return { t: x.name, b: mine || b.get || '', s: b.get ? [ok(b.who), ok(b.until)].filter(Boolean).join(' · ') : String(x.summary || '').slice(0, 80), d, u: /^https:\/\//.test(x.url || '') ? x.url : '', o: x.org || '' };
}
// 큰 도움이 되는 것부터: 받는 돈이 큰 순서, 그다음은 서버가 정한 순서
const aiKey = t => String(t || '').replace(/[^가-힣0-9A-Za-z]|사업$/g, '');   // 구와 정부에 같은 이름으로 두 번 올라온 것은 하나만
function aiGovRows(items) { return (items || []).map((x, i) => [x, i]).sort((a, c) => aiWon(c[0]) - aiWon(a[0]) || (c[0].brief && c[0].brief.get ? 1 : 0) - (a[0].brief && a[0].brief.get ? 1 : 0) || a[1] - c[1]).filter((x, i, l) => l.findIndex(y => aiKey(y[0].name) === aiKey(x[0].name)) === i).slice(0, 10).map(x => aiBen(x[0])); }
// 청약 공고 한 줄: 이름 · 어디·종류·신혼 특별공급 · 접수 날짜
function aiHomeRows(items) {
  const md = v => fmtDate(String(v).slice(0, 10)), span = (a, z) => a && z && a !== z ? `${md(a)}~${md(z)}` : md(a || z);
  return (items || []).slice(0, 8).map(x => { const lh = x.src === 'lh';
    return { t: x.name, h: x.wed ? '신혼부부 대상·특별공급이 있는 공고' : '그 밖의 공고', u: /^https:\/\//.test(x.url || '') ? x.url : '',
      s: [x.region, lh ? 'LH ' + (x.kind || '') : (x.kind ? x.kind + ' 아파트' : '아파트'), x.wed_n > 0 ? `신혼 특별공급 ${x.wed_n}세대` : '', x.sp_from ? `특별공급 접수 ${span(x.sp_from, x.sp_to)}` : '', lh ? `공고 마감 ${md(x.close_on)}` : `전체 접수 ${span(x.open_on, x.close_on)}`].filter(Boolean).join(' · ') }; });
}
async function aiRegions() {   // 고를 수 있는 지역 (하루에 한 번 바뀌는 자료라 한 번만 받음)
  if (AI.regions && AI.regions.sido.length) return AI.regions;
  try { const { data } = await DB.rpc.govRegions(); if (data) AI.regions = data; } catch (_) {}
  return AI.regions || { sido: [], sgg: [] };
}
const aiPicked = k => { const t = AI.prefs && AI.prefs.topics; return !t || !t.length || t.includes(k); };   // 고르지 않았으면 전부
function aiChips() {
  const b = aiBaby(), d = aiDays(), out = b.born ? [{ k: 'feed', t: '🍼 오늘 수유량은?' }, { k: 'night', t: '🌙 어젯밤 얼마나 잤어?' }, { k: 'week', t: '📊 이번 주 리포트' }] : [];
  if (AI.prefs && AI.prefs.topics != null) out.unshift({ k: 'digest', t: '✨ 내 맞춤 소식' });
  if (b.born && aiPicked('vax')) out.push({ k: 'vax', t: '💉 다음 예방접종' });
  out.push({ k: 'hosp', t: '🏥 지금 여는 소아과' });
  if (aiPicked('gov')) out.push({ k: 'gov', t: '🎁 받을 수 있는 혜택' });
  if (aiPicked('wed')) out.push({ k: 'wed', t: '💍 신혼·부부 혜택' });
  if (aiPicked('home')) out.push({ k: 'home', t: '🏢 청약 공고' });
  if (AI.fin && aiPicked('save')) out.push({ k: 'fin', t: '🏦 아이 적금' });
  if (AI.fin && aiPicked('loan')) out.push({ k: 'finRent', t: '🏠 대출 금리' });
  if (aiPicked('loan') && d != null && d >= 0 && d < 730) out.push({ k: 'loan', t: '👶 신생아 특례대출' });   // 태어난 지 2년 안
  if (!b.born || aiDueLeft() != null) out.push({ k: 'due', t: '📌 부모급여·아동수당 신청' });
  if (!b.born) out.push({ k: 'help', t: '무엇을 할 수 있어?' });
  if (b.born) out.push({ k: 'insight', t: '🔎 기록 속 재미있는 점' }); out.push({ k: 'book', t: '📕 앨범 PDF 만들기' }, { k: 'cal', t: `🗓️ ${GiaReact.brain.calAsk('달력 만들어줘')}년 사진 달력` });
  out.push({ k: 'f:photo', t: '📷 오늘 올라온 사진' }, { k: 'f:event', t: '📅 이번 주 일정' });
  const h = new Date().getHours(), first = ['digest', h >= 5 && h < 12 ? 'night' : 'feed', 'f:photo', 'f:event', 'hosp'], at = c => { const i = first.indexOf(c.k); return i < 0 ? 99 : i; };   // 지금 쓸 만한 것 먼저, 나머지는 '더 보기'
  return out.map((c, i) => [c, i]).sort((x, y) => at(x[0]) - at(y[0]) || x[1] - y[1]).map(x => x[0]);
}

// ----- 첫인사: 알고 싶은 소식을 고르고, 그에 필요한 것만 하나씩 물어봄 -----
const AI_TOPICS = [['gov', '🎁', '육아 혜택·지원금'], ['wed', '💍', '신혼·부부 혜택'], ['home', '🏢', '청약·임대 공고'], ['loan', '🏠', '대출 금리'], ['save', '🏦', '아이 적금'], ['vax', '💉', '접종·검진']];
const AI_STEPS = [   // [이름, 필요한 소식, 이미 아는지, 물어보는 말]
  ['region', ['gov', 'wed', 'home'], p => !!p.sido, () => '어디에 사세요? 우리 동네 혜택과 공고를 찾아드릴게요.'],
  ['year', ['gov', 'wed'], p => !!p.birth_year, () => `${S.me.nickname || ''}님은 몇 년생이세요? 나이에 따라 받을 수 있는 것이 달라요.`],
  ['wed', ['wed', 'home', 'loan'], p => p.married != null, () => '혼인신고는 하셨어요? 신혼 혜택과 특별공급은 신고한 날부터 세요.'],
  ['spouse', ['gov', 'wed'], p => !!p.spouse_year, () => '배우자가 있으면 몇 년생인지 알려주세요.'],
  ['kids', ['gov', 'wed', 'home'], p => p.kids != null, () => '마지막이에요! 아이는 모두 몇 명이에요? 뱃속 아기도 같이 세어 주세요.']];
const aiWait = ms => new Promise(ok => setTimeout(ok, ms));
async function aiType(ms, doing) { AI.busy = true; AI.doing = doing || ''; aiDraw(true); await aiWait(ms); AI.busy = false; AI.doing = ''; }
function aiAskRow(body) { const r = aiAdd({ role: 'ai', body, data: { intro: true } }); r.ask = true; return r; }   // 아직 답을 안 한 질문: 답하면 같이 저장
async function aiIntro() {
  AI.step = { k: 'wait', p: { ...AI.prefs }, topics: [] };
  const run = AI.step, met = AI.msgs.some(m => m.role === 'me'); aiRegions();
  await aiType(1100, '인사말을 쓰는 중'); if (AI.step !== run) return;
  if (!met) { aiAskRow(`안녕하세요, ${S.me.nickname || ''}님! 저는 육아 비서 나모예요. 👋\n${aiBaby().name}의 기록을 정리하고, 육아 혜택부터 청약, 대출, 적금 소식까지 찾아서 알려드려요.`); aiDraw(true); await aiType(1000); if (AI.step !== run) return; }
  aiAskRow('어떤 소식이 궁금하세요? 여러 개 골라도 돼요. 고른 소식에 필요한 것만 여쭤볼게요.');
  run.k = 'topics'; aiDraw(true);
}
async function aiIntroSay(text) {   // 내 답을 남기고, 앞의 질문과 같이 저장. intro 표시가 있으면 서버가 자유 대화에 넣지 않음(AI 회사로 안 보냄)
  const mine = aiAdd({ role: 'me', body: text, data: { intro: true } }), rows = AI.msgs.filter(m => m.ask); rows.forEach(m => { m.ask = false; });
  aiSeen(); await aiStore([...rows, mine].slice(-4));
}
async function aiIntroPick(v) {   // v: { say, patch, topics, later, more }
  const run = AI.step; if (!run || AI.busy || run.lock) return; run.lock = true;
  try {
    if (v.more) { run.k = v.more; return aiDraw(true); }   // 같은 질문의 다음 칸(혼인신고 날짜)
    if (v.topics) run.topics = v.topics;
    const last = run.k; run.k = 'wait'; AI.busy = true; aiDraw(true);
    if (v.patch) { const p = await aiPrefsSave(v.patch); if (!p) { AI.busy = false; run.k = last; return aiDraw(true); } run.p = p; }
    const saved = aiIntroSay(v.say);
    if (v.later) { await aiPrefsSave({ topics: [], gov_asked: true }); await aiType(900); AI.step = null; const r = aiAdd({ role: 'ai', body: '좋아요! 궁금할 때 아래 버튼을 누르거나 편하게 물어보세요. 알고 싶은 소식은 오른쪽 위 ⓘ에서 고를 수 있어요.' }); aiDraw(true); saved.then(() => aiStore([r])); return; }
    if (last === 'region') run.skipR = true; run.done = [...(run.done || []), last === 'wedDate' ? 'wed' : last];
    const t = run.topics, next = AI_STEPS.find(([k, need, known]) => !run.done.includes(k) && need.some(x => t.includes(x)) && !known(run.p) && !(k === 'spouse' && run.p.married === false) && !(k === 'region' && !(AI.regions && AI.regions.sido.length)));
    if (next) { await aiType(1000); if (AI.step !== run) return; aiAskRow(next[3]()); run.k = next[0]; return aiDraw(true); }
    const p = await aiPrefsSave({ topics: t, gov_asked: true }); AI.busy = false; if (!p) { AI.step = null; return aiDraw(true); }
    AI.step = null; await saved; await aiDigest('고마워요! 잘 적어 뒀어요. 📝\n이제 아침마다 우리 집에 맞는 소식을 몇 개씩 골라 알려드릴게요. 적어 둔 것은 ⓘ에서 언제든 바꾸거나 지울 수 있어요.');
  } finally { run.lock = false; }
}
// 내 맞춤 소식: 고른 소식마다 하나씩만 추려 한 장에. 더 보고 싶은 것은 버튼으로
const AI_DIG = { gov: 'gov', wed: 'wed', home: 'home', loan: 'finRent', save: 'fin', vax: 'vax' };
async function aiDigest(first) {
  const say = async (r, doing, ms) => { AI.busy = true; AI.doing = doing; aiDraw(true); await aiWait(ms); AI.busy = false; AI.doing = ''; const row = aiAdd({ role: 'ai', ...r }); aiDraw(true); await aiStore([row]); };
  const jobs = AI_TOPICS.filter(([k]) => aiPicked(k) && !(k === 'wed' && !(AI.prefs && AI.prefs.married)) && !(k === 'vax' && !aiBaby().born));
  const got = Promise.all(jobs.map(async ([k, ic, t]) => { try { const r = await aiAsk(AI_DIG[k]); return [k, ic, t, r && r.data]; } catch (_) { return [k, ic, t, null]; } }));
  if (first) await say({ body: first }, '', 1000);
  AI.busy = true; AI.doing = '맞는 소식을 추리는 중'; aiDraw(true); const [all] = await Promise.all([got, aiWait(1000)]);
  // 다 합쳐 세 개. 혜택과 청약 먼저, 남은 한 자리는 날마다 돌아가며. 나머지는 버튼으로
  const pool = [], asks = []; all.forEach(([k, ic, t, d]) => { if (!d) return; const h = `${ic} ${t}`;
    if ((d.rows || []).length) pool.push(...d.rows.slice(0, 3).map(r => ({ ...r, h, k }))); else if ((d.kpis || []).length) pool.push({ t: d.kpis[0].v, s: d.kpis[0].l, u: '', h, k }); });
  const ks = [...new Set(pool.map(r => r.k))], head = ks.filter(k => k === 'gov' || k === 'home'), tail = ks.filter(k => !head.includes(k)), dn = Math.floor(Date.now() / 864e5), ord = [...head, ...tail.map((_, i) => tail[(i + dn) % tail.length])];
  const rows = GiaReact.pickFew([...pool].sort((a, b) => ord.indexOf(a.k) - ord.indexOf(b.k)));
  AI_TOPICS.forEach(([k, ic, t]) => { if (ks.includes(k)) asks.push({ k: AI_DIG[k], t: `${ic} ${t.split('·')[0]} 더` }); });
  await say(rows.length ? { kind: 'stat', body: '내 맞춤 소식', data: { title: '✨ 지금 챙겨 볼 만한 것', rows, asks, note: '먼저 볼 만한 것만 골랐어요. 대상인지와 정확한 조건은 각 안내에서 확인해 주세요. 금리는 금융감독원에 공시된 값이고, 상품을 권하는 것이 아니에요.' } }
    : { body: '지금은 보여드릴 새 소식이 없어요. 새로 나오면 아침에 알려드릴게요.' }, '맞는 소식을 추리는 중', 300);
}
// 읽음 표시: 보내고 조금 뒤에 '읽음', 그다음 입력 중
function aiSeen() { AI.seen = false; const n = (AI.seenN = (AI.seenN || 0) + 1); setTimeout(() => { if (AI.seenN === n) { AI.seen = true; aiDraw(true); } }, 450); }
const AI_DOING = { hosp: '문 연 소아과를 찾는 중', gov: '혜택을 찾는 중', wed: '신혼 혜택을 찾는 중', home: '청약 공고를 찾는 중', fin: '적금을 찾는 중', finRent: '금리를 견줘 보는 중', finMort: '금리를 견줘 보는 중', loan: '안내를 찾는 중', due: '신청 기한을 세는 중', vax: '접종 날짜를 세는 중', week: '일주일을 돌아보는 중', night: '밤사이 기록을 넘겨 보는 중', sleep: '잠 기록을 보는 중', feed: '수유 기록을 세는 중', next: '다음 수유를 세는 중', diaper: '기저귀를 세는 중' };
function aiModel() {
  const b = aiBaby(), items = []; let day = '';
  AI.msgs.forEach(m => { const k = dkey(new Date(m.at)); if (k !== day) { day = k; items.push({ key: 's' + m.id, sep: fmtDate(k) }); } items.push(aiItem(m)); });
  { const l = AI.msgs.map(m => m.role).lastIndexOf('me'); if (l >= 0) { const it = items.find(x => x.key === 'a' + AI.msgs[l].id); if (it) it.seen = AI.seen ? '읽음' : '보냄'; } }
  return { key: 'ai', rev: AI.rev, loading: !AI.loaded && !AI.msgs.length, boy: b.boy, av: GiaReact.NAMO,
    hello: `안녕하세요, ${b.name}의 육아 비서예요`, intro: b.born ? '"분유 80 먹었어"처럼 말하면 바로 기록하고, 궁금한 것은 편하게 물어보세요.' : '궁금한 것은 편하게 물어보세요. 아기가 태어나면 수유·수면·기저귀 기록도 도와드릴게요.',
    items: aiHi(items), chips: aiChips(), busy: AI.busy,
typing: AI.busy && AI.seen, doing: AI.doing,
    step: AI.step && !AI.busy && AI.step.k !== 'wait' ? { k: AI.step.k, topics: AI_TOPICS, prefs: AI.step.p, regions: AI.regions } : null };
}
const aiActions = {
  pic: (id, i) => aiPic(id, i), chart: id => { const k = AI.keep[id]; if (k && k.chart) openViewer(k.chart, { name: 'gia_rhythm' }); }, book: (id, how) => aiBookGet(id, how), per: (id, a, b) => aiBookPer(id, a, b), perCount: (a, b) => aiBookCount(a, b), chip: c => aiSend(c.t, c.k), ask: k => aiSend(k === 'due' ? '부모급여·아동수당 신청 알려줘' : '', k),
  consent: (id, yes) => aiConsentPick(id, yes),
  undo: id => aiUndo(id), confirm: (id, yes) => aiConfirm(id, yes), ev: (id, how) => aiEvPick(id, how), dueOff: () => aiDueOff(),
  regions: () => aiRegions(), intro: v => aiIntroPick(v),
  vaxDone: (id, key) => aiVaxMark(id, key), vaxAdd: key => aiVaxAdd(key),
  go: t => { if (t === 'region') aiSettings(true); else if (t === 'aiset') aiSettings(); else if (t === 'album') setTab('album'); else if (t === 'cal') setTab('cal'); else if (t === 'feed') setTab('feed'); else setTab('today'); } };
function aiDraw(bottom) {
  if (!aiInRoom()) return;
  if (bottom) AI.rev++;
  GiaReact.live($('#chat'), 'aiRoom', { get: aiModel }, aiActions);
}
function aiHeadModel() { const b = aiBaby(); return { av: GiaReact.NAMO, boy: b.boy, sub: `육아 비서 · ${b.name}의 기록을 기억해요` }; }

// ----- 말 주고받기 -----
function aiAdd(m) { const id = 't' + (++AI.n); const row = { id, at: Date.now(), role: m.role, kind: m.kind || 'text', body: m.body || '', data: m.data || null }; if (m.undo) AI.undo[id] = m.undo; if (m.keep) AI.keep[id] = m.keep; AI.msgs.push(row); return row; }
async function aiStore(rows) {   // 서버에 남기고 진짜 번호로 바꿈 (안 되면 이 화면에만 남음)
  try {
    const { data, error } = await DB.rpc.aiSay({ p_items: rows.map(r => ({ role: r.role, kind: r.kind, body: r.body, ...(r.data ? { data: r.data } : {}) })) });
    if (error || !data || !Array.isArray(data.ids)) return;
    rows.forEach((r, i) => { const nid = data.ids[i]; if (nid == null) return; if (AI.undo[r.id]) { AI.undo[nid] = AI.undo[r.id]; delete AI.undo[r.id]; } if (AI.keep[r.id]) { AI.keep[nid] = AI.keep[r.id]; delete AI.keep[r.id]; } r.id = nid; });
    const last = rows[rows.length - 1]; AI.peek = { ...(AI.peek || {}), unread: 0, last: { id: last.id, role: last.role, kind: last.kind, body: last.body, at: last.at } };
    const ib = $('#inbox'); if (ib) ib._sig = null;
    aiDraw();
  } catch (_) {}
}
async function aiSend(text, kind) {
  text = String(text || '').trim();
  if (AI.busy || (!text && !kind)) return !text;
  if (roGuard()) return false;
  if (!kind && /^(?:내|우리|오늘(?:의)?)?맞춤소식(?:보여줘|알려줘)?[?.!]*$/.test(text.replace(/\s+/g, ''))) kind = 'digest';
  if (AI.step) { AI.step = null; AI.msgs = AI.msgs.filter(m => !m.ask); }   // 묻는 중에 다른 말을 하면 그 말에 먼저 답함(첫인사는 다음에 열 때 다시)
  const mine = text ? aiAdd({ role: 'me', body: text.slice(0, 300) }) : null, t0 = Date.now(); if (mine) aiSeen();
  const k = kind || aiIntent(text);
  AI.busy = true; AI.talked = true; AI.doing = AI_DOING[k] || ''; aiDraw(true);
  if (kind === 'digest') { if (mine) aiStore([mine]); await aiWait(500); AI.busy = false; await aiDigest(); return true; }
  let reply;
  try { reply = kind ? aiTag(await aiAsk(kind), kind.replace(/^f:/, '')) : await aiAnswer(text); } catch (e) { console.warn('ai', e); reply = { body: '잠깐 문제가 생겼어요. 다시 말해 주세요.' }; }
  await aiWait(Math.max(0, ([].concat(reply)[0].kind === 'rec' ? 750 : 1100) - (Date.now() - t0)));   // 읽음 → 입력 중이 눈에 보일 만큼만
  AI.seen = true; await aiPut(reply, mine);
  return true;
}
// 답 하나 또는 여러 개를 차례로 보여주고 남김
async function aiPut(reply, mine) {
  const l = [].concat(reply).filter(Boolean), rows = mine ? [mine] : [], dig = l.some(x => x.digest);
  for (const [i, x] of l.filter(y => !y.digest).entries()) { if (i) { AI.busy = true; aiDraw(true); await aiWait(550); } AI.busy = false; AI.doing = ''; rows.push(aiAdd({ role: 'ai', ...x })); aiDraw(true); if (x.keep && x.keep.imgs) { aiBookKeep(x.keep); if (aiInRoom() && !document.hidden) setTimeout(() => { if (aiInRoom()) aiBookView(x.keep); }, 450); } }   // 앨범은 다 만들면 바로 펼쳐 보여 줌
  AI.busy = false; AI.doing = ''; aiDraw(true); const st = rows.length ? aiStore(rows) : null; if (dig) { await st; await aiDigest(); }
}
const aiGeneral = s => /보통|평균|정상|적당|괜찮|왜|이유|언제부터|언제까지|언제쯤|추천|방법|어떻게(?!돼)|어떡|해도|줘도|먹여도|재워도|좋을까|좋아\?|도돼|도되|될까|차이|개월에|개월엔/.test(String(s).replace(/\s+/g, ''));
const aiQuestion = t => { const s = String(t).replace(/\s+/g, ''); return !/기록|적어줘|남겨/.test(s) && (aiGeneral(s) || /[?？]$|뭐야|뭘까|알려줘|인가요?$|일까요?$|할까요?$|될까요?$|나요$|는지/.test(s)); };
// 물음인지 → 어떤 물음인지
function aiIntent(text) {
  const s = String(text || '').replace(/\s+/g, '');
  const q = /[?？]|얼마|몇|언제|어때|어땠|알려|보여|정리|요약|뭐야|남았|어떻게돼/.test(s);
  if (!/가야|갈까|가볼까|다녀/.test(s) && (/소아과|소아청소년과|달빛어린이|어린이병원|아동병원/.test(s) && (q || /찾|근처|가까|추천|어디|여는|열었|문연|야간|주말|휴일|후기|동네/.test(s) || s.length <= 8) || /(?:근처|가까운|주변|동네)(?:에)?(?:있는)?병원/.test(s))) return 'hosp';   // "소아과 가야 해?"는 목록이 아니라 답을 해 줌
  if (/부모급여|아동수당|신청기한/.test(s)) return 'due';
  if (/특례|버팀목|디딤돌/.test(s)) return 'loan';
  if (/청약|특공|특별공급|분양|신혼희망타운|행복주택|임대주택/.test(s)) return 'home';
  if (/금리|이자/.test(s) || /적금|대출|예금|주담대/.test(s) && (q || s.length <= 10)) return /주담대|주택담보|집살/.test(s) ? 'finMort' : /전세/.test(s) ? 'finRent' : /대출/.test(s) ? (/금리|이자|은행/.test(s) ? 'finRent' : 'loan') : 'fin';
  if (/(?:신혼|부부|결혼|혼인).*(?:혜택|지원|정책)/.test(s)) return 'wed';
  if (/혜택|지원금|첫만남|바우처|장려금/.test(s)) return 'gov';
  if (/(?:기록|패턴).*(?:흥미|재미|재밌|신기|특이|패턴)|(?:흥미|재미|재밌|신기).*(?:기록|패턴)|패턴/.test(s)) return 'insight';
  if (/도움말|뭐할수|무엇을할수|뭘할수|사용법/.test(s)) return 'help';
  // 기록이 아니라 일반적인 육아 질문("보통 몇 번 먹어?", "왜 안 자?")은 숫자 카드 대신 자유 대화로
  if (aiGeneral(s)) return null;
  if (/리포트|주간(?:정리|요약|기록)/.test(s) || /이번주|일주일|한주/.test(s) && /수유|먹|잤|잠|수면|기저귀|기록|정리|요약|어땠|어때/.test(s)) return 'week';
  if (!q) return null;
  if (/예방접종|접종|주사/.test(s)) return 'vax';
  if (/어젯밤|어제밤|밤사이|간밤|지난밤/.test(s) && /잤|잠|수면/.test(s)) return 'night';
  if (/잤|잠|수면|낮잠/.test(s)) return 'sleep';
  if (/다음수유|언제먹|마지막수유|수유시간|언제줘/.test(s)) return 'next';
  if (/수유|먹었|분유|모유|맘마|유축/.test(s)) return 'feed';
  if (/기저귀|소변|대변|응가/.test(s)) return 'diaper';
  return null;
}
// ----- 우리 앱 자료 찾아 답하기 -----
// 사진을 물으며 말한 사람: "외할머니가 올린 사진"
function aiWho(text) { const s = String(text).replace(/\s+/g, ''), l = [...Object.values(S.members || {}).map(m => String((m && m.nickname) || '').replace(/\s+/g, '')), '외할머니', '외할아버지', '친할머니', '친할아버지', '할머니', '할아버지', '엄마', '아빠', '이모', '고모', '삼촌'].filter(x => x.length >= 2).sort((a, b) => b.length - a.length); return l.find(x => new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, '') + '(?:님)?(?:이|가|께서)?(?:새로)?(?:올린|올렸|찍은|보낸)').test(s)) || ''; }
// ----- 기록 그림과 앨범(PDF): 이 휴대폰에서 그림. 파일은 서버에 남기지 않고, 다시 열면 다시 만듦 -----
const aiLogs = async (from, to) => { const { data } = await byBaby(DB.babyLogs.selectByStartedAtGteStartedAtLt3(new Date(from - 12 * 3600e3).toISOString(), new Date(to).toISOString())); return devFilter(data) || []; };
const aiDaysOf = (from, to, max) => { const out = []; for (let k = dkey(new Date(to - 1)); out.length < max && parseKey(k).getTime() >= from; k = addDays(k, -1)) out.unshift(k); return out; };
async function aiChart(to, n) {
  const end = parseKey(to).getTime() + 864e5, birth = S.fam.baby_birth ? parseKey(String(S.fam.baby_birth).slice(0, 10)).getTime() : 0, days = aiDaysOf(Math.max(birth, end - n * 864e5), end, n), logs = await aiLogs(parseKey(days[0]).getTime(), end), B = await GiaReact.book();
  return { url: URL.createObjectURL(await B.rhythmImage({ title: `${aiBaby().name}의 하루 리듬`, sub: `${fmtDate(days[0])} ~ ${fmtDate(days[days.length - 1])}`, logs, days })) };
}
async function aiInsight() {
  const b = aiBaby(); AI.doing = '기록을 하나하나 넘겨 보는 중'; aiDraw(); let r = null; try { const x = await DB.rpc.aiInsight({ p_baby: b.id }); r = x.error ? null : x.data; } catch (_) {}
  if (!r) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
  const B = await GiaReact.book(), rows = B.facts(r, b.name, Math.floor(Date.now() / 864e5)).map(f => ({ h: '', t: f.t, s: f.s, u: '' }));
  if (rows.length < 2) return { body: '아직 기록이 조금 모자라요. 며칠만 더 쌓이면 재미있는 점을 찾아 드릴게요. 🌱', data: { intro: true, card: 'insight' } };
  AI.doing = '그림을 그리는 중'; aiDraw(); const to = dkey(new Date()), n = 10; let c = null; try { c = await aiChart(to, n); } catch (e) { console.warn('chart', e); }
  return { kind: 'stat', body: `${b.name} 기록에서 찾은 재미있는 점`, data: { intro: true, card: 'insight', title: `🔎 ${b.name} 기록에서 찾은 재미있는 점`, ...(c ? { chart: { to, n } } : {}), rows, note: '남긴 기록만으로 셌어요. 빠진 기록이 있으면 실제와 다를 수 있어요.' }, keep: c ? { chart: c.url } : null };
}
// 앨범에 담을 기간. 말 속에 없으면 null → 기간부터 물어봄
function aiSpan(text, range) {
  const now = Date.now(), birth = S.fam.baby_birth ? String(S.fam.baby_birth).slice(0, 10) : null, t = GiaReact.pastOf(text, now, birth) || GiaReact.whenOf(text, now) || range; if (t && t.from < now) return { from: t.from, to: Math.min(t.to, now), label: t.label };
  return null;
}
function aiBookAsk() {   // 언제 사진으로 만들지 고르는 카드. per: [이름, 시작한 날, 끝난 날]
  const today = dkey(new Date()), b0 = S.fam.baby_birth ? String(S.fam.baby_birth).slice(0, 10) : '', m1 = today.slice(0, 8) + '01', pe = addDays(m1, -1), per = [];
  if (b0 && b0 <= today) per.push(['태어나서 지금까지', b0, today]); if (per.length && Date.parse(today) - Date.parse(b0) > AI_YEAR) per[0] = ['최근 1년', addDays(today, -364), today]; if (!b0 || b0 < m1) per.push(['이번 달', m1, today], ['지난달', !b0 || b0 < pe.slice(0, 8) + '01' ? pe.slice(0, 8) + '01' : b0, pe]); per.push(['최근 일주일', addDays(today, -6), today]);
  return { kind: 'stat', body: '언제 사진으로 앨범을 만들까요?', data: { intro: true, card: 'book', title: '📕 언제 사진으로 만들까요?', per, max: today } };
}
function aiSpanOf(a, b) {   // 고른 두 날짜 → 기간
  const [, m, d] = a.split('-').map(Number), [, m2, d2] = b.split('-').map(Number), t = dkey(new Date()), b0 = S.fam.baby_birth ? String(S.fam.baby_birth).slice(0, 10) : '', full = a.slice(0, 7) === b.slice(0, 7) && d === 1 && (b === t || addDays(b, 1).slice(8) === '01');
  return { from: parseKey(a).getTime(), to: Math.min(parseKey(b).getTime() + 864e5, Date.now()), label: a === b0 && b === t ? '태어나서 지금까지' : full ? `${m}월` : a === b ? `${m}월 ${d}일` : `${m}월 ${d}일~${m === m2 && a.slice(0, 4) === b.slice(0, 4) ? '' : m2 + '월 '}${d2}일` };
}
async function aiBookCount(a, b) { try { const s = aiSpanOf(a, b), x = await DB.rpc.aiFind({ p_what: 'album', p_from: new Date(s.from).toISOString(), p_to: new Date(s.to).toISOString(), p_baby: aiBaby().id }); return x.error ? null : (x.data && x.data.n) || ((x.data && x.data.pics) || []).length; } catch (_) { return null; } }
async function aiBookPer(id, a, b) {
  const m = AI.msgs.find(x => x.id === id), ok = v => /^\d{4}-\d{2}-\d{2}$/.test(v); if (!m || !m.data || !m.data.per || m.data.perDone || AI.busy || !ok(a) || !ok(b) || a > b) return;
  const patch = { perDone: [a, b] }; m.data = { ...m.data, ...patch }; if (typeof id === 'number') DB.rpc.aiMark({ p_id: id, p_patch: patch }).then(() => {}, () => {});
  AI.busy = true; aiDraw(true); let x; try { x = await aiMakeBook(aiSpanOf(a, b)); } catch (e) { console.warn('book', e); x = { body: '앨범을 만들다가 멈췄어요. 다시 한 번 말해 주세요.' }; } return aiPut(x);
}
// 파일 이름: 지아 앨범 2026.12.08-12.25
function aiBookFile(k) { const f = t => dkey(new Date(t)).replace(/-/g, '.'), a = f(k.from), b = f(k.to - 1); return `${aiBaby().name} 앨범 ${a}${a === b ? '' : '-' + (a.slice(0, 4) === b.slice(0, 4) ? b.slice(5) : b)}`; }
// 앨범 PDF 내보내기: save 휴대폰에 바로 저장 · share 다른 앱으로 · send Gia 톡방에 첨부파일로
async function aiBookOut(k, how) {
  try { if (how === 'send') return openFileForward(new File([k.book], fileName(k.file, 'pdf'), { type: 'application/pdf' })); return await (how === 'share' ? fileShare : fileSave)(k.book, k.file, 'pdf'); }
  catch (e) { console.warn('book out', e); toast(how === 'share' ? '공유하지 못했어요. 다시 눌러 주세요.' : 'PDF를 저장하지 못했어요. 다시 눌러 주세요.'); }
}
// 앨범에 넣을 장수: 한 주 남짓이면 10장, 한 달까지 15장, 그보다 길면 20장
const aiBookWant = sp => { const d = (sp.to - sp.from) / 864e5; return d <= 10 ? 10 : d <= 32 ? 15 : d <= 100 ? 20 : d <= 190 ? 30 : 40; };
// 앨범 하나는 최대 1년. 말로 더 길게 부탁하면 마지막 1년으로 맞춤
const AI_YEAR = 366 * 864e5, aiBookYear = sp => (sp.to - sp.from > AI_YEAR + 864e5 ? { ...sp, from: parseKey(addDays(dkey(new Date(sp.to - 1)), -364)).getTime(), label: '최근 1년', cut: true } : sp);
// 앨범 테마: 매달 서버에 새로 들어온 것을 받아 둠(12시간에 한 번). 못 받으면 받아 둔 것과 앱에 든 것으로
async function aiThemes(B, need) {
  let c = null; try { c = JSON.parse(localStorage.getItem('gia_themes') || 'null'); } catch (_) {} if (c && c.l) B.addThemes(c.l);
  if (!c || !(Date.now() - c.at < 12 * 36e5) || (need && need !== 'classic' && !B.themeBy(need))) try { const r = await Promise.race([DB.rpc.albumThemes(), aiWait(6000)]); if (r && Array.isArray(r.data)) { B.addThemes(r.data); try { localStorage.setItem('gia_themes', JSON.stringify({ at: Date.now(), l: r.data })); } catch (_) {} } } catch (_) {}
}
function aiThemeNext(B) { let seen = []; try { seen = JSON.parse(localStorage.getItem('gia_theme_seen') || '[]'); } catch (_) {} const [k, s] = B.nextTheme(seen, dkey(new Date())); try { localStorage.setItem('gia_theme_seen', JSON.stringify(s)); } catch (_) {} return k; }
// 예쁜 사진 고르기. ① 휴대폰에서 흐림·어두움을 재고 같은 장면을 추림 ② 켠 사람은 작게 줄인 사진을 높은 모델이 보고 고름(얼굴 자리·한마디까지) ③ 안 되면 ①만으로
async function aiBookPick(B, pics, want, say) {
  const pool = B.pickPhotos(pics, Math.min(100, Math.max(60, Math.round(want * 2.5)))), n = pool.length, got = new Map(); let done = 0; await signThumbs(pool.map(p => p.p), 800).catch(() => {}); const q = [...pool];
  await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { for (let p; (p = q.shift()); ) { try { got.set(p.p, await B.small(await aiPicSmall(p.p))); } catch (_) {} say(`사진을 살펴보는 중 (${++done}/${n})`); } }));
  const seen = pool.filter(p => got.has(p.p)).map(p => ({ ...p, g: got.get(p.p).g })); if (!seen.length) return { photos: pool.slice(0, want) };
  const cand = B.sift(seen, want); if (AI.consent && AI.consent.chat && AI.consent.photos && cand.length > 1) { say('예쁜 사진을 고르는 중');
    try { const r = await DB.rpc.giaAlbum({ photos: cand.map(p => got.get(p.p).b64), want: Math.min(want, cand.length) }), d = r.error ? null : r.data;
      if (d && Array.isArray(d.picks) && d.picks.length > 1) { const at = new Map(d.picks.map(x => [x.i, x])), photos = cand.map((p, i) => (at.has(i) ? { ...p, ...at.get(i), i: undefined } : null)).filter(Boolean), cv = cand[d.cover]; return { photos, cover: photos.find(p => cv && p.p === cv.p) || (cv ? { ...cv } : null), line: d.line || '', ai: true }; }
      return { photos: B.pickLocal(cand, want), why: d && d.off }; } catch (_) {} }
  return { photos: B.pickLocal(cand, want) };
}
// 이미 만든 앨범을 다시 펼칠 때: 그때 고른 사진 그대로(다시 고르지 않음). 그사이 지운 사진은 빠짐
function aiBookAgain(sp, pics) {
  if (!Array.isArray(sp.pick)) return null; const by = new Map(pics.map(p => [p.p, p])), one = ([p, x, y, s, cap]) => (by.has(p) ? { ...by.get(p), ...(x >= 0 ? { x, y } : {}), star: !!s, cap } : null), photos = sp.pick.map(one).filter(Boolean);
  return photos.length ? { photos, cover: photos.find(p => p.p === sp.cv) || by.get(sp.cv) || null, line: sp.line || '', ai: !!sp.ai } : null;
}
// 사진 달력(표지 + 열두 달). 최근 1년 사진에서 고르고, 공휴일·아기 생일·캘린더 일정을 날짜 칸에 적음. 모두 휴대폰 안에서 만듦
async function aiCalMarks(y) {
  const m = {}, put = (k, t, c) => { if (String(k).startsWith(y + '-')) (m[k] = m[k] || []).push({ t, c }); };
  for (const x of S.babies || []) { const d = x.baby_birth ? String(x.baby_birth).slice(0, 10) : '', nm = x.baby_first || x.baby_name || '아기', n = d ? y - +d.slice(0, 4) : -1; if (!d) continue; if (n === 0) put(d, `${nm} 태어난 날`, 'baby'); else if (n > 0) put(`${y}${d.slice(4) === '-02-29' && (y % 4 || (!(y % 100) && y % 400)) ? '-02-28' : d.slice(4)}`, n === 1 ? `${nm} 첫돌` : `${nm} ${n}번째 생일`, 'baby'); put(addDays(d, 99), `${nm} 백일`, 'baby'); }
  let n = 0; try { const { data } = await DB.babyEvents.select(), seen = new Set(); for (const e of devFilterEvents(data)) { const k = dkey(e.starts_at), t = String(e.title || '').trim(); if (e.kind === 'todo' || !t || !k.startsWith(y + '-') || seen.has(k + t) || (/백일|첫돌|생일/.test(t) && (m[k] || []).some(q => q.c === 'baby'))) continue; seen.add(k + t); put(k, t, 'ev'); n++; } } catch (e) { console.warn('cal ev', e); }
  return { m, n };
}
function aiCalNext(B) { let seen = []; try { seen = JSON.parse(localStorage.getItem('gia_cal_seen') || '[]'); } catch (_) {} const [k, s] = B.nextCal(seen); try { localStorage.setItem('gia_cal_seen', JSON.stringify(s)); } catch (_) {} return k; }
async function aiMakeCal(sp) {
  const b = aiBaby(), say = t => { AI.doing = t; aiDraw(); }, now = new Date(), y = sp.cal, B = await GiaReact.book(); if (!B.calYears.includes(y) || y > now.getFullYear() + 1 || y < now.getFullYear()) return { body: `${now.getFullYear() >= B.calYears[0] ? `${now.getFullYear()}년과 ` : ''}${now.getFullYear() + 1}년 달력을 만들 수 있어요. 예: "${now.getFullYear() + 1}년 달력 만들어줘"`, data: { intro: true, card: 'book' } };
  if (!AI.consent) { try { const r = await DB.rpc.aiConsent(); if (r.data) AI.consent = r.data; } catch (_) {} }
  const to = sp.to || Date.now(), from = sp.from || parseKey(addDays(dkey(now), -364)).getTime();
  if (AI.consent && AI.consent.chat && !AI.consent.photosAsked && !sp.pages) return { kind: 'stat', body: '예쁜 사진을 AI가 골라 드릴까요?', data: { intro: true, card: 'book', consent: true, cpic: true, span: { cal: y, from, to }, cy: '네, 골라 주세요', cn: '그냥 만들어 주세요', title: '🗓️ 달력에 넣을 사진을 AI가 골라 드릴까요?', note: '사진을 작게 줄여 미국의 AI 회사 Anthropic에 보내면, 잘 나온 사진만 골라 달력을 만들어요. 이름과 날짜는 보내지 않아요.\n한 번만 여쭤보고, 나모 설정에서 언제든 바꿀 수 있어요.' } };
  say('달력에 넣을 사진을 찾는 중'); let r = null; try { const x = await DB.rpc.aiFind({ p_what: 'album', p_from: new Date(from).toISOString(), p_to: new Date(to).toISOString(), p_baby: b.id }); r = x.error ? null : x.data; } catch (_) {}
  if (!r) return { body: '사진을 불러오지 못했어요. 잠시 뒤에 다시 말해 주세요.' }; if (!(r.pics || []).length) return { body: '최근 1년 동안 찍은 사진이 없어서 달력을 만들지 못했어요. 앨범에 사진을 올린 뒤 다시 말해 주세요.', data: { intro: true, card: 'book' } };
  const k = aiBookAgain(sp, r.pics) || await aiBookPick(B, r.pics, 13, say), photos = k.photos, all = r.n || r.pics.length; await signUrls([...photos, k.cover].filter(Boolean).map(p => p.p)); await TAB.load('cal').catch(() => {}); const mk = await aiCalMarks(y), title = `${y}년 ${b.name} 달력`;
  let th = sp.th || (Array.isArray(sp.pick) ? 'season' : ''); if (!th) th = aiCalNext(B);
  const o = await B.makeBook({ cal: { y, th, name: b.name, marks: mk.m }, title, line: k.line, cover: k.cover, photos, dayText: x => [x, ''], load: p => aiPicBlob(p.p) }, (i, n) => say(i < n ? `사진을 받는 중 (${i}/${n})` : '달력을 그리는 중'));
  if (!o.n) return { body: '사진을 하나도 받아 오지 못했어요. 인터넷 연결을 확인하고 다시 말해 주세요.' };
  const how = all > o.n ? (k.ai ? `사진은 ${all}장 가운데 AI가 예쁜 ${o.n}장을 골랐어요.` : `사진은 ${all}장 가운데 ${o.n}장을 골랐어요.`) + (o.n < 12 ? ' 비슷하거나 흐린 사진을 빼고 나니 모자라서 몇 장은 두 번 넣었어요.' : '') : o.n < 12 ? `사진이 ${o.n}장이라 몇 장은 두 번 넣었어요.` : '';
  return { kind: 'stat', body: `${title} (${o.pages}쪽)`, data: { intro: true, card: 'book', title: `🗓️ ${title}을 만들었어요`, book: { cal: y, from, to, title, pages: o.pages, n: o.n, pick: photos.map(p => [p.p, Math.round(p.x ?? -1), Math.round(p.y ?? -1), p.star ? 1 : 0, p.cap || '']), cv: k.cover ? k.cover.p : '', line: k.line || '', ai: k.ai ? 1 : 0, th }, note: `${o.pages}쪽 · ${B.calName(th)} 테마예요. 공휴일과 ${b.name} 생일${mk.n ? `, 캘린더 일정 ${mk.n}개를` : '을'} 날짜 칸에 적었어요. ${how}${o.bad ? ` ${o.bad}장은 받아 오지 못해서 뺐어요.` : ''} 나중에 정해지는 임시공휴일은 빠져 있을 수 있어요.` }, keep: { book: o.blob, title, file: `${b.name} 달력 ${y}`, thumb: URL.createObjectURL(o.thumb), imgs: o.imgs.map(x => URL.createObjectURL(x)) } };
}
async function aiMakeBook(sp) {
  if (sp.cal) return aiMakeCal(sp); sp = aiBookYear(sp);
  const b = aiBaby(), say = t => { AI.doing = t; aiDraw(); }; if (!AI.consent) { try { const r = await DB.rpc.aiConsent(); if (r.data) AI.consent = r.data; } catch (_) {} }
  if (AI.consent && AI.consent.chat && !AI.consent.photosAsked && !sp.pages) return { kind: 'stat', body: '예쁜 사진을 AI가 골라 드릴까요?', data: { intro: true, card: 'book', consent: true, cpic: true, span: { from: sp.from, to: sp.to, label: sp.label, ...(sp.cut ? { cut: true } : {}) }, cy: '네, 골라 주세요', cn: '그냥 만들어 주세요', title: '📕 예쁜 사진을 AI가 골라 드릴까요?', note: '사진을 작게 줄여 미국의 AI 회사 Anthropic에 보내면, 잘 나온 사진만 골라 앨범을 만들어요. 이름과 날짜는 보내지 않아요.\n한 번만 여쭤보고, 나모 설정에서 언제든 바꿀 수 있어요.' } };
  say('앨범에 넣을 사진을 찾는 중'); let r = null; try { const x = await DB.rpc.aiFind({ p_what: 'album', p_from: new Date(sp.from).toISOString(), p_to: new Date(sp.to).toISOString(), p_baby: b.id }); r = x.error ? null : x.data; } catch (_) {}
  if (!r) return { body: '사진을 불러오지 못했어요. 잠시 뒤에 다시 말해 주세요.' }; if (!(r.pics || []).length) return { body: `${sp.label}에 찍은 사진이 없어서 앨범을 만들지 못했어요. 다른 기간을 말해 주세요. 예: "이번 달 앨범 만들어줘"`, data: { intro: true, card: 'book' } };
  const B = await GiaReact.book(), k = aiBookAgain(sp, r.pics) || await aiBookPick(B, r.pics, aiBookWant(sp), say), photos = k.photos; await signUrls([...photos, k.cover].filter(Boolean).map(p => p.p)); let logs = [], days = [], facts = [], stats = [];
  if (b.born) try { days = aiDaysOf(sp.from, sp.to, 10); logs = await aiLogs(parseKey(days[0]).getTime(), sp.to); if (logs.length < 10) days = []; else { const near = Date.now() - sp.to < 2 * 864e5, i = near ? await DB.rpc.aiInsight({ p_baby: b.id }) : null; facts = i && i.data ? B.facts(i.data, b.name) : []; const s = sp.to - sp.from <= 62 * 864e5 ? await aiStat(sp.from, sp.to) : null; if (s) stats = [['수유', s.feeds + '번'], ...(s.ml > 0 ? [['젖병으로', (s.ml / 1000).toFixed(1) + 'L']] : []), ['기저귀', s.diapers + '번'], ['찍은 사진', (r.n || r.pics.length) + '장']].filter(x => !/^0(?:번|장)$/.test(x[1])); } } catch (e) { console.warn('book logs', e); days = []; }
  const all = sp.label === '태어나서 지금까지', mon = sp.label === '이번 달' || sp.label === '지난달' ? new Date(sp.from).getMonth() + 1 + '월' : sp.label, title = all ? `${b.name}의 앨범` : `${b.name}의 ${mon} 앨범`, Y = k => { const [y, m, d] = k.split('-'); return `${y}년 ${+m}월 ${+d}일`; }, D0 = photos[0].d, D1 = photos[photos.length - 1].d, g = (S.babies.find(x => x.id === b.id) || {}).baby_gender || S.fam.baby_gender;
  await aiThemes(B, sp.th); const th = sp.th ? (sp.th === 'classic' || B.themeBy(sp.th) ? sp.th : 'classic') : Array.isArray(sp.pick) ? 'classic' : aiThemeNext(B);   // 예전에 만든 앨범은 그때 모습(기본)으로
  const o = await B.makeBook({ theme: th, title, sub: D0 === D1 ? Y(D0) : `${Y(D0)} ~ ${D0.slice(0, 4) === D1.slice(0, 4) ? Y(D1).replace(/^\d+년 /, '') : Y(D1)}`, foot: '우리 가족의 기록', line: k.line, gender: g, cover: k.cover, photos, logs, days, facts, stats, dayText: k => { const n = S.fam.baby_birth ? Math.round((parseKey(k) - parseKey(String(S.fam.baby_birth).slice(0, 10))) / 864e5) : -1; return [`${+k.slice(5, 7)}월 ${+k.slice(8)}일`, n === 0 ? '태어난 날' : n === 99 ? '백일' : n > 0 ? GiaReact.ageText(n) : '']; },
    load: p => aiPicBlob(p.p) }, (i, n) => say(i < n ? `사진을 받는 중 (${i}/${n})` : '책으로 엮는 중'));
  if (!o.n) return { body: '사진을 하나도 받아 오지 못했어요. 인터넷 연결을 확인하고 다시 말해 주세요.' };
  const all1 = r.n || r.pics.length, how = all1 > o.n ? (k.ai ? `${all1}장 가운데 AI가 예쁜 ${o.n}장을 골랐어요.` : `${all1}장 가운데 ${o.n}장을 골랐어요.`) + (k.why === 'daily' ? ' 오늘은 AI로 고르는 횟수를 다 써서 휴대폰이 골랐어요.' : '') : `사진 ${o.n}장이에요.`;
  return { kind: 'stat', body: `${title} (${o.pages}쪽)`, data: { intro: true, card: 'book', title: `📕 ${title}을 만들었어요`, book: { from: sp.from, to: sp.to, label: sp.label, title, pages: o.pages, n: o.n, pick: photos.map(p => [p.p, Math.round(p.x ?? -1), Math.round(p.y ?? -1), p.star ? 1 : 0, p.cap || '']), cv: k.cover ? k.cover.p : '', line: k.line || '', ai: k.ai ? 1 : 0, th }, note: `${o.pages}쪽 · ${B.themeName(th)} 테마예요. ${sp.cut ? '앨범은 최대 1년까지라 최근 1년으로 만들었어요. ' : ''}${how}${o.bad ? ` ${o.bad}장은 받아 오지 못해서 뺐어요.` : ''}` }, keep: { book: o.blob, title, file: aiBookFile(sp), thumb: URL.createObjectURL(o.thumb), imgs: o.imgs.map(b => URL.createObjectURL(b)) } };
}
async function aiPicSmall(p) { const u = (S.urls['t800:' + p] || {}).url; if (u) try { const f = await fetch(u); if (f.ok) return await f.blob(); } catch (_) {} return aiPicBlob(p); }   // 살펴볼 때는 작은 사진이면 충분
// 앨범에 넣을 사진 한 장: 원본을 세 번까지(두 번째부터는 주소를 새로 받아 저장해 둔 것 없이), 그래도 안 되면 작은 사진으로라도
async function aiPicBlob(p) {
  const get = async (u, o) => { if (!u) throw new Error('no url'); const c = new AbortController(), t = setTimeout(() => c.abort(), 25000); try { const f = await fetch(u, { ...o, signal: c.signal }); if (!f.ok) throw new Error('img ' + f.status); const b = await f.blob(); if (b.size < 200 || /^text\//.test(b.type)) throw new Error('img empty'); return b; } finally { clearTimeout(t); } };
  for (let i = 0; i < 3; i++) { try { if (i) { await aiWait(500 * i); delete S.urls[p]; await signUrls([p]); } return await get(urlOf(p), i ? { cache: 'reload' } : {}); } catch (e) { if (i === 2) console.warn('book pic', p, e); } }
  await signThumbs([p], 800); return get((S.urls['t800:' + p] || {}).url);
}
// 앨범을 앱 안에서 한 장씩 넘겨 봄
function aiBookView(k) { if (k && k.imgs && k.imgs.length) openViewer(k.imgs.map(src => ({ src, name: k.title || 'gia', book: k }))); }
function aiBookKeep(k) { const old = Object.entries(AI.keep).filter(([, x]) => x && x.imgs && x !== k); old.slice(0, Math.max(0, old.length - 1)).forEach(([id, x]) => { [...x.imgs, x.thumb].forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} }); delete AI.keep[id]; }); }   // 휴대폰 메모리: 최근 두 권만 들고 있음
async function aiBookTheme(m) {   // 같은 사진으로 테마만 바꿔 다시 엮음 (사진을 다시 고르지 않아 돈이 안 듦)
  AI.busy = true; AI.seen = true; aiDraw(true); let r; try { const B = await GiaReact.book(); const nx = m.data.book.cal ? aiCalNext : aiThemeNext; if (!m.data.book.cal) await aiThemes(B); let th = nx(B); if (th === (m.data.th || m.data.book.th)) th = nx(B); r = await aiMakeBook({ ...m.data.book, cut: false, th }); } finally { AI.busy = false; AI.doing = ''; }
  if (!r.keep) { aiDraw(true); return toast(r.body); } const k = AI.keep[m.id] = r.keep, th = r.data.book.th; aiBookKeep(k); m.data = { ...m.data, th, note: r.data.note }; if (typeof m.id === 'number') DB.rpc.aiMark({ p_id: m.id, p_patch: { th, note: r.data.note } }).then(() => {}, () => {}); aiDraw(true); return aiBookView(k);
}
async function aiBookGet(id, how) {   // 카드의 단추. how: save·share·send, 없으면 앱 안에서 보기
  const m = AI.msgs.find(x => x.id === id); if (!m || !m.data || !m.data.book || AI.busy) return; let k = AI.keep[id];
  try {
    if (how === 'theme') return await aiBookTheme(m);
    if (!k || !k.book) {   // 앱을 다시 켠 뒤에는 새로 만듦(파일은 서버에 남기지 않으므로)
      AI.busy = true; AI.seen = true; aiDraw(true); let r; try { r = await aiMakeBook(m.data.th ? { ...m.data.book, th: m.data.th } : m.data.book); } finally { AI.busy = false; AI.doing = ''; } if (!r.keep) { aiDraw(true); return toast(r.body); }
      k = AI.keep[id] = r.keep; aiBookKeep(k); m.data = { ...m.data, note: r.data.note }; aiDraw(); }
    return how ? await aiBookOut(k, how) : aiBookView(k);
  } catch (e) { console.warn('book', e); aiDraw(); toast('앨범을 열지 못했어요. 다시 눌러 주세요.'); }
}
async function aiPicSign(l) { const v = (l || []).filter(x => x.v), i = (l || []).filter(x => !x.v); await Promise.all([signThumbs(i.map(x => x.p), 800), signUrls([...(l || []).map(x => x.p), ...v.map(x => x.o).filter(Boolean)])]).catch(() => {}); }
function aiPic(id, idx) { const m = AI.msgs.find(x => x.id === id), l = (m && m.data && m.data.pics) || []; if (!l.length) return; aiPicSign(l).then(() => openViewer(l.map(x => ({ src: urlOf(x.p), video: !!x.v, poster: x.o ? urlOf(x.o) : '', name: 'gia', date: x.d || null, taken: x.t || null, fwd: { path: x.p, poster: x.o || null, w: x.w || null, h: x.h || null, video: !!x.v } })), { idx })); }
const AI_FIND = { photo: '사진첩을 살펴보는 중', comment: '댓글을 살펴보는 중', like: '좋아요를 세는 중', event: '캘린더를 넘겨 보는 중', growth: '성장 기록을 찾는 중', visit: '누가 다녀갔는지 보는 중', health: '건강 기록을 찾는 중' };
async function aiFind(what, text, opt = {}) {
  const past = what === 'photo' || what === 'taken' ? GiaReact.pastOf(text, Date.now(), S.fam.baby_birth) || opt.range || null : null, near = past ? null : GiaReact.whenOf(text), up = /올라|올린|올렸/.test(text) && !/찍/.test(text), taken = what === 'taken' || (what === 'photo' && (/찍/.test(text) || (!up && (!!past || !!(near && near.to <= parseKey(dkey(new Date())).getTime()))))); if (taken) what = 'photo'; const who = what === 'photo' ? opt.who || aiWho(text) : '', whoG = who && who + ((who.charCodeAt(who.length - 1) - 44032) % 28 > 0 ? '이' : '가'), pw = (taken ? 'taken' : what) + (who ? ':' + who : ''); if (past && !opt.when) opt = { ...opt, when: past };   // '오늘 찍은'과 '오늘 올라온'은 다름
  const b = aiBaby(), now = Date.now(), ev = what === 'event', d0 = parseKey(dkey(new Date())).getTime(), data = x => ({ intro: true, app: true, ctx: { k: 'find', what: taken ? 'taken' : what }, ...x });   // intro: 가족 자료가 든 답은 AI 회사로 보내는 대화에서 빠짐
  if (what === 'age' && S.fam.baby_birth && /백일|돌|\d+일/.test(text)) { const bd = String(S.fam.baby_birth).slice(0, 10), m = /(\d{2,3})일/.exec(text), k = /백일/.test(text) ? addDays(bd, 99) : /돌/.test(text) ? `${+bd.slice(0, 4) + 1}${bd.slice(4)}` : m ? addDays(bd, +m[1] - 1) : null;
    if (k) { const n = Math.round((parseKey(k) - parseKey(dkey(new Date()))) / 864e5), nm = /백일/.test(text) ? '백일' : /돌/.test(text) ? '첫돌' : `${+m[1]}일`; return { body: `${b.name}의 ${nm}은 ${fmtDate(k)}이에요. ${n === 0 ? '바로 오늘이에요! 🎉' : n > 0 ? `${n}일 남았어요.` : `${-n}일 지났어요.`}`, data: data() }; } }
  if (what === 'age') { const d = aiDays(); return { body: d == null ? '아직 태어난 날이 적혀 있지 않아요.' : d < 0 ? '아직 태어나기 전이에요.' : `${b.name}${(b.name.charCodeAt(b.name.length - 1) - 44032) % 28 > 0 ? '이는' : '는'} 오늘로 ${GiaReact.ageText(d)}이에요.`, data: data() }; }
  const one = ev && (opt.day || (GiaReact.dayOf(text, now) || {}).day), w = opt.when || (one ? { from: parseKey(one).getTime(), to: parseKey(one).getTime() + 864e5, label: one === dkey(new Date()) ? '오늘' : one === addDays(dkey(new Date()), 1) ? '내일' : fmtDate(one), one: true } : null) || GiaReact.whenOf(text, now, ev) || (ev ? { from: d0, to: d0 + 31 * 864e5, label: '앞으로 한 달' } : what === 'photo' && (who || !/올라왔|올렸|있/.test(text)) ? { from: d0 - (who ? 365 : 30) * 864e5, to: d0 + 864e5, label: '최근' } : { from: d0, to: d0 + 864e5, label: '오늘', one: true });
  AI.doing = AI_FIND[what] || ''; aiDraw();
  let r = null; try { const x = await DB.rpc.aiFind({ p_what: pw, p_from: new Date(w.from).toISOString(), p_to: new Date(w.to).toISOString(), p_baby: b.id }); r = x.error ? null : x.data; } catch (_) {}
  if (!r) return { body: '지금은 자료를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 물어봐 주세요.' };
  const ago = t => { const a = shortAgo(t); return a === '방금' ? '방금' : a + ' 전'; }, hm2 = t => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }), dayT = t => fmtDate(dkey(new Date(t))), topic = w.label + (/^(?:오늘|내일)$/.test(w.label) ? '은' : /^(?:어제|그제|모레)$/.test(w.label) ? '는' : '에는');
  if (what === 'photo') {   // 앨범으로 보내지 않고, 사진을 방에 바로 보여줌. 누르면 크게 보임
    const n = r.photos + r.videos, verb = taken ? '찍은' : '올라온', cnt = x => [x.photos ? `사진 ${x.photos}장` : '', x.videos ? `영상 ${x.videos}개` : ''].filter(Boolean).join(', '), by = l => { const c = {}; (l || []).forEach(x => { c[x.by] = 1; }); return Object.keys(c).slice(0, 3).join(', '); };
    const card = async (l, title, note, body) => { await aiPicSign(l); return { kind: 'stat', body, data: data({ title, pics: l.slice(0, 24), picn: Math.max(l.length, 0), note }) }; };
    if (n && (r.pics || []).length) return card(r.pics, `📷 ${w.label === '최근' ? '최근에' : w.label} ${who ? whoG + ' 올린' : verb} ${cnt(r)}`, `올린 사람: ${by(r.pics)}`, `${w.label} ${verb} ${cnt(r)}`);
    let z = null; try { const x = await DB.rpc.aiFind({ p_what: pw, p_from: new Date(past ? w.from - 45 * 864e5 : now - 365 * 864e5).toISOString(), p_to: new Date(past ? Math.min(w.to + 45 * 864e5, now + 6e4) : now + 6e4).toISOString(), p_baby: b.id }); z = x.error ? null : x.data; if (past && !((z && z.pics) || []).length) { const y = await DB.rpc.aiFind({ p_what: 'taken' + (who ? ':' + who : ''), p_from: new Date(now - 365 * 864e5).toISOString(), p_to: new Date(now + 6e4).toISOString(), p_baby: b.id }); z = y.error ? z : y.data; } } catch (_) {}   // 없으면 그 무렵, 그것도 없으면 가장 최근 것이라도
    const l = ((z && z.pics) || []).slice(0, 4), no = who ? `${w.label === '최근' ? '' : topic + ' '}${whoG} 올린 사진이 없어요.` : `${topic} ${past ? '' : '아직 '}${verb} 사진이 없어요.`, dt = l[0] && fmtDate(taken && l[0].t ? dkey(new Date(l[0].t)) : l[0].d || dkey(new Date(l[0].at)));
    return l.length ? card(l, `📷 ${no}`, past ? `대신 가장 가까운 사진을 가져왔어요. ${dt} 사진이에요.` : `대신 가장 최근 사진을 가져왔어요. ${ago(taken && l[0].t ? l[0].t : l[0].at)} 사진이에요.`, no) : { body: `${no} 앨범에 올려 주시면 여기서도 보여드릴게요.`, data: data() };
  }
  if (what === 'comment') return r.n ? { kind: 'stat', body: `${w.label} 댓글 ${r.n}개`, data: data({ title: `💬 ${w.label} 댓글이 ${r.n}개 달렸어요`, rows: r.items.map(x => ({ h: '', t: x.body, s: `${x.by} · ${ago(x.at)}`, u: '' })), go: 'album', goText: '앨범 보기' }) }
    : { body: `${topic} 새 댓글이 없어요.${r.last ? ` 마지막 댓글은 ${ago(r.last)}에 달렸어요.` : ''}`, data: data() };
  if (what === 'like') return { body: r.n ? `${w.label} 좋아요를 ${r.n}개 받았어요.\n${r.by.map(x => `${x.name} ${x.n}개`).join(', ')}` : `${topic} 새 좋아요가 없어요.`, data: data() };
  if (ev) { const it = r.items || [];
    if (!it.length) return { kind: 'stat', body: `${w.label} 일정이 없어요`, data: data({ title: `📅 ${topic} 적어 둔 일정이 없어요`, go: 'cal', goText: '캘린더 보기' }) };
    return { kind: 'stat', body: `${w.label} 일정 ${r.n}개`, data: data({ title: `📅 ${w.label} 일정 ${r.n}개`, rows: it.map(x => ({ h: '', t: x.t, s: dayT(x.at) + (x.all ? '' : ' ' + hm2(x.at)) + (x.done ? ' · 완료' : ''), u: '' })), go: 'cal', goText: '캘린더 보기' }) }; }
  if (what === 'growth') {
    const one = (l, ic, a, u, dg) => { if (!a || !a.length) return null; const p = a[1], df = p ? Math.round((a[0].v - p.v) * 100) / 100 : 0; return aiKpi(`${ic} ${l}`, `${a[0].v}${u}`, `${fmtDate(String(a[0].on))}${df ? ` · ${fmtDate(String(p.on))}보다 ${dg(Math.abs(df))} ${df > 0 ? '늘었어요' : '줄었어요'}` : ''}`, null); };
    const k = [one('몸무게', '⚖️', r.w, 'kg', x => x < 1 ? Math.round(x * 1000) + 'g' : x + 'kg'), one('키', '📏', r.h, 'cm', x => x + 'cm')].filter(Boolean);
    return k.length ? { kind: 'stat', body: `${b.name} 성장: ${k.map(x => x.v).join(', ')}`, data: data({ title: `🌱 ${b.name}의 가장 최근 성장 기록`, kpis: k, go: 'today', goText: '성장 기록 보기' }) } : { body: '아직 적어 둔 몸무게와 키가 없어요. 오늘 화면의 성장 기록에서 남길 수 있어요.', data: data() }; }
  if (what === 'visit') { const all = r.items || [], nm = all.filter(x => String(text).replace(/\s+/g, '').includes(String(x.name).replace(/\s+/g, '')) || (/할머니|할아버지|이모|고모|삼촌|엄마|아빠/.exec(text) || []).some(z => String(x.name).includes(z))), one = nm.length > 0 && nm.length < all.length;
    const l = one ? nm : all.filter(x => +new Date(x.at) >= w.from && +new Date(x.at) < w.to);
    if (one) return { body: l.slice(0, 4).map(x => `${x.name}님은 ${ago(x.at)}에 마지막으로 다녀갔어요.`).join('\n'), data: data() };
    return { kind: 'stat', body: l.length ? `${w.label} ${l.length}명이 다녀갔어요` : `${topic} 아직 다녀간 가족이 없어요`, data: data({ title: l.length ? `👀 ${w.label} ${l.length}명이 다녀갔어요` : `👀 ${topic} 아직 다녀간 가족이 없어요`, rows: (l.length ? l : all.slice(0, 1)).slice(0, 8).map(x => ({ h: '', t: x.name, s: `마지막 ${ago(x.at)}`, u: '' })) }) }; }
  if (what === 'health') { const it = r.items || []; return it.length ? { kind: 'stat', body: `건강 기록 ${it.length}개`, data: data({ title: '🏥 최근 건강 기록', rows: it.map(x => ({ h: '', t: x.t, s: x.on ? fmtDate(String(x.on)) : '', u: '' })), go: 'cal', goText: '캘린더 보기' }) } : { body: '아직 남겨 둔 건강 기록이 없어요.', data: data() }; }
  return { body: '아직 그 자료는 찾아볼 수 없어요.' };
}
// ----- 이어지는 대화: 바로 앞에서 무슨 얘기를 했는지 (30분 안, 마지막 답) -----
function aiCtx() { for (let i = AI.msgs.length - 1, n = 0; i >= 0 && n < 3; i--) { const m = AI.msgs[i]; if (m.role !== 'ai') continue; n++; if (Date.now() - m.at > 30 * 6e4) return null; if (m.data && m.data.ctx) return m.data.ctx; if (m.data && m.data.ev && m.data.evAsk) return null; } return null; }
const aiPend = () => { const l = AI.msgs.filter(m => m.role === 'ai').slice(-1)[0]; return l && l.data && l.data.ev && l.data.evAsk && Date.now() - l.at < 30 * 6e4 ? l : null; };
async function aiFollow(text) {
  const p = aiPend(), c0 = aiCtx(); if (p || (c0 && c0.k === 'ev')) await TAB.load('cal');
  if (p) { const c = GiaReact.patchEvent(p.data.ev, text);   // 일정을 넣을지 묻는 중에 한 말
    if (c) { aiEvClose(p, c.yes || c.no ? null : 'moved'); if (c.no) { aiEvClose(p, 'no'); return { body: '알겠어요. 넣지 않았어요.' }; }
      if (c.yes) { if (!p.data.ev.need) return aiEvSave(p); p.data = { ...p.data, evAsk: true }; return aiEvCard(p.data.ev); } return aiEvCard({ ...p.data.ev, ...c }); } }
  const ctx = aiCtx(); if (!ctx) return null;
  if (ctx.k === 'ev' && ctx.id && /바꿔|바꾸|변경|옮겨|미뤄|당겨|수정|말고|아니/.test(text)) { const e = await aiEvGet(ctx.id), c = e && GiaReact.patchEvent(aiEvOf(e), text); if (c && !c.yes && !c.no) return aiEvCard({ ...aiEvOf(e), op: 'move', ...c }); }
  if (ctx.k === 'ev' && ctx.id && /^(?:그거|그\s*일정|방금\s*(?:거|일정)|아까\s*(?:거|일정))?\s*(?:지워|삭제|취소)/.test(text)) { const e = await aiEvGet(ctx.id); if (e) return aiEvCard({ ...aiEvOf(e), op: 'del' }); }
  const hosp = ctx.k === 'hosp', rg = hosp ? await aiRegions() : null, f = GiaReact.followUp(text, ctx, { regions: rg, mine: AI.prefs && AI.prefs.sido }); if (!f) return null;
  if (hosp) { if (f.region && f.region.many) return { body: `${f.region.many.slice(0, 5).join(', ')} 중에 어디예요?`, data: { ctx } };
    AI.doing = AI_DOING.hosp; aiDraw(); if (f.more) return { body: '찾은 곳은 위 카드의 "더 보기"에 모두 있어요. 다른 동네를 말해 주시면 거기도 찾아볼게요.', data: { ctx } };
    return aiAsk('hosp', { region: f.region || ctx.region, day: f.region ? ctx.day : f.day || (f.when ? dkey(new Date(f.when.from)) : ctx.day) }); }
  if (f.more) return null;
  if (ctx.k === 'find') return aiFind(ctx.what, text, { when: f.when, day: f.day });
  if (ctx.k === 'stat' && f.when && ['feed', 'sleep', 'diaper'].includes(ctx.what)) return aiAsk(ctx.what, { when: f.when });
  return null;
}
// ----- 말로 캘린더에 넣기: 알아들은 것을 카드로 보여주고, 한 번 확인받고 저장 -----
const aiEvOf = e => ({ id: e.id, title: e.title, day: evDay(e), time: e.all_day ? null : toLocalInput(e.starts_at).slice(11, 16), allDay: !!e.all_day, kind: e.kind, old: `${fmtDate(evDay(e))}${e.all_day ? '' : ' ' + fmtTime(e.starts_at)}` });
async function aiEvGet(id) { if (!evById(id)) await loadEvents(); return evById(id) || null; }
const aiEvWhen = e => { const d = Math.round((parseKey(e.day) - parseKey(dkey(new Date()))) / 864e5), near = d === 0 ? '오늘, ' : d === 1 ? '내일, ' : d === 2 ? '모레, ' : ''; return `${near}${fmtDate(e.day)} ${e.allDay || !e.time ? '종일' : fmtTime(fromLocalInput(`${e.day}T${e.time}`).toISOString())}`; };
// 알림을 언제 보낼지: 보통 1시간 전(종일은 전날 오전 9시). 그때가 이미 지났으면 그 시각(종일은 당일 오전 9시)에
const aiEvRemind = e => { if (e.me) return 0; const m = e.allDay || !e.time ? 1440 : 60, at = fromLocalInput(`${e.day}T${e.time || '09:00'}`).getTime(); return at - m * 6e4 < Date.now() ? 0 : m; };
function aiEvCard(e) {
  const x = { op: e.op || 'add', id: e.id || null, title: e.title || '', day: e.day || null, time: e.time || null, allDay: !e.time, kind: e.kind || 'etc', old: e.old || null, ...(e.me ? { me: true } : {}) }, D = (b, more) => ({ kind: 'stat', body: b, data: { intro: true, ev: { ...x, ...(more || {}) }, evAsk: true } });
  if (x.op === 'add' && !x.title) return { ...D('무슨 일정이에요? "소아과"처럼 말해 주세요.', { need: 'title' }), kind: 'text' };
  if (!x.day) return { ...D(`${x.title ? `"${x.title}" ` : ''}언제로 넣을까요? "금요일 3시"처럼 말해 주세요.`, { need: 'day' }), kind: 'text' };
  if (x.op === 'add' && x.day < dkey(new Date())) return { ...D('지난 날짜예요. 날짜를 다시 말해 주세요.', { need: 'day', day: null }), kind: 'text' };
  const r = D(x.op === 'del' ? `${x.title} 일정을 지울까요?` : x.op === 'move' ? `${x.title} 일정을 바꿀까요?` : x.me ? `${x.title}, 알려드릴까요?` : `${x.title} 일정을 넣을까요?`);
  r.data.title = `📅 ${r.body}`; r.data.kpis = [aiKpi(`${aiEvIcon(x.kind)} ${x.title}`, aiEvWhen(x), x.op === 'move' && x.old ? `원래 ${x.old}` : '', null)];
  r.data.note = x.me ? '그 시각쯤(5분 안팎) 나에게만 알려드려요. 엄마·아빠 캘린더에 보여요.' : x.op === 'add' ? `가족 모두에게 보이고, ${remindLabel(aiEvRemind(x), x.allDay)}에 알려드려요.` : ''; return r;
}
function aiEvClose(m, how) { m.data = { ...m.data, evAsk: false, ...(how ? { evDone: how } : {}) }; if (typeof m.id === 'number') DB.rpc.aiMark({ p_id: m.id, p_patch: { evAsk: false, ...(how ? { evDone: how } : {}) } }).then(() => {}, () => {}); }
async function aiEvSave(m) {
  const e = m.data.ev, at = e.day ? fromLocalInput(`${e.day}T${e.time || '09:00'}`) : null, fail = { body: '캘린더에 저장하지 못했어요. 잠시 뒤에 다시 말해 주세요.' }; AI.doing = '캘린더에 적는 중'; aiDraw();
  if (e.op !== 'add') { const old = await aiEvGet(e.id); if (!old) return { body: '그 일정을 찾지 못했어요. 이미 지워졌을 수 있어요.' }; if (!canEditEv(old)) return { body: '이 일정은 만든 사람만 바꿀 수 있어요.' };
    if (e.op === 'del') { const { error } = await DB.babyEvents.deleteById(e.id); if (error) return fail; aiEvClose(m, 'yes'); loadEvents(); return { body: `${e.title} 일정을 지웠어요.`, data: { intro: true } }; }
    const { error } = await DB.babyEvents.updateById({ title: e.title, starts_at: at.toISOString(), all_day: !!e.allDay }, e.id); if (error) return fail; aiEvClose(m, 'yes'); loadEvents();
    const back = { title: old.title, starts_at: old.starts_at, all_day: old.all_day };
    return { kind: 'rec', body: `${e.title} 일정을 바꿨어요`, data: { intro: true, icon: '📅', sub: aiEvWhen(e), ctx: { k: 'ev', id: e.id } }, undo: async () => { const r = await DB.babyEvents.updateById(back, e.id); if (r.error) throw r.error; loadEvents(); } }; }
  const id = uuid4(), row = { id, title: e.title, kind: e.kind || 'etc', starts_at: at.toISOString(), all_day: !!e.allDay, remind_min: aiEvRemind(e), notify_scope: e.me ? 'me' : 'all', notify_chon: null, notify_phones: [], vis_chon: e.me ? 0 : 99, vis_side: null, memo: '' };
  const { error } = await DB.babyEvents.insert(row); if (error) return fail; aiEvClose(m, 'yes'); loadEvents();
  return { kind: 'rec', body: e.me ? `${e.title}, 때맞춰 알려드릴게요` : `${e.title} 일정을 넣었어요`, data: { intro: true, icon: '📅', sub: aiEvWhen(e), ctx: { k: 'ev', id } }, undo: async () => { const r = await DB.babyEvents.deleteById(id); if (r.error) throw r.error; loadEvents(); } };
}
async function aiEvPick(id, how) {   // 카드의 단추: 넣기 · 고치기 · 취소
  const m = AI.msgs.find(x => x.id === id); if (!m || !m.data || !m.data.evAsk || AI.busy) return; const e = m.data.ev; await TAB.load('cal');
  if (how === 'no') { aiEvClose(m, 'no'); return aiDraw(); }
  if (how === 'edit') { aiEvClose(m, 'form'); aiDraw(); if (e.op === 'add') return openEventFormR({ e: { title: e.title }, editing: false, day: e.day, time: e.time || '10:00', allDay: !e.time, kind: e.kind, rmin: e.time ? 60 : 1440 }); const old = await aiEvGet(e.id); return old && openEventForm({ ev: old }); }
  AI.busy = true; aiDraw(true); let r; try { r = await aiEvSave(m); } catch (_) { r = { body: '캘린더에 저장하지 못했어요. 잠시 뒤에 다시 말해 주세요.' }; }
  AI.busy = false; AI.doing = ''; const out = aiAdd({ role: 'ai', ...r }); aiDraw(true); aiStore([out]);
}
async function aiEvent(text, given) {
  const p = given || GiaReact.parseEvent(text); if (!p) return null; await TAB.load('cal');
  if (p.op === 'add') return aiEvCard(p);
  await loadEvents(); const t0 = dkey(new Date()), nz = x => String(x || '').replace(/\s+/g, ''), all = (S.events || []).filter(e => e.kind !== 'todo' && evDay(e) >= t0 && !e.done).sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));   // 바꾸거나 지울 일정 찾기
  const ctx = aiCtx(); let hit = p.title ? all.filter(e => nz(e.title).includes(nz(p.title)) || nz(p.title).includes(nz(e.title))) : []; if (!p.title && ctx && ctx.k === 'ev') hit = all.filter(e => e.id === ctx.id);
  const same = p.day ? (hit.length ? hit : p.title ? [] : all).filter(e => evDay(e) === p.day) : []; if (same.length) hit = same;
  if (!hit.length) return { body: `${p.title ? `"${p.title}" ` : ''}일정을 캘린더에서 찾지 못했어요. 일정 이름을 다시 말해 주세요.` };
  const exact = hit.filter(e => nz(e.title) === nz(p.title)); if (exact.length) hit = exact;
  if (hit.length > 1 && p.op === 'del') return { kind: 'stat', body: '어느 일정을 지울까요?', data: { intro: true, title: '📅 어느 일정을 지울까요?', asks: hit.slice(0, 4).map(e => ({ k: 'e:del:' + e.id, t: `${e.title} · ${aiEvOf(e).old}` })) } };
  const e = aiEvOf(hit[0]); if (p.op === 'del') return aiEvCard({ ...e, op: 'del' });
  const day = p.day && !same.length ? p.day : e.day; if (!p.time && day === e.day) return { kind: 'text', body: `${e.title} 일정(${e.old})을 언제로 바꿀까요?`, data: { intro: true, ev: { ...e, op: 'move', need: 'day' }, evAsk: true } };
  return aiEvCard({ ...e, op: 'move', day, ...(p.time ? { time: p.time } : {}) });
}
// 말을 이해하는 차례: ① 급한 말 ② 앞말에 이어진 짧은 말 ③ 문장 전체가 뻔한 물음·기록·일정이면 앱이 바로 ④ 그 밖에는 모두 AI가 문장 전체를 읽고 할 일을 정함(aiBrain)
// AI를 쓸 수 없을 때(동의 안 함·횟수를 다 씀·인터넷 끊김)만 예전처럼 낱말로 짐작함(aiGuess)
async function aiAnswer(raw) {
  const text = GiaReact.fixTypo(raw), Bn = GiaReact.brain;   // "일정잇니"도 "일정 있니"로 읽음
  if (AI_CRISIS.test(text)) return { body: AI_CRISIS_TEXT };
  if (AI_URGENT.test(text)) return { body: AI_URGENT_TEXT };
  const fu = await aiFollow(text); if (fu) return fu;
  const names = [aiBaby().name, S.fam.baby_name, S.fam.baby_first, ...Object.values(S.members || {}).map(m => m && m.nickname)].filter(Boolean), f = GiaReact.findIntent(text);
  if (f && Bn.covered(f, text, names)) return aiTag(await aiFind(f, text), f);
  const q = f ? null : aiIntent(text); if (q && Bn.covered(q, text, names)) return aiTag(await aiAsk(q, q === 'hosp' ? { day: (GiaReact.dayOf(text) || {}).day } : { when: GiaReact.whenOf(text) }), q);
  if (aiBaby().born && GiaReact.isRec(text) && Bn.oneRecord(text) && Bn.plainRecord(text, names)) { const r = voiceParse(text); if (r.items.length && !r.fails.length && r.src === 'rule') return aiRecAsk(r, text) || aiRecord(text); }
  { const y = Bn.calAsk(text); if (y) return aiAsk('cal', { year: y }); }
  if (Bn.bookAsk(text)) return aiAsk('book', { text });
  const p = GiaReact.parseEvent(text); if (Bn.oneEvent(p, text)) { const ev = await aiEvent(text, p); if (ev) return ev; }
  return (await aiBrain(text)) || aiGuess(text);
}
const aiTag = (r, k) => (r && r.data && !r.data.ctx && !r.data.card && r.kind !== 'text' ? { ...r, data: { ...r.data, card: k } } : r);   // 다음 대화에서 '무엇을 보여 줬는지' 알 수 있게
function aiRecAsk(r, text) {
  if (!r.confirm) return null; const whens = [...new Set(r.items.map(it => it.when))];
  return { kind: 'rec', body: `${r.items.map(it => `${it.icon} ${it.label}`).join(', ')}${whens.length === 1 ? ' · ' + whens[0] : ''} — 기록할까요?`, data: { ask: true, why: r.why || '', text } };
}
// ----- 두뇌: AI가 문장 전체를 읽고 '할 말'과 '할 일'을 정하면, 할 일은 앱이 함. 가족 자료의 내용은 AI에게 보내지 않음 -----
async function aiBrain(text) {
  AI.why = null; if (!AI.consent) { try { const r = await DB.rpc.aiConsent(); if (r.data) AI.consent = r.data; } catch (_) {} }
  if (!AI.consent || !AI.consent.chat) return null;
  AI.doing = '곰곰이 생각하는 중'; aiDraw();
  // 접종·검진 얘기를 하던 중이면, 캘린더에 보이는 예정일과 완료 표시를 함께 알려 줌(자료 읽기에 동의한 사람만. 서버가 한 번 더 확인)
  let vx = ''; const near = [text, ...AI.msgs.slice(-7).map(m => `${m.body || ''} ${(m.data && m.data.title) || ''}`)].join(' '); if (AI.consent.data && aiBaby().born && /접종|검진|주사|백신|예방|BCG|RSV|간염|캘린더/i.test(near)) try { await TAB.load('cal'); vx = await aiVaxPlan(); } catch (_) {}
  let d = null; try { const r = await DB.rpc.giaAi({ text, baby: aiBaby().id, v: 2, src: 1, ...(vx ? { vx } : {}) }); d = r.error ? null : r.data; } catch (_) {}
  if (!d || d.off) { AI.why = d || { off: 'error' }; if (d && d.off === 'consent') AI.consent = { ...AI.consent, chat: false }; return null; }
  const out = [], say = String(d.text || '').trim().slice(0, 1000), acts = Array.isArray(d.acts) ? d.acts : [];
  const from = (Array.isArray(d.src) ? d.src : []).filter(x => x && /^https?:\/\//.test(x.u || '')).slice(0, 3).map(x => ({ t: String(x.t || '').slice(0, 30), u: String(x.u).slice(0, 600) }));
  if (say) out.push({ body: say, ...(d.fixed ? {} : { data: { ai: true, ...(from.length ? { from } : {}), ...(AI_HEALTH.test(text + say) || /접종|백신|검진|소아과/.test(text + say) || /아기|애기|신생아|수유|분유|모유|젖|먹여|먹이|재우|재워|이유식|트림|딸꾹|목욕|개월|기저귀|울어/.test(text) ? {} : { chat: true }) } }) });
  for (const a of acts) { let r = null; try { r = await aiDo(a, acts.length === 1 ? text : '', text); } catch (e) { console.warn('ai act', e); r = { body: '잠깐 문제가 생겨서 하지 못한 것이 있어요. 다시 말해 주세요.' }; } if (r) out.push(...[].concat(r)); }
  return out.length ? out : null;
}
async function aiDo(a, solo, all) {
  const s = k => String(a[k] || '').trim(), when = s('when'), Bn = GiaReact.brain, iso = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null), hm = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
  const rg0 = iso(s('from')) && iso(s('to')) && s('from') <= s('to') ? { from: parseKey(s('from')).getTime(), to: parseKey(s('to')).getTime() + 864e5, label: when || '그때', past: true } : null;
  if (a.do === 'ask_data') {   // 내용을 읽고 생각해야 하는 물음인데, 아직 내용 읽기에 동의하지 않음
    const k = { 일정: 'f:event', 키몸무게: 'f:growth', 사진수: 'f:photo' }[a.what] || 'week', r = k === 'week' ? await aiAsk('week') : await aiFind(k.slice(2), solo || '');
    return [{ body: '일정과 기록 내용은 제가 읽지 않도록 되어 있어서, 견줘 보는 대신 자료를 가져왔어요. 나모 설정(ⓘ)에서 "일정·기록 읽고 답하기"를 켜면 읽고 답해 드려요.', data: { intro: true } }, r];
  }
  if (a.do === 'make_album' && a.kind === '달력') return aiAsk('cal', { year: +a.year || Bn.calAsk(all + ' 달력 만들어') });
  if (a.do === 'make_album') return aiAsk('book', { text: when || solo, range: rg0 });
  if (a.do === 'show') {
    const k = Bn.SHOWS[a.what]; if (!k) return null; if (k === 'digest') return { digest: true };
    if (k === 'hosp') { const rg = s('region') ? GiaReact.regionOf(s('region'), await aiRegions(), AI.prefs && AI.prefs.sido, true) : null, day = when && !/지금|오늘|현재/.test(when) ? (GiaReact.dayOf(when) || {}).day : null;
      AI.doing = AI_DOING.hosp; aiDraw(); if (s('region') && !rg) return { body: '어느 구(시·군)인지 알려주시면 찾아볼게요. 예: "송파구"', data: { ctx: { k: 'hosp' } } }; if (rg && rg.many) return { body: `${rg.many.slice(0, 5).join(', ')} 중에 어디예요?`, data: { ctx: { k: 'hosp' } } }; return aiAsk('hosp', { region: rg, day }); }
    if (k.startsWith('f:')) return aiTag(await aiFind(k.slice(2), `${when || solo} ${s('who')}`, /photo|taken/.test(k) ? { who: s('who').replace(/\s+/g, ''), range: GiaReact.whenOf(when || solo) ? null : rg0 } : {}), k.slice(2));
    AI.doing = AI_DOING[k] || ''; aiDraw(); return aiTag(await aiAsk(k, { when: GiaReact.whenOf(when || solo) }), k);
  }
  if (a.do === 'record') { if (GiaReact.voice.isFeel(all)) return null;   // 마음을 말한 것은 AI가 기록하자고 해도 기록하지 않음
    if (!aiBaby().born) return { body: '아기가 태어나면 기록을 남길 수 있어요.' };
    { const p = [...AI.msgs].reverse().find(x => x.role === 'ai'), l = (Array.isArray(a.sentences) ? a.sentences : []), r1 = l.length === 1 && voiceParse(String(l[0])), it = r1 && r1.items[0];   // "아니 90이야": 방금 남긴 기록을 되돌리고 고친 값으로 다시 남김
      if (it && !r1.fails.length && p && p.kind === 'rec' && p.data && !p.data.ask && !p.data.undone && p.data.icon === it.icon && AI.undo[p.id] && /^\s*(?:아니|아냐|아 참|잘못|정정|틀렸)|말고|(?:으로|로)\s*(?:고쳐|바꿔|수정)/.test(all)) await aiUndo(p.id); }
    const out = []; for (const x of (Array.isArray(a.sentences) ? a.sentences : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, 5)) {
      const r = voiceParse(x), kept = GiaReact.voice.numbersKept(all, [x]); if (r.items.length && !r.fails.length && !kept) { r.confirm = true; r.why = r.why || '제가 알아들은 것이 맞는지 봐 주세요.'; }
      out.push(r.fails.length || !r.items.length ? { body: r.fails[0] || '무엇을 기록할지 조금만 더 자세히 말해 주세요.' } : aiRecAsk(r, x) || await aiRecord(x)); }
    return out; }
  if (a.do === 'calendar_add') { await TAB.load('cal'); const af = Bn.afterOf(when), m = af || GiaReact.momentOf(when), e = { op: 'add', title: s('title').slice(0, 60), day: m.day || (when ? iso(s('date')) : null), time: m.time || (/\d|시|정오|자정/.test(when) || GiaReact.momentOf(all).time ? hm(s('time')) : null), kind: GiaReact.evKind(s('title')) };
    if (e.time && !e.day) e.day = dkey(new Date(Date.now() + (fromLocalInput(`${dkey(new Date())}T${e.time}`) <= new Date() ? 864e5 : 0))); if (a.reminder === true) { e.me = true; if (!e.time && e.day) { if (e.day > dkey(new Date())) e.time = '09:00'; else return { body: '몇 시에 알려드릴까요?', data: { intro: true, ev: { ...e, need: 'time' }, evAsk: true } }; } } return aiEvCard(e); }
  if (a.do === 'calendar_change') { await TAB.load('cal'); const p = aiPend(), m = GiaReact.momentOf(when), del = a.op === '지우기', at = { ...(m.day || iso(s('date')) ? { day: m.day || iso(s('date')) } : {}), ...(m.time || hm(s('time')) ? { time: m.time || hm(s('time')) } : {}) };
    const nz = x => String(x || '').replace(/\s+/g, ''), pt = p && nz(p.data.ev.title), tt = nz(s('title')); if (p && p.data.ev.op === 'add' && (!tt || pt.includes(tt) || tt.includes(pt))) { aiEvClose(p, del ? 'no' : 'moved'); return del ? { body: '알겠어요. 넣지 않았어요.' } : aiEvCard({ ...p.data.ev, ...at }); }
    return aiEvent(all, { op: del ? 'del' : 'move', title: s('title'), day: at.day || null, time: at.time || null }); }
  if (a.do === 'open') { const t = { 앨범: 'album', 캘린더: 'cal', 기록: 'today', 수유: 'feed' }[a.screen]; setTimeout(() => (t ? setTab(t) : aiSettings()), 900); return { body: `${a.screen === '나모설정' ? '설정을' : a.screen === '앨범' ? '앨범을' : a.screen === '캘린더' ? '캘린더를' : a.screen + ' 화면을'} 열게요.`, data: { intro: true, card: 'open' } }; }
  return null;
}
// AI가 답하지 못할 때(횟수를 다 씀·꺼 둠·인터넷 끊김) 마음을 말한 것에는 이렇게라도 답함
const AI_GLAD = /좋[아다네았]|행복|뿌듯|재[밌미]|신기|귀[여엽]|예[쁘뻐]|사랑|고[마맙]|다행/, AI_BODY = /(?:젖|가슴|유두|허리|손목|어깨|무릎|엉덩이|회음|수술\s*자리|몸).{0,12}(?:아[프파픈팠]|쓰[라려]|찢어|부었|붓|뭉)|젖몸살|유선염/;
function aiHeart(text) {
  if (!GiaReact.voice.isFeel(text)) return null;
  if (AI_BODY.test(text)) return { body: '에고, 많이 아프시겠어요. 참고 버티는 게 당연한 건 아니에요.\n가슴이 빨갛게 붓거나 열이 나면, 또는 며칠째 아프면 산부인과에 꼭 가 보세요.' };
  if (AI_HEALTH.test(text)) return null;
  const l = AI_GLAD.test(text) ? ['그 마음이 저한테까지 전해져요. 오늘 하루에 이런 순간이 있어서 참 좋네요.', '듣기만 해도 웃음이 나요. 이런 순간은 사진으로 한 장 남겨 두셔도 좋겠어요.']
    : ['정말 힘드셨겠어요. 밤낮없이 하고 계시니 지치는 게 당연해요.\n지금 아기가 괜찮으면 5분이라도 누워 계세요. 다른 건 조금 미뤄도 돼요.', '에고, 고생 많으셨어요. 힘들다고 느끼는 건 못해서가 아니라 그만큼 애쓰고 있어서예요.\n오늘은 가족에게 한 번만 맡기고 쉬어 보세요.'];
  return { body: l[text.length % l.length] };
}
async function aiGuess(text) {
  const heart = aiHeart(text); if (heart) return heart;
  const ev = await aiEvent(text); if (ev) return ev;   // 일정 넣기·바꾸기·지우기
  const f = GiaReact.findIntent(text); if (f) return aiFind(f, text);   // 우리 앱 자료를 묻는 말
  const q = aiIntent(text);
  if (q === 'hosp') { const rg = GiaReact.regionOf(text, await aiRegions(), AI.prefs && AI.prefs.sido, true), d = GiaReact.dayOf(text); if (rg && rg.many) return { body: `${rg.many.slice(0, 5).join(', ')} 중에 어디예요?`, data: { ctx: { k: 'hosp' } } }; return aiAsk('hosp', { region: rg, day: d && d.day }); }
  if (q) return aiAsk(q, { when: GiaReact.whenOf(text) });
  if (aiQuestion(text) || !aiBaby().born || !GiaReact.isRec(text) || !GiaReact.brain.oneRecord(text)) return aiFree(text);   // 질문과 그냥 하는 말은 기록으로 읽지 않고 바로 대화로
  let r = await voiceParse(text);
  const ok = x => x && x.items && x.items.length && !(x.fails && x.fails.length);
  if (!ok(r) && r && r.aiOk) { try { if (await voiceFinal(text)) r = await voiceParse(text); } catch (_) {} }   // 규칙이 못 읽은 말: '말로 기록'과 같은 2단계
  if (ok(r)) {
    const label = r.items.map(it => `${it.icon} ${it.label}`).join(', '), whens = [...new Set(r.items.map(it => it.when))];
    if (r.confirm) return { kind: 'rec', body: `${label}${whens.length === 1 ? ' · ' + whens[0] : ''} — 기록할까요?`, data: { ask: true, why: r.why || '', text } };
    return aiRecord(text);
  }
  const fail = r && r.fails && r.fails[0], code = fail ? GiaReact.voice.failCode(fail) : 'what';
  if (fail && code !== 'what' && !AI_HEALTH.test(text)) return { body: fail };   // 기록하려던 말인데 빠진 것이 있음 → 되물음
  return aiFree(text);
}
// AI에게 물어보지 못했을 때의 안내. 동의하지 않았으면 먼저 물어봄
const AI_HEALTH_TEXT = '아기 건강에 대한 진단이나 약 용량은 제가 알려드릴 수 없어요. 걱정되면 소아과에 문의하시고, 숨쉬기 힘들어하거나 축 처지는 등 급한 상황이면 바로 119에 전화하세요. 생후 3개월이 안 된 아기가 38도 이상이면 바로 진료를 받아야 해요.';
const aiOffNote = text => ({ kind: 'stat', body: '나모 이용 동의가 꺼져 있어요', data: { title: '💬 자유로운 대화는 꺼져 있어요', note: (AI_HEALTH.test(text) ? AI_HEALTH_TEXT + '\n\n' : '') + '기록하기와 사진·일정 찾기는 그대로 할 수 있어요. 무엇이든 물어보고 싶으시면 나모 설정에서 켜 주세요.', go: 'aiset', goText: '설정에서 켜기' } });
async function aiFree(text) {
  if (!AI.consent) { try { const r = await DB.rpc.aiConsent(); if (r.data) AI.consent = r.data; } catch (_) {} }
  if (!AI.consent) return { body: AI_HEALTH.test(text) ? AI_HEALTH_TEXT : '인터넷 연결을 확인하고 다시 물어봐 주세요.' };
  if (!AI.consent.chat) return aiOffNote(text);
  const d = AI.why;   // aiBrain 이 답하지 못한 까닭
  if (AI_HEALTH.test(text)) return { body: AI_HEALTH_TEXT };
  const why = d && d.off;
  return { body: why === 'daily' ? `오늘은 자유 질문을 ${d.max || 30}번 모두 썼어요. 내일 다시 물어봐 주세요. 기록과 아래 버튼은 계속 쓸 수 있어요.` : why === 'busy' || why === 'off' || why === 'nokey' ? '지금은 자유 질문을 잠시 쉬고 있어요. 기록과 아래 버튼은 계속 쓸 수 있어요.'
    : why === 'refusal' ? '이 질문에는 답하기 어려워요. 다른 말로 물어봐 주세요.' : why === 'short' ? '조금만 더 자세히 말해 주세요.' : '답을 받아오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
}
async function aiDataSet(on) {   // [선택] 일정·기록 내용을 읽고 답하기
  try { const { data, error } = await DB.rpc.aiConsentData({ p_on: !!on }); if (error || !data) { toast('저장하지 못했어요'); return null; } AI.consent = data; return data; }
  catch (_) { toast('저장하지 못했어요'); return null; }
}
async function aiPhotosSet(on) {   // [선택] 앨범에 넣을 예쁜 사진을 AI가 고르기
  try { const { data, error } = await DB.rpc.aiConsentPhotos({ p_on: !!on }); if (error || !data) { toast('저장하지 못했어요'); return null; } AI.consent = data; return data; }
  catch (_) { toast('저장하지 못했어요'); return null; }
}
async function aiConsentSet(on) {   // 켜기/끄기 (설정과 방에서 같이 씀)
  try { const { data, error } = await DB.rpc.aiConsent({ p_on: !!on }); if (error || !data) { toast('저장하지 못했어요'); return null; } AI.consent = data; return data; }
  catch (_) { toast('저장하지 못했어요'); return null; }
}
async function aiConsentPick(id, yes) {
  const m = AI.msgs.find(x => x.id === id); if (!m || !m.data || !m.data.consent || AI.busy || aiConsentPick.busy) return;
  aiConsentPick.busy = true; const r = m.data.cpic ? await aiPhotosSet(yes) : m.data.cdata ? await aiDataSet(yes) : await aiConsentSet(yes); aiConsentPick.busy = false; if (!r) return;
  const text = m.data.text, patch = { consent: false, picked: yes ? 'y' : 'n' };
  m.data = { ...m.data, ...patch }; if (typeof id === 'number') DB.rpc.aiMark({ p_id: id, p_patch: patch }).then(() => {}, () => {});
  if (m.data.cpic) { AI.busy = true; aiDraw(true); let x; try { x = await aiMakeBook(m.data.span); } catch (e) { console.warn('book', e); x = { body: '앨범을 만들다가 멈췄어요. 다시 한 번 말해 주세요.' }; } return aiPut(x); }
  if (!yes) return aiDraw();
  AI.busy = true; aiDraw(true);
  let reply; try { reply = (m.data.cdata ? await aiBrain(GiaReact.fixTypo(text)) : null) || await aiAnswer(text); } catch (_) { reply = { body: '답을 받아오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' }; }
  await aiPut(reply);
}
async function aiRecord(text) {
  AI.doing = '기록하는 중'; aiDraw();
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
  if (!await ask('신청 기한 알림을 끌까요?\n나모 설정에서 다시 켤 수 있어요.', { ok: '알림 끄기', no: '그대로 두기' })) return;
  const p = await aiPrefsSave({ due: false }); if (p) toast('신청 기한 알림을 껐어요'); aiDraw();
}

// ----- 물음에 답하기: 숫자는 서버가 센 것 그대로 -----
async function aiStat(from, to) {
  const b = aiBaby(); if (!b.id) return null;
  const { data, error } = await DB.rpc.aiStats({ p_baby: b.id, p_from: new Date(from).toISOString(), p_to: new Date(to).toISOString() });
  return error ? null : data;
}
const aiFeedText = s => `${s.feeds}회` + (s.ml > 0 ? ` · ${s.ml}ml` : '');
async function aiAsk(kind, opt = {}) {
  if (kind.startsWith('e:del:')) { await TAB.load('cal'); const e = await aiEvGet(kind.slice(6)); return e ? aiEvCard({ ...aiEvOf(e), op: 'del' }) : { body: '그 일정을 찾지 못했어요. 이미 지워졌을 수 있어요.' }; }
  if (kind === 'insight') return aiInsight(); if (kind === 'cal') return aiMakeCal({ cal: opt.year || GiaReact.brain.calAsk('달력 만들어줘') }); if (kind === 'book') { const sp = aiSpan(opt.text || '', opt.range); return sp ? aiMakeBook(sp) : aiBookAsk(); }
  if (kind.startsWith('f:')) return aiFind(kind.slice(2), kind === 'f:event' ? '이번 주' : '오늘');
  const b = aiBaby(), now = Date.now(), day0 = parseKey(dkey(new Date())).getTime();
  if (kind === 'help') return { body: '이런 걸 할 수 있어요.\n· "분유 80 먹었어", "기저귀 갈았어", "방금 잠들었어"처럼 말하면 바로 기록해요. 잘못 남겼으면 카드의 되돌리기를 누르세요.\n· 오늘 수유량, 어젯밤 잠, 이번 주 리포트, 다음 예방접종을 알려드려요.\n· "작년 이맘때 사진 보여줘"처럼 말하면 그때 사진을 여기로 보내드려요.\n· 기록에서 재미있는 점을 찾아 그림으로 보여드리고, "이번 달 앨범 만들어줘"라고 하면 PDF 앨범을 만들어 드려요.\n· 육아하다 궁금한 것은 편하게 물어보세요(진단이나 약 용량은 알려드리지 않아요).\n· "오늘 사진 올라왔어?", "내일 일정 뭐야?", "몸무게 몇이야?"처럼 우리 앱에 있는 것도 물어보세요.\n· "내일 3시 소아과 넣어줘"처럼 말하면 캘린더에 넣어 드려요.\n· 지금 문 연 동네 소아과를 찾아드려요.\n· 정부 혜택, 청약 공고, 아이 적금과 대출 금리를 찾아드려요.\n· 아침마다 밤사이 기록을 정리해서 보내드려요. 오른쪽 위 ⓘ에서 시각을 바꾸거나 끌 수 있어요.' };
  if (kind === 'loan') {   // 신생아 특례대출: 숫자(금리·한도·소득 기준)는 자주 바뀌어서 말하지 않고, 정부 공식 안내로 연결만 함
    const d = aiDays(), in2y = d != null && d >= 0 && d < 730, M = 'https://www.myhome.go.kr/hws/portal/cont/';
    const when = in2y ? `${b.name} 기준으로는 태어난 지 2년이 안 돼서 시기 조건에 들어요(${fmtDate(addDays(String(S.fam.baby_birth).slice(0, 10), 729))}까지).` : d == null ? '아기가 태어난 뒤 2년 안에 신청하는 제도예요.' : `${b.name} 기준으로는 태어난 지 2년이 지나서 시기 조건에 들지 않아요. 일반 버팀목·디딤돌은 아래 주택금융 안내에서 볼 수 있어요.`;
    return { kind: 'stat', body: '신생아 특례대출 안내', data: { title: '🏠 신생아 특례대출 (주택도시기금)',
      rows: [{ t: '신생아 특례 버팀목대출', s: '전세 자금 · 국토교통부 마이홈 공식 안내', u: M + 'selectBabySpecialCaseCrutchLoneView.do', g: 3 },
        { t: '신생아 특례 디딤돌대출', s: '집 살 때 · 국토교통부 마이홈 공식 안내', u: M + 'selectBabySpecialCaseStepStoneLoneView.do', g: 3 },
        { t: '주택금융 전체 안내', s: '버팀목·디딤돌 등 · 국토교통부 마이홈', u: M + 'selectHousingFinanceView.do', g: 3 }],
      note: `대출을 신청하는 날 기준으로 2년 안에 아기를 낳은 집(2023년 1월 1일 이후 출생)이 대상인 제도예요. ${when} 소득·자산 기준도 있으니 되는지는 공식 안내와 은행에서 꼭 확인해 주세요. 저는 대출을 권하거나 가능 여부를 판단하지 않아요.` } };
  }
  if (kind === 'wed') {   // 신혼·부부 혜택 (혼인신고를 했다고 알려준 사람에게)
    let g = null; try { const r = await DB.rpc.govList(); g = r.error ? null : r.data; } catch (_) {}
    if (!g) return { body: '혜택 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.as_of) return { body: '혜택 정보를 아직 받아오지 못했어요. 준비되면 여기서 바로 보여드릴게요.' };
    const asks = [{ k: 'home', t: '🏢 청약 공고 보기' }];
    if (AI.prefs && AI.prefs.married === false) return { kind: 'stat', body: '혼인신고 전이라고 적어 두셨어요', data: { title: '💍 신혼·부부 혜택', note: '혼인신고는 아직 안 하셨다고 적어 두셨어요. 부부 혜택은 대부분 신고한 뒤에 받을 수 있어서, 지금은 아이 기준 혜택과 청약 공고를 보시는 게 좋아요. 신고하셨다면 바꿔 주세요.', go: 'region', goText: '혼인신고 했어요', asks: [{ k: 'gov', t: '🎁 아이 혜택 보기' }, ...asks] } };
    if (!(AI.prefs && AI.prefs.married === true)) return { kind: 'stat', body: '혼인신고 여부를 알려주세요', data: { title: '💍 신혼·부부 혜택', note: '혼인신고를 했는지, 언제 했는지 알려주시면 신혼·부부에게 해당할 수 있는 혜택을 골라 드려요.', go: 'region', goText: '우리 집 정보 알려주기', asks } };
    const rows = aiGovRows(g.wed), asOf = fmtDate(dkey(new Date(g.as_of))), src = `출처: 행정안전부 공공서비스(혜택) 정보 · ${asOf}에 받아옴`;
    const where = g.sgg || g.sido, ask = where ? '' : ' 사는 곳을 알려주시면 우리 동네 혜택도 찾아드려요.';
    if (!rows.length) return { kind: 'stat', body: '지금 보여드릴 신혼·부부 혜택이 없어요', data: { title: '💍 신혼·부부 혜택', note: `조건에 맞는 혜택을 찾지 못했어요.${ask} ${src}`, asks, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
    return { kind: 'stat', body: `신혼·부부 혜택 ${rows.length}건`, data: { title: '💍 확인해 볼 신혼·부부 혜택', rows,
      note: `혼인 기간·소득 같은 조건은 각 안내에서 꼭 확인해 주세요.${ask}`, src, asks, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
  }
  if (kind === 'hosp') {   // 동네 소아과: 공공 자료의 진료시간으로 지금 여는 곳, 늦게까지 하는 곳 먼저. 후기는 네이버 지도로 연결만 함(점수·순위를 매기지 않음)
    const rg = opt.region || null, on = opt.day && opt.day !== dkey(new Date()) ? opt.day : null; let g = null;
    try { const r = await DB.rpc.giaHosp({ ...(rg ? { sido: rg.sido, sgg: rg.sgg } : {}), ...(on ? { on } : {}) }); g = r.error ? null : r.data; } catch (_) {}
    const em = '숨쉬기 힘들어하거나 축 처지는 등 급하면 바로 119에 전화하세요.', ctx = { k: 'hosp', region: rg, day: on };
    if (g && (g.off === 'region' || g.off === 'sgg')) return { kind: 'stat', body: '사는 곳을 알려주세요', data: { title: '🏥 동네 소아과', note: `"송파구 소아과"처럼 동네를 말해 주세요. 사는 곳을 적어 두면 다음부터 바로 찾아드려요. ${em}`, go: 'region', goText: '사는 곳 적어 두기', ctx } };
    if (!g || !g.items) return { body: '병원 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요. 급하면 119에 전화하면 지금 문 연 병원을 알려줘요.', data: { ctx } };
    const nv = x => `https://map.naver.com/p/search/${encodeURIComponent((String(x.addr).split(' ').slice(1, 3).join(' ') + ' ' + x.name).trim())}`, dong = x => { const m = /\(([^,)]*(?:동|읍|면|리|가))[,)]/.exec(x.addr); return m ? m[1] : String(x.addr).split(' ').slice(2, 4).join(' ').replace(/,$/, ''); };
    const row = (x, h) => ({ h, t: x.name, u: nv(x), tel: x.tel, s: [on ? (x.hours || '쉬는 날') : x.now ? `진료 중 · ${String(x.hours).split('~')[1] || ''}까지` : x.hours ? `오늘 ${x.hours}` : '오늘 쉬어요', x.moon ? '달빛어린이병원' : '', dong(x)].filter(Boolean).join(' · ') });
    const place = String(g.region).split(' ').pop(), when = on ? fmtDate(on) : '';
    const rows = on ? g.items.filter(x => x.hours).map(x => row(x, '')) : [...g.items.filter(x => x.now).map(x => row(x, '')), ...(g.moon || []).map(x => row(x, '조금 멀지만 지금 여는 달빛어린이병원')), ...g.items.filter(x => !x.now).slice(0, g.open >= 4 ? 0 : 4).map(x => row(x, '지금은 닫은 곳'))];
    const title = on ? `🏥 ${when} 여는 ${place} 소아과` : g.open ? `🏥 ${place}에 지금 ${g.open}곳이 진료 중이에요` : `🏥 ${place}에 지금 연 소아과가 없어요`;
    const note = `${on ? '' : g.now + ' 기준, 늦게까지 하는 곳부터예요. '}누르면 네이버 지도에서 후기를 볼 수 있어요. 임시 휴진이 있을 수 있으니 전화해 보고 가세요.${g.hol ? ' 공휴일 진료시간으로 봤어요.' : ''} ${em}`, src = '출처: 국립중앙의료원 병·의원 정보';
    if (!rows.length) return { kind: 'stat', body: '소아과를 찾지 못했어요', data: { title: on ? `🏥 ${when}에 여는 ${place} 소아과를 못 찾았어요` : title, note: `다른 동네를 말해 주시면 거기서 찾아볼게요. ${em}`, ctx } };
    return { kind: 'stat', body: title.slice(3), data: { title, rows: rows.slice(0, 12), few: 3, note, src, ctx } };
  }
  if (kind === 'home') {   // 청약·분양 공고 (LH·청약홈)
    const links = { t: '청약홈 열기', u: 'https://www.applyhome.co.kr' };
    let g = null; try { const r = await DB.rpc.homeList(); g = r.error ? null : r.data; } catch (_) {}
    if (!g) return { body: '청약 공고를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.sido) return { kind: 'stat', body: '사는 곳을 알려주세요', data: { title: '🏢 청약 공고', note: '사는 시·도를 알려주시면 지금 열려 있는 아파트 청약과 LH 분양·임대 공고를 찾아드려요. 새 공고가 나오면 아침 브리핑에서도 알려드려요.', go: 'region', goText: '사는 곳 알려주기', link: links } };
    const src = `출처: LH 분양임대공고${g.ah ? ' · 한국부동산원 청약홈' : ''}${g.as_of ? ' · ' + fmtDate(dkey(new Date(g.as_of))) + '에 받아옴' : ''}`, rows = aiHomeRows(g.items);
    if (!rows.length) return { kind: 'stat', body: '지금 열려 있는 청약 공고가 없어요', data: { title: `🏢 ${g.sido} 청약 공고`, note: `지금 접수 중이거나 예정인 공고를 찾지 못했어요. ${src}`, link: links } };
    return { kind: 'stat', body: `${g.sido} 청약 공고 ${rows.length}건`, data: { title: `🏢 ${g.sido} 청약 공고`, rows, note: '자격과 일정은 공고문에서 꼭 확인해 주세요. 바뀌거나 취소될 수 있어요.', src, link: links } };
  }
  if (kind === 'fin' || kind === 'finRent' || kind === 'finMort') {   // 은행 상품: 금융감독원에 공시된 값만 보여줌(추천·판단·신청 연결 없음)
    const pk = kind === 'fin' ? 'saving' : kind === 'finRent' ? 'rent' : 'mortgage', title = { saving: '🏦 아이·출산 우대가 있는 적금', rent: '🏦 은행 전세자금대출 금리', mortgage: '🏦 은행 주택담보대출 금리' }[pk];
    const asks = [{ k: 'fin', t: '아이 적금' }, { k: 'finRent', t: '전세대출 금리' }, { k: 'finMort', t: '주택담보대출 금리' }].filter(x => x.k !== kind).concat(pk === 'saving' ? [] : [{ k: 'loan', t: '신생아 특례대출' }]);
    const link = { t: '금융상품한눈에 열기', u: 'https://finlife.fss.or.kr' };
    let g = null; try { const r = await DB.rpc.finList({ p_kind: pk }); g = r.error ? null : r.data; } catch (_) {}
    if (!g) return { body: '금리 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    const pct = v => `연 ${Number(v).toFixed(2)}%`, items = g.items || [];
    if (!items.length) return { kind: 'stat', body: '금리 정보를 아직 받아오지 못했어요', data: { title, note: '준비되면 여기서 보여드릴게요. 그 전에는 금융감독원 금융상품한눈에에서 볼 수 있어요.', link } };
    const rows = items.map(x => ({ t: `${x.bank} · ${x.name}`, h: '', u: '', s: pk === 'saving' ? [`${x.term ? x.term + '개월 ' : ''}기본 ${pct(x.rate_lo)}`, x.rate_hi > x.rate_lo ? `우대 조건을 모두 채우면 ${pct(x.rate_hi)}` : '', x.detail ? '대상: ' + x.detail : ''].filter(Boolean).join(' · ') : `${pct(x.rate_lo)} ~ ${pct(x.rate_hi)}` }));
    const src = `출처: 금융감독원 금융상품한눈에${g.as_of ? ' · ' + fmtDate(dkey(new Date(g.as_of))) + '에 받아옴' : ''}`;
    return { kind: 'stat', body: title.slice(3), data: { title, rows, asks, link, note: (pk === 'saving' ? '우대 조건까지 채웠을 때 금리가 높은 순서예요.' : '은행별 최저 금리가 낮은 순서예요. 실제 금리는 사람마다 달라요.') + ' 가입 전에 은행에서 꼭 확인해 주세요. 상품을 권하는 것은 아니에요.', src } };
  }
  if (kind === 'gov') {
    let g = null; try { const r = await DB.rpc.govList(); g = r.error ? null : r.data; } catch (_) {}
    if (!g) return { body: '혜택 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.as_of) return { body: '혜택 정보를 아직 받아오지 못했어요. 준비되면 여기서 바로 보여드릴게요.' };
    const rows = aiGovRows(g.items), asOf = fmtDate(dkey(new Date(g.as_of))), src = `출처: 행정안전부 공공서비스(혜택) 정보 · ${asOf}에 받아옴`;
    const where = g.sgg || g.sido, ask = where ? '' : ' 사는 곳을 알려주시면 우리 동네 혜택도 찾아드려요.';
    if (!rows.length) return { kind: 'stat', body: '지금 보여드릴 혜택이 없어요', data: { title: '🎁 받을 수 있는 혜택', note: `조건에 맞는 혜택을 찾지 못했어요.${ask} ${src}`, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
    return { kind: 'stat', body: `확인해 볼 혜택 ${rows.length}건`, data: { title: `🎁 ${b.name}네가 받을 수 있을지 확인해 볼 혜택`, rows,
      note: `도움이 큰 것부터 골랐어요. 누르면 신청 방법까지 자세히 볼 수 있어요. 조건은 신청할 때 한 번 더 확인해 주세요.${ask}`, src, ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }) } };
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
  const w = opt.when && opt.when.from < now && !(opt.when.label === '오늘') ? opt.when : null, lb = w ? w.label : '오늘', days = w && !w.one ? Math.max(1, Math.round((Math.min(w.to, now) - w.from) / 864e5)) : 1, ctx = { k: 'stat', what: kind }, avg = (v, f) => (days > 1 ? { d: `하루 평균 ${f(v / days)}`, up: null } : {}), none = `${lb}${w ? '에는' : '은 아직'}`;
  const s = await aiStat(w ? w.from : day0, w ? Math.min(w.to, now + 1000) : now + 1000), n1 = v => `${Math.round(v * 10) / 10}회`, K = (l, v, a) => ({ ...aiKpi(l, v), ...(a || {}) });
  if (!s) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
  if (kind === 'sleep') return s.sleep_n ? { kind: 'stat', body: `${lb} ${hm(s.sleep_min)} 잤어요`, data: { title: `😴 ${lb} 잠`, kpis: [K('모두', hm(s.sleep_min), avg(s.sleep_min, hm)), aiKpi('가장 길게', hm(s.sleep_max)), aiKpi('잠든 횟수', `${s.sleep_n}번`)], ctx } }
    : { kind: 'stat', body: `${lb} 수면 기록이 없어요`, data: { title: `😴 ${lb} 잠`, note: `${none} 수면 기록이 없어요.`, ctx } };
  if (kind === 'diaper') return s.diapers ? { kind: 'stat', body: `${lb} 기저귀 ${s.diapers}회`, data: { title: `🧷 ${lb} 기저귀`, kpis: [K('모두', `${s.diapers}회`, avg(s.diapers, n1)), ...(s.pee || s.poo ? [aiKpi('소변', `${s.pee}회`), aiKpi('대변', `${s.poo}회`)] : [])], ctx } }
    : { kind: 'stat', body: `${lb} 기저귀 기록이 없어요`, data: { title: `🧷 ${lb} 기저귀`, note: `${none} 기저귀 기록이 없어요.`, ctx } };
  if (w && kind === 'feed') return { kind: 'stat', body: s.feeds ? `${lb} 수유 ${aiFeedText(s)}` : `${lb} 수유 기록이 없어요`, data: { title: `🍼 ${lb} 수유`, ...(s.feeds ? { kpis: [K('모두', `${s.feeds}회`, avg(s.feeds, n1)), ...(s.bottle ? [K('분유·유축', `${s.bottle}회` + (s.ml > 0 ? ` · ${s.ml}ml` : ''), s.ml > 0 ? avg(s.ml, v => Math.round(v) + 'ml') : null)] : []), ...(s.breast ? [aiKpi('모유', `${s.breast}회` + (s.breast_min > 0 ? ` · ${hm(s.breast_min)}` : ''))] : [])] } : { note: `${none} 수유 기록이 없어요.` }), ctx } };
  // 수유(오늘) · 다음 수유
  const r = await aiStat(now - 48 * 3600e3, now + 1000), last = r && r.last_feed;
  const lastNote = last ? `마지막 수유는 ${hm((now - last) / 6e4)} 전(${fmtTime(new Date(last).toISOString())})이에요. 다음 수유는 ${fmtTime(new Date(last + intervalMin() * 6e4).toISOString())}쯤이에요.` : '최근 이틀 동안 수유 기록이 없어요.';
  if (kind === 'next') return { kind: 'stat', body: last ? `마지막 수유 ${hm((now - last) / 6e4)} 전` : '수유 기록이 없어요', data: { title: '🍼 다음 수유', note: lastNote, ctx } };
  if (!s.feeds) return { kind: 'stat', body: '오늘 수유 기록이 없어요', data: { title: '🍼 오늘 수유', note: '오늘은 아직 수유 기록이 없어요. ' + lastNote, ctx } };
  return { kind: 'stat', body: `오늘 수유 ${aiFeedText(s)}`, data: { title: '🍼 오늘 수유',
    kpis: [aiKpi('모두', `${s.feeds}회`), ...(s.bottle ? [aiKpi('분유·유축', `${s.bottle}회` + (s.ml > 0 ? ` · ${s.ml}ml` : ''))] : []), ...(s.breast ? [aiKpi('모유', `${s.breast}회` + (s.breast_min > 0 ? ` · ${hm(s.breast_min)}` : ''))] : [])], note: lastNote, ctx } };
}

// ----- 설정 (ⓘ) -----
async function aiPrefsSave(patch) {
  try { const { data, error } = await DB.rpc.aiPrefsSet({ p: patch }); if (error || !data) { toast('저장하지 못했어요'); return null; } AI.prefs = data; return data; }
  catch (_) { toast('저장하지 못했어요'); return null; }
}
async function aiSettings(edit) {
  if (!AI.consent) { try { const r = await DB.rpc.aiConsent(); if (r.data) AI.consent = r.data; } catch (_) {} }
  const b = aiBaby();
  openReactSheet('aiSet', { key: 'as' + Date.now(), edit: !!edit, topics: AI_TOPICS, chat: !!(AI.consent && AI.consent.chat), data: !!(AI.consent && AI.consent.data), photos: !!(AI.consent && AI.consent.photos), prefs: AI.prefs || { talk: true, brief: true, brief_min: 480, due: true, quiet: true }, av: GiaReact.NAMO, boy: b.boy, name: b.name }, { consent: on => aiConsentSet(on), cdata: on => aiDataSet(on), cpic: on => aiPhotosSet(on), save: p => aiPrefsSave(p), regions: () => aiRegions() }, true);
}
function aiMic() { openVoiceLog(); }
