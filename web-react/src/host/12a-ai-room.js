/* 나모 방: 열기·첫 인사·추천 칩 */
// ===== 나모 (육아 비서) =====
// 채팅 목록 맨 위에 고정된 방. 엄마·아빠만, 각자 자기 방.
// - 숫자는 서버가 계산한 것(ai_stats)을 그대로 보여줌
// - 앱이 스스로 답할 수 없는 질문만 Claude에게 물어봄(gia-ai 함수). 선택 동의한 사람만, 이름·연락처는 서버에서 지우고 보냄
// - 기록은 '말로 기록'과 같은 규칙으로 읽어 바로 저장하고, 카드의 '되돌리기'로 취소
// - 급한 증상과 '죽고 싶다' 같은 말은 AI에게 묻지 않고 정해 둔 안내(119·109)를 바로 보여줌
const AI = {
  msgs: [],
  prefs: null,
  peek: null,
  no: false,
  loaded: false,
  busy: false,
  undo: {},
  n: 0,
  rev: 0,
  peekAt: 0,
  regions: null,
  consent: null,
  keep: {},
  fin: null,
  step: null,
  seen: true,
  doing: '',
};
const AI_MIC_SVG =
  '<svg class="i" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>';
const AI_LINK = 'https://www.bokjiro.go.kr';
const AI_DUE_TEXT =
  '부모급여와 아동수당은 태어난 날을 포함해 60일 안에 신청하면 태어난 달 것부터 받을 수 있어요. 60일이 지나면 신청한 달부터 받아요. 주민센터에 가거나 복지로·정부24에서 신청할 수 있어요. 받을 수 있는 조건과 금액은 신청할 때 꼭 확인해 주세요.';
const AI_HEALTH = /열(?:이|은|나|났|\s|$)|고열|해열제|약(?:을|은|이|\s*먹)|용량|구토|설사|발진|두드러기|기침|콧물|아파|아픈|다쳤|피가|응급|병원|진료/;
// 아래 두 가지는 서버(gia-ai)와 같은 규칙. 인터넷이 안 되거나 동의하지 않았어도 바로 안내함
const AI_CRISIS =
  /죽고\s*싶|죽어\s*버리|자살|자해|살기\s*싫|사라지고\s*싶|목숨을\s*끊|(?:아기|애|아이|지아).{0,8}(?:죽이|해치|던지고\s*싶|때리고\s*싶)/;
const AI_CRISIS_TEXT =
  '많이 힘드셨겠어요. 이렇게 말해 주셔서 다행이에요.\n지금 혼자 버티지 않으셔도 돼요. 자살예방상담전화 109는 24시간 전화를 받아요. 지금 당장 위험하다고 느끼면 119에 전화해 주세요.\n아기와 함께 있다면 아기를 안전한 침대에 눕혀 두고, 가까운 사람에게 지금 와 달라고 해 주세요.\n지금 안전한 곳에 계세요? 옆에 누가 있나요?';
const AI_URGENT =
  /경련|발작|숨을?\s*(?:안|못|잘\s*못)\s*쉬|숨쉬기\s*(?:힘|어려)|호흡\s*곤란|입술.{0,6}(?:파래|파랗|보라)|얼굴이?\s*(?:파래|파랗)|의식이?\s*(?:없|이상)|반응이?\s*없|축\s*(?:처|쳐)|(?:건전지|배터리|세제|약|자석).{0,6}(?:삼켰|삼킨|먹어\s*버)/;
const AI_URGENT_TEXT =
  '지금 바로 119에 전화하세요. 전화하면서 아기의 상태를 그대로 말하면 어떻게 해야 하는지 안내해 줘요.\n삼킨 것이 있으면 억지로 토하게 하지 말고, 제품이나 포장을 가지고 계세요.';

function aiCan() {
  return !!(S.me && isParent() && !S.dev && !VFAM && !AI.no);
}
function aiBaby() {
  const b = currentBaby();
  return {
    id: (b && b.id) || S.babyId || null,
    name: S.fam.baby_first || S.fam.baby_name || '아기',
    boy: S.fam.baby_gender === 'M',
    born: !!S.fam.baby_birth,
  };
}
function aiDays() {
  return S.fam.baby_birth ? ageDays(dkey(new Date())) : null;
}
function aiDueLeft() {
  const d = aiDays();
  return d != null && d >= 0 && d <= 59 ? 59 - d : null;
} // 신청 기한(60일째 날)까지 남은 날

// 목록에 보여줄 것(마지막 말·안 읽은 수). 1분에 한 번까지
async function aiPeek(force) {
  if (!aiCan() || (!force && Date.now() - AI.peekAt < 60e3)) return;
  AI.peekAt = Date.now();
  try {
    const { data, error } = await DB.rpc.aiPeek();
    if (error) return;
    if (data == null) {
      AI.no = true;
    } else AI.peek = data;
    const ib = $('#inbox');
    if (ib) ib._sig = null;
    if (S.chatView === 'inbox') renderInbox();
    renderBadge();
  } catch (_) {}
}
const aiNew = () => !!(AI.peek && !AI.peek.last && !LS.get('gia_ai_met', '')); // 아직 한 번도 안 열어 본 사람: 인사 한 줄이 와 있는 것으로
function aiUnread() {
  return aiCan() && AI.peek ? AI.peek.unread || (aiNew() ? 1 : 0) : 0;
}
function aiRowModel() {
  if (!aiCan()) return null;
  const b = aiBaby(),
    last = AI.peek && AI.peek.last;
  return {
    av: GiaReact.NAMO,
    boy: b.boy,
    unread: aiUnread(),
    preview:
      last && last.body
        ? (last.role === 'me' ? '나: ' : '') + last.body
        : aiNew()
          ? '안녕하세요, 저는 육아 비서 나모예요! 어떤 소식이 궁금하세요?'
          : `${b.name}의 기록을 물어보거나 말로 남겨 보세요`,
    ago: last && last.at ? shortAgo(new Date(last.at).toISOString()) : '',
  };
}

// ----- 방 열기 -----
function aiOpen() {
  if (!aiCan()) return;
  if (VFAM) restoreVFAM();
  if (S.chatView !== 'room' && matchMedia('(max-width:900px)').matches)
    try {
      history.pushState({ gia: 'room' }, '');
    } catch (e) {}
  AI.talked = false;
  AI.step = null;
  AI.seen = true;
  LS.set('gia_ai_met', '1');
  S.room = 'ai';
  S.chatView = 'room';
  S._chatPh = '';
  renderChatAll(true);
  aiLoad();
  aiAgreeOnce();
}
function aiInRoom() {
  return S.chatView === 'room' && S.room === 'ai';
}
// 나모를 처음 열 때 한 번만 묻는 이용 동의. 가입할 때 이미 답한 사람에게는 묻지 않음
async function aiAgreeOnce() {
  if (aiAgreeOnce.on) return;
  aiAgreeOnce.on = true;
  try {
    const { data: c, error } = await DB.rpc.aiConsent();
    if (error || !c) return;
    AI.consent = c;
    if (c.chat ? c.dataAsked : c.asked) return;
    if (!aiInRoom()) return;
    openReactSheet(
      'aiAgree',
      { key: 'ag', av: GiaReact.NAMO, boy: aiBaby().boy },
      {
        legal: () => {
          S._afterModal = () => aiAgreeOnce();
          openLegal('privacy');
        },
        agree: async on => {
          const x = on || !c.chat ? await aiAgree(on) : await aiDataSet(false);
          if (!x) return false;
          AI.consent = x;
          closeModal();
          if (on) toast('고마워요! 이제 무엇이든 물어보세요');
          return true;
        },
      },
      true,
    );
  } catch (_) {
  } finally {
    aiAgreeOnce.on = false;
  }
}
async function aiLoad() {
  try {
    const { data, error } = await DB.rpc.aiRoom({ p_after: 0 });
    if (error || !data) {
      AI.loaded = true;
      aiDraw(true);
      return;
    }
    const local = AI.msgs.filter(m => typeof m.id === 'string' && !m.ask); // 아직 서버 번호를 못 받은 것(보내는 중)
    AI.msgs = (data.msgs || []).concat(local);
    AI.prefs = data.prefs;
    AI.loaded = true;
    if (AI.peek) AI.peek.unread = 0;
    aiDraw(true);
    renderBadge();
    const pc = AI.msgs.slice(-60).flatMap(m => (m.data && Array.isArray(m.data.pics) ? m.data.pics : []));
    if (pc.length) aiPicSign(pc).then(() => aiDraw(true));
    (async () => {
      for (const m of AI.msgs.filter(x => x.data && x.data.chart && !AI.keep[x.id]).slice(-2)) {
        try {
          AI.keep[m.id] = { chart: (await aiChart(m.data.chart.to, m.data.chart.n)).url };
          aiDraw();
        } catch (_) {}
      }
    })();
    if (aiInRoom() && !document.hidden)
      DB.rpc.aiRead().then(
        () => {},
        () => {},
      );
    if (AI.consent == null)
      DB.rpc.aiConsent().then(
        r => {
          if (r && r.data) AI.consent = r.data;
        },
        () => {},
      );
    if (AI.fin == null)
      DB.rpc.finList({ p_kind: 'saving' }).then(
        r => {
          AI.fin = !!(r && r.data && (r.data.items || []).length);
          if (AI.fin) aiDraw();
        },
        () => {},
      );
    if (AI.prefs && AI.prefs.topics == null && !AI.talked && !AI.step) aiIntro(); // 처음: 인사하고 알고 싶은 소식부터 하나씩 물어봄
  } catch (_) {
    AI.loaded = true;
    aiDraw(true);
  }
}

// ----- 화면에 넘길 것 -----
function aiKpi(l, v, d, up) {
  return { l, v, ...(d ? { d, up } : {}) };
}
function aiNightCard(c, many) {
  const n = c.night || {};
  if (c.dday != null)
    return {
      title: `${c.name}`,
      note: c.dday > 0 ? `출산 예정일까지 ${c.dday}일 남았어요.` : c.dday === 0 ? '오늘이 출산 예정일이에요.' : `예정일에서 ${-c.dday}일 지났어요.`,
    };
  if (!(n.feeds || n.diapers || n.sleep_n))
    return { title: many ? `${c.name} · 밤사이 기록` : '밤사이 기록', note: '어제 저녁 8시부터 남긴 기록이 없어요.' };
  return {
    title: many ? `${c.name} · 밤사이 기록` : '밤사이 기록',
    kpis: [
      aiKpi('🍼 수유', `${n.feeds || 0}회` + (n.ml > 0 ? ` · ${n.ml}ml` : '')),
      aiKpi('🧷 기저귀', `${n.diapers || 0}회`),
      aiKpi('😴 수면', n.sleep_min > 0 ? hm(n.sleep_min) : '기록 없음'),
    ],
  };
}
function aiItem(m) {
  const base = { key: 'a' + m.id, id: m.id, role: m.role, kind: m.kind, body: m.body || '', data: m.data || {} };
  if (m.role === 'me') return base;
  const d = m.data || {};
  {
    const k = AI.keep[m.id] || {};
    if (d.chart) base.chart = k.chart || '';
    if (d.book) base.book = { thumb: k.thumb || '', ready: !!k.book };
  }
  if (Array.isArray(d.pics)) base.pics = d.pics.map(x => ({ src: x.v ? (x.o ? urlOf(x.o) : '') : dispUrl(x.p, 800), v: !!x.v }));
  if (m.kind === 'brief') {
    const cards = d.cards || [],
      c0 = cards[0] || {},
      h = new Date(m.at).getHours();
    const it = {
      ...base,
      hello: `${h < 11 ? '좋은 아침이에요' : '안녕하세요'}, ${S.me.nickname || ''}${h < 11 ? '! ☀️' : '!'}`,
      sub: c0.dday != null ? '' : c0.days != null ? `${c0.name} ${GiaReact.ageText(c0.days)}이에요.` : '',
      stage: c0.dday == null ? GiaReact.stageTip(c0.days) : null,
      feed: c0.dday == null ? GiaReact.feedTip(c0.days) : null, // 수유 이야기는 접지 않고 늘 보임
      cards: cards.map(c => aiNightCard(c, cards.length > 1)),
      ...(() => {
        const home = (Array.isArray(d.home) ? d.home : []).slice(0, d.gov || d.tip ? 1 : 3),
          n = 3 - home.length,
          tips = d.tip ? [].concat(d.tip).slice(0, n) : [],
          gov = Array.isArray(d.gov) ? d.gov.slice(0, n - tips.length) : []; // 소식은 다 합쳐 세 개까지
        const some = l => (l.length ? l : null);
        return {
          home: home.length ? aiHomeRows(home) : null,
          gov: some(aiNoRows(aiGovRows(gov), d.sw)),
          tips: some(aiNoRows(tips.slice(0, 1).map(aiBen), d.sw)),
        };
      })(),
      vax:
        Array.isArray(d.vax) && d.vax.length
          ? d.vax.map(v => ({
              key: v.key,
              t: v.t,
              done: (d.vaxDone || []).includes(v.key),
              when: v.late
                ? `권장 시기(${fmtDate(String(v.to).slice(0, 10))}까지)가 지났어요. 받았나요?`
                : `${fmtDate(String(v.from).slice(0, 10))} ~ ${fmtDate(String(v.to).slice(0, 10))} 사이에 받아요`,
            }))
          : null,
      dueT: d.due ? `부모급여·아동수당 신청 ${d.due.left === 0 ? '오늘까지' : 'D-' + d.due.left}` : '',
    };
    const y = AI.msgs.filter(x => x.kind === 'brief' && x.id < m.id && x.data && m.at - x.at < 30 * 36e5).pop(), // 어제 브리핑
      was = c => ((y && y.data.cards) || []).find(x => x.baby === c.baby),
      got = { vax: it.vax, gov: it.gov, home: it.home, tips: it.tips, due: d.due };
    it.say = cards.map(c => GiaReact.nightSay(c, was(c), cards.length > 1)).filter(Boolean);
    if (cards.some(c => (c.night || {}).feeds >= 4)) it.say.push('밤새 고생 많으셨어요.');
    it.pick = GiaReact.briefPick(got);
    it.more = GiaReact.briefMore(got, it.pick);
    return it;
  }
  if (m.kind === 'due')
    return {
      ...base,
      title: `부모급여·아동수당 신청 ${d.left === 0 ? '오늘까지' : d.left != null ? 'D-' + d.left : '안내'}`,
      body: (d.until ? `신청 기한은 ${fmtDate(String(d.until).slice(0, 10))}까지예요. ` : '') + AI_DUE_TEXT,
      link: AI_LINK,
      canOff: !!(AI.prefs && AI.prefs.due) && d.left != null,
    };
  if (m.kind === 'rec') return { ...base, sub: d.sub || '', canUndo: !!AI.undo[m.id] && !d.undone && !d.ask && !d.cancel };
  if (m.kind === 'stat' && m.body === '내 맞춤 소식' && Array.isArray(d.rows)) return { ...base, rows: aiNoRows(GiaReact.pickFew(d.rows), d.sw) };
  if (m.kind === 'stat' && Array.isArray(d.gov))
    return { ...base, rows: aiNoRows(aiGovRows(d.gov), d.sw), data: { ...d, note: d.note || '대상인지는 각 안내에서 확인해 주세요.' } }; // 서버가 보낸 '새 혜택'
  if (m.kind === 'stat' && /^(?:🎁|💍)/.test(d.title || '')) {
    const rows = aiNoRows(d.rows || [], d.sw),
      hid = (AI.prefs && AI.prefs.gov_no) || [];
    return {
      ...base,
      rows,
      hid: hid.length ? hid : null, // 관심 없음으로 뺀 것 (다시 보기)
      ...((d.rows || []).length && !rows.length
        ? { data: { ...d, note: '여기 있던 혜택은 모두 관심 없음으로 빼 두셨어요. 새 혜택이 나오면 알려드릴게요.' } }
        : {}),
    };
  }
  return base;
}
// 오늘 아침 브리핑이 없는 날에도 방을 열면 시기에 맞는 인사가 먼저 (저장하지 않음)
function aiHi(items) {
  const b = aiBaby(),
    d = aiDays(),
    t0 = parseKey(dkey(new Date())).getTime();
  if (!AI.loaded || !b.born || d == null || d < 0 || AI.step || !AI.prefs || AI.prefs.topics == null) return items;
  const td = AI.msgs.filter(m => m.at >= t0);
  if (td.some(m => m.kind === 'brief' || (m.role === 'ai' && m.data && m.data.intro && !m.data.app))) return items;
  const h = new Date().getHours(),
    hi = h < 5 ? '아직 깨어 계시네요' : h < 11 ? '좋은 아침이에요' : h < 18 ? '안녕하세요' : '오늘도 고생 많으셨어요';
  const it = {
    key: 'hi',
    role: 'ai',
    kind: 'hi',
    hello: `${hi}, ${S.me.nickname || ''}${h < 11 && h >= 5 ? '! ☀️' : h < 5 || h >= 18 ? '. 🌙' : '!'}`,
    sub: `${b.name} ${GiaReact.ageText(d)}이에요.`,
    stage: GiaReact.stageTip(d),
    feed: GiaReact.feedTip(d),
  };
  const i = td.length ? items.findIndex(x => x.key === 's' + td[0].id) : -1;
  return i >= 0 ? [...items.slice(0, i + 1), it, ...items.slice(i + 1)] : [...items, { key: 'shi', sep: fmtDate(dkey(new Date())) }, it];
}
const AI_NTH = ['', '첫째', '둘째', '셋째', '넷째'],
  aiWon = x => {
    const b = x.brief;
    return b && b.won ? b.won * (b.monthly ? 12 : 1) : 0;
  };
// 혜택 하나: 무엇을 받는지 먼저, 누르면 조건·기한·신청 방법까지. (brief: 서버가 원문을 정리해 둔 것. 아직 없으면 요약)
function aiBen(x) {
  const b = x.brief || {},
    n = Math.min(+x.kids || 0, 4),
    form = (/바우처|이용권|현금|지역화폐|상품권|포인트/.exec(b.get || '') || [])[0],
    mine =
      b.per && n && b.per[n] && (n > 1 || /둘째/.test(b.get || ''))
        ? /원$/.test(b.per[n])
          ? `${AI_NTH[n]}는 ${b.per[n]}을 ${form ? form + (/현금|상품권|이용권/.test(form) ? '으로 ' : '로 ') : ''}받아요`
          : `${AI_NTH[n]}: ${b.per[n]}`
        : '',
    all = b.per
      ? Object.entries(b.per)
          .map(([k, v]) => `${AI_NTH[k]} ${v}`)
          .join(', ')
      : '',
    ok = v => (v && !/^상시|상관없|제한\s*없|직접\s*입력/.test(v) ? v : '');
  const d = [
    ['받는 것', b.get ? mine || b.get : x.summary || ''],
    ['아이마다', n ? '' : all],
    ['조건', ok(b.who)],
    ['언제까지', ok(b.until)],
    ['신청 방법', ok(b.how) || ok(b.where)],
    ['준비물', ok(b.docs)],
  ].filter(r => r[1]);
  return {
    id: x.id,
    t: x.name,
    b: mine || b.get || '',
    s: b.get ? [ok(b.who), ok(b.until)].filter(Boolean).join(' · ') : String(x.summary || '').slice(0, 80),
    d,
    u: /^https:\/\//.test(x.url || '') ? x.url : '',
    o: x.org || '',
  };
}
// 큰 도움이 되는 것부터: 받는 돈이 큰 순서, 그다음은 서버가 정한 순서
const aiKey = t => String(t || '').replace(/[^가-힣0-9A-Za-z]|사업$/g, ''); // 구와 정부에 같은 이름으로 두 번 올라온 것은 하나만
// 관심 없음으로 한 혜택은 빼고, 그 자리에 대신 넣어 둔 것(sw)이 있으면 그것을 보여줌
const aiIsBen = r => !!(r && r.d && r.d.length);
function aiNoRows(rows, sw) {
  const no = new Set(((AI.prefs && AI.prefs.gov_no) || []).map(aiKey)),
    seen = new Set();
  return (rows || [])
    .map(r => {
      let x = r;
      for (let i = 0; i < 40 && aiIsBen(x) && no.has(aiKey(x.t)); i++) x = (sw || {})[aiKey(x.t)];
      return x && x !== r ? { ...x, ...(r.h != null ? { h: r.h } : {}), ...(r.k ? { k: r.k } : {}) } : x;
    })
    .filter(x => {
      if (!x || (aiIsBen(x) && (no.has(aiKey(x.t)) || seen.has(aiKey(x.t))))) return false;
      if (aiIsBen(x)) seen.add(aiKey(x.t));
      return true;
    });
}
function aiGovRows(items, max = 10) {
  return (items || [])
    .map((x, i) => [x, i])
    .sort((a, c) => aiWon(c[0]) - aiWon(a[0]) || (c[0].brief && c[0].brief.get ? 1 : 0) - (a[0].brief && a[0].brief.get ? 1 : 0) || a[1] - c[1])
    .filter((x, i, l) => l.findIndex(y => aiKey(y[0].name) === aiKey(x[0].name)) === i)
    .slice(0, max)
    .map(x => aiBen(x[0]));
}
// 청약 공고 한 줄: 이름 · 어디·종류·신혼 특별공급 · 접수 날짜
function aiHomeRows(items) {
  const md = v => fmtDate(String(v).slice(0, 10)),
    span = (a, z) => (a && z && a !== z ? `${md(a)}~${md(z)}` : md(a || z));
  return (items || []).slice(0, 8).map(x => {
    const lh = x.src === 'lh';
    return {
      t: x.name,
      h: x.wed ? '신혼부부 대상·특별공급이 있는 공고' : '그 밖의 공고',
      u: /^https:\/\//.test(x.url || '') ? x.url : '',
      s: [
        x.region,
        lh ? 'LH ' + (x.kind || '') : x.kind ? x.kind + ' 아파트' : '아파트',
        x.wed_n > 0 ? `신혼 특별공급 ${x.wed_n}세대` : '',
        x.sp_from ? `특별공급 접수 ${span(x.sp_from, x.sp_to)}` : '',
        lh ? `공고 마감 ${md(x.close_on)}` : `전체 접수 ${span(x.open_on, x.close_on)}`,
      ]
        .filter(Boolean)
        .join(' · '),
    };
  });
}
async function aiRegions() {
  // 고를 수 있는 지역 (하루에 한 번 바뀌는 자료라 한 번만 받음)
  if (AI.regions && AI.regions.sido.length) return AI.regions;
  try {
    const { data } = await DB.rpc.govRegions();
    if (data) AI.regions = data;
  } catch (_) {}
  return AI.regions || { sido: [], sgg: [] };
}
const aiPicked = k => {
  const t = AI.prefs && AI.prefs.topics;
  return !t || !t.length || t.includes(k);
}; // 고르지 않았으면 전부
function aiChips() {
  const b = aiBaby(),
    d = aiDays(),
    out = b.born
      ? [
          { k: 'feed', t: '🍼 오늘 수유량은?' },
          { k: 'night', t: '🌙 어젯밤 얼마나 잤어?' },
          { k: 'week', t: '📊 이번 주 리포트' },
        ]
      : [];
  if (AI.prefs && AI.prefs.topics != null) out.unshift({ k: 'digest', t: '✨ 내 맞춤 소식' });
  if (b.born && aiPicked('vax')) out.push({ k: 'vax', t: '💉 다음 예방접종' });
  out.push({ k: 'hosp', t: '🏥 지금 여는 소아과' });
  if (aiPicked('gov')) out.push({ k: 'gov', t: '🎁 받을 수 있는 혜택' });
  if (aiPicked('wed')) out.push({ k: 'wed', t: '💍 신혼·부부 혜택' });
  if (aiPicked('home')) out.push({ k: 'home', t: '🏢 청약 공고' });
  if (AI.fin && aiPicked('save')) out.push({ k: 'fin', t: '🏦 아이 적금' });
  if (AI.fin && aiPicked('loan')) out.push({ k: 'finRent', t: '🏠 대출 금리' });
  if (aiPicked('loan') && d != null && d >= 0 && d < 730) out.push({ k: 'loan', t: '👶 신생아 특례대출' }); // 태어난 지 2년 안
  if (!b.born || aiDueLeft() != null) out.push({ k: 'due', t: '📌 부모급여·아동수당 신청' });
  if (!b.born) out.push({ k: 'help', t: '무엇을 할 수 있어?' });
  if (b.born) out.push({ k: 'insight', t: '🔎 기록 속 재미있는 점' });
  out.push({ k: 'book', t: '📕 앨범 PDF 만들기' }, { k: 'cal', t: `🗓️ ${GiaReact.brain.calAsk('달력 만들어줘')}년 사진 달력` });
  out.push({ k: 'f:photo', t: '📷 오늘 올라온 사진' }, { k: 'f:event', t: '📅 이번 주 일정' });
  const h = new Date().getHours(),
    first = ['digest', h >= 5 && h < 12 ? 'night' : 'feed', 'f:photo', 'f:event', 'hosp'],
    at = c => {
      const i = first.indexOf(c.k);
      return i < 0 ? 99 : i;
    }; // 지금 쓸 만한 것 먼저, 나머지는 '더 보기'
  return out
    .map((c, i) => [c, i])
    .sort((x, y) => at(x[0]) - at(y[0]) || x[1] - y[1])
    .map(x => x[0]);
}

// ----- 첫인사: 알고 싶은 소식을 고르고, 그에 필요한 것만 하나씩 물어봄 -----
const AI_TOPICS = [
  ['gov', '🎁', '육아 혜택·지원금'],
  ['wed', '💍', '신혼·부부 혜택'],
  ['home', '🏢', '청약·임대 공고'],
  ['loan', '🏠', '대출 금리'],
  ['save', '🏦', '아이 적금'],
  ['vax', '💉', '접종·검진'],
];
const AI_STEPS = [
  // [이름, 필요한 소식, 이미 아는지, 물어보는 말]
  ['region', ['gov', 'wed', 'home'], p => !!p.sido, () => '어디에 사세요? 우리 동네 혜택과 공고를 찾아드릴게요.'],
  ['year', ['gov', 'wed'], p => !!p.birth_year, () => `${S.me.nickname || ''}님은 몇 년생이세요? 나이에 따라 받을 수 있는 것이 달라요.`],
  ['wed', ['wed', 'home', 'loan'], p => p.married != null, () => '혼인신고는 하셨어요? 신혼 혜택과 특별공급은 신고한 날부터 세요.'],
  ['spouse', ['gov', 'wed'], p => !!p.spouse_year, () => '배우자가 있으면 몇 년생인지 알려주세요.'],
  ['kids', ['gov', 'wed', 'home'], p => p.kids != null, () => '마지막이에요! 아이는 모두 몇 명이에요? 뱃속 아기도 같이 세어 주세요.'],
];
const aiWait = ms => new Promise(ok => setTimeout(ok, ms));
async function aiType(ms, doing) {
  AI.busy = true;
  AI.doing = doing || '';
  aiDraw(true);
  await aiWait(ms);
  AI.busy = false;
  AI.doing = '';
}
function aiAskRow(body) {
  const r = aiAdd({ role: 'ai', body, data: { intro: true } });
  r.ask = true;
  return r;
} // 아직 답을 안 한 질문: 답하면 같이 저장
async function aiIntro() {
  AI.step = { k: 'wait', p: { ...AI.prefs }, topics: [] };
  const run = AI.step,
    met = AI.msgs.some(m => m.role === 'me');
  aiRegions();
  await aiType(1100, '인사말을 쓰는 중');
  if (AI.step !== run) return;
  if (!met) {
    aiAskRow(
      `안녕하세요, ${S.me.nickname || ''}님! 저는 육아 비서 나모예요. 👋\n${aiBaby().name}의 기록을 정리하고, 육아 혜택부터 청약, 대출, 적금 소식까지 찾아서 알려드려요.`,
    );
    aiDraw(true);
    await aiType(1000);
    if (AI.step !== run) return;
  }
  aiAskRow('어떤 소식이 궁금하세요? 여러 개 골라도 돼요. 고른 소식에 필요한 것만 여쭤볼게요.');
  run.k = 'topics';
  aiDraw(true);
}
async function aiIntroSay(text) {
  // 내 답을 남기고, 앞의 질문과 같이 저장. intro 표시가 있으면 서버가 자유 대화에 넣지 않음(AI 회사로 안 보냄)
  const mine = aiAdd({ role: 'me', body: text, data: { intro: true } }),
    rows = AI.msgs.filter(m => m.ask);
  rows.forEach(m => {
    m.ask = false;
  });
  aiSeen();
  await aiStore([...rows, mine].slice(-4));
}
async function aiIntroPick(v) {
  // v: { say, patch, topics, later, more }
  const run = AI.step;
  if (!run || AI.busy || run.lock) return;
  run.lock = true;
  try {
    if (v.more) {
      run.k = v.more;
      return aiDraw(true);
    } // 같은 질문의 다음 칸(혼인신고 날짜)
    if (v.topics) run.topics = v.topics;
    const last = run.k;
    run.k = 'wait';
    AI.busy = true;
    aiDraw(true);
    if (v.patch) {
      const p = await aiPrefsSave(v.patch);
      if (!p) {
        AI.busy = false;
        run.k = last;
        return aiDraw(true);
      }
      run.p = p;
    }
    const saved = aiIntroSay(v.say);
    if (v.later) {
      await aiPrefsSave({ topics: [], gov_asked: true });
      await aiType(900);
      AI.step = null;
      const r = aiAdd({
        role: 'ai',
        body: '좋아요! 궁금할 때 아래 버튼을 누르거나 편하게 물어보세요. 알고 싶은 소식은 오른쪽 위 ⓘ에서 고를 수 있어요.',
      });
      aiDraw(true);
      saved.then(() => aiStore([r]));
      return;
    }
    if (last === 'region') run.skipR = true;
    run.done = [...(run.done || []), last === 'wedDate' ? 'wed' : last];
    const t = run.topics,
      next = AI_STEPS.find(
        ([k, need, known]) =>
          !run.done.includes(k) &&
          need.some(x => t.includes(x)) &&
          !known(run.p) &&
          !(k === 'spouse' && run.p.married === false) &&
          !(k === 'region' && !(AI.regions && AI.regions.sido.length)),
      );
    if (next) {
      await aiType(1000);
      if (AI.step !== run) return;
      aiAskRow(next[3]());
      run.k = next[0];
      return aiDraw(true);
    }
    const p = await aiPrefsSave({ topics: t, gov_asked: true });
    AI.busy = false;
    if (!p) {
      AI.step = null;
      return aiDraw(true);
    }
    AI.step = null;
    await saved;
    await aiDigest(
      '고마워요! 잘 적어 뒀어요. 📝\n이제 아침마다 우리 집에 맞는 소식을 몇 개씩 골라 알려드릴게요. 적어 둔 것은 ⓘ에서 언제든 바꾸거나 지울 수 있어요.',
    );
  } finally {
    run.lock = false;
  }
}
