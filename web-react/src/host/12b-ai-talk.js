/* 나모 대화: 모아보기 카드·보내기·말뜻 가르기·그래프 */
// 내 맞춤 소식: 고른 소식마다 하나씩만 추려 한 장에. 더 보고 싶은 것은 버튼으로
const AI_DIG = { gov: 'gov', wed: 'wed', home: 'home', loan: 'finRent', save: 'fin', vax: 'vax' };
async function aiDigest(first) {
  const say = async (r, doing, ms) => {
    AI.busy = true;
    AI.doing = doing;
    aiDraw(true);
    await aiWait(ms);
    AI.busy = false;
    AI.doing = '';
    const row = aiAdd({ role: 'ai', ...r });
    aiDraw(true);
    await aiStore([row]);
  };
  const jobs = AI_TOPICS.filter(([k]) => aiPicked(k) && !(k === 'wed' && !(AI.prefs && AI.prefs.married)) && !(k === 'vax' && !aiBaby().born));
  const got = Promise.all(
    jobs.map(async ([k, ic, t]) => {
      try {
        const r = await aiAsk(AI_DIG[k]);
        return [k, ic, t, r && r.data];
      } catch (_) {
        return [k, ic, t, null];
      }
    }),
  );
  if (first) await say({ body: first }, '', 1000);
  AI.busy = true;
  AI.doing = '맞는 소식을 추리는 중';
  aiDraw(true);
  const [all] = await Promise.all([got, aiWait(1000)]);
  // 다 합쳐 세 개. 혜택과 청약 먼저, 남은 한 자리는 날마다 돌아가며. 나머지는 버튼으로
  const pool = [],
    asks = [];
  all.forEach(([k, ic, t, d]) => {
    if (!d) return;
    const h = `${ic} ${t}`;
    if ((d.rows || []).length) pool.push(...d.rows.slice(0, 3).map(r => ({ ...r, h, k })));
    else if ((d.kpis || []).length) pool.push({ t: d.kpis[0].v, s: d.kpis[0].l, u: '', h, k });
  });
  const ks = [...new Set(pool.map(r => r.k))],
    head = ks.filter(k => k === 'gov' || k === 'home'),
    tail = ks.filter(k => !head.includes(k)),
    dn = Math.floor(Date.now() / 864e5),
    ord = [...head, ...tail.map((_, i) => tail[(i + dn) % tail.length])];
  const rows = GiaReact.pickFew([...pool].sort((a, b) => ord.indexOf(a.k) - ord.indexOf(b.k)));
  AI_TOPICS.forEach(([k, ic, t]) => {
    if (ks.includes(k)) asks.push({ k: AI_DIG[k], t: `${ic} ${t.split('·')[0]} 더` });
  });
  await say(
    rows.length
      ? {
          kind: 'stat',
          body: '내 맞춤 소식',
          data: {
            title: '✨ 지금 챙겨 볼 만한 것',
            rows,
            asks,
            note: '먼저 볼 만한 것만 골랐어요. 대상인지와 정확한 조건은 각 안내에서 확인해 주세요. 금리는 금융감독원에 공시된 값이고, 상품을 권하는 것이 아니에요.',
          },
        }
      : { body: '지금은 보여드릴 새 소식이 없어요. 새로 나오면 아침에 알려드릴게요.' },
    '맞는 소식을 추리는 중',
    300,
  );
}
// 읽음 표시: 보내고 조금 뒤에 '읽음', 그다음 입력 중
function aiSeen() {
  AI.seen = false;
  const n = (AI.seenN = (AI.seenN || 0) + 1);
  setTimeout(() => {
    if (AI.seenN === n) {
      AI.seen = true;
      aiDraw(true);
    }
  }, 450);
}
const AI_DOING = {
  hosp: '문 연 소아과를 찾는 중',
  gov: '혜택을 찾는 중',
  wed: '신혼 혜택을 찾는 중',
  home: '청약 공고를 찾는 중',
  fin: '적금을 찾는 중',
  finRent: '금리를 견줘 보는 중',
  finMort: '금리를 견줘 보는 중',
  loan: '안내를 찾는 중',
  due: '신청 기한을 세는 중',
  vax: '접종 날짜를 세는 중',
  week: '일주일을 돌아보는 중',
  night: '밤사이 기록을 넘겨 보는 중',
  sleep: '잠 기록을 보는 중',
  feed: '수유 기록을 세는 중',
  next: '다음 수유를 세는 중',
  diaper: '기저귀를 세는 중',
};
function aiModel() {
  const b = aiBaby(),
    items = [];
  let day = '';
  AI.msgs.forEach(m => {
    const k = dkey(new Date(m.at));
    if (k !== day) {
      day = k;
      items.push({ key: 's' + m.id, sep: fmtDate(k) });
    }
    items.push(aiItem(m));
  });
  {
    const l = AI.msgs.map(m => m.role).lastIndexOf('me');
    if (l >= 0) {
      const it = items.find(x => x.key === 'a' + AI.msgs[l].id);
      if (it) it.seen = AI.seen ? '읽음' : '보냄';
    }
  }
  return {
    key: 'ai',
    rev: AI.rev,
    loading: !AI.loaded && !AI.msgs.length,
    boy: b.boy,
    av: GiaReact.NAMO,
    hello: `안녕하세요, ${b.name}의 육아 비서예요`,
    intro: b.born
      ? '"분유 80 먹었어"처럼 말하면 바로 기록하고, 궁금한 것은 편하게 물어보세요.'
      : '궁금한 것은 편하게 물어보세요. 아기가 태어나면 수유·수면·기저귀 기록도 도와드릴게요.',
    items: aiHi(items),
    chips: aiChips(),
    busy: AI.busy,
    typing: AI.busy && AI.seen,
    doing: AI.doing,
    step: AI.step && !AI.busy && AI.step.k !== 'wait' ? { k: AI.step.k, topics: AI_TOPICS, prefs: AI.step.p, regions: AI.regions } : null,
  };
}
const aiActions = {
  pic: (id, i) => aiPic(id, i),
  chart: id => {
    const k = AI.keep[id];
    if (k && k.chart) openViewer(k.chart, { name: 'gia_rhythm' });
  },
  book: (id, how) => aiBookGet(id, how),
  per: (id, a, b) => aiBookPer(id, a, b),
  perCount: (a, b) => aiBookCount(a, b),
  chip: c => aiSend(c.t, c.k),
  ask: k => aiSend(k === 'due' ? '부모급여·아동수당 신청 알려줘' : '', k),
  consent: (id, yes) => aiConsentPick(id, yes),
  undo: id => aiUndo(id),
  confirm: (id, yes) => aiConfirm(id, yes),
  ev: (id, how) => aiEvPick(id, how),
  dueOff: () => aiDueOff(),
  regions: () => aiRegions(),
  intro: v => aiIntroPick(v),
  live: () => nowLive(),
  vaxDone: (id, key) => aiVaxMark(id, key),
  vaxAdd: key => aiVaxAdd(key),
  govNo: (id, r) => aiGovNo(id, r),
  govBack: name => aiGovBack(name),
  go: t => {
    if (t === 'region') aiSettings(true);
    else if (t === 'aiset') aiSettings();
    else if (t === 'album') setTab('album');
    else if (t === 'cal') setTab('cal');
    else if (t === 'feed') setTab('feed');
    else if (t === 'grow' || t === 'now')
      TAB.load('today')
        .then(() => openGrowNow(t === 'now' ? null : 'feed'))
        .catch(() => {});
    else setTab('today');
  },
};
function aiDraw(bottom) {
  if (!aiInRoom()) return;
  if (bottom) AI.rev++;
  GiaReact.live($('#chat'), 'aiRoom', { get: aiModel }, aiActions);
  reactChatHead(); // 위쪽 나모의 몸짓도 같이 바뀜
}
function aiHeadModel() {
  const b = aiBaby();
  const last = AI.msgs[AI.msgs.length - 1];
  return {
    boy: b.boy,
    busy: !!(AI.busy && AI.seen),
    doing: AI.doing || '',
    calm: !!last && last.role === 'ai' && (last.body === AI_CRISIS_TEXT || last.body === AI_URGENT_TEXT), // 급한 안내 뒤에는 차분하게
  };
}

// ----- 말 주고받기 -----
function aiAdd(m) {
  const id = 't' + ++AI.n;
  const row = { id, at: Date.now(), role: m.role, kind: m.kind || 'text', body: m.body || '', data: m.data || null };
  if (m.undo) AI.undo[id] = m.undo;
  if (m.keep) AI.keep[id] = m.keep;
  AI.msgs.push(row);
  return row;
}
async function aiStore(rows) {
  // 서버에 남기고 진짜 번호로 바꿈 (안 되면 이 화면에만 남음)
  try {
    const { data, error } = await DB.rpc.aiSay({
      p_items: rows.map(r => ({ role: r.role, kind: r.kind, body: r.body, ...(r.data ? { data: r.data } : {}) })),
    });
    if (error || !data || !Array.isArray(data.ids)) return;
    rows.forEach((r, i) => {
      const nid = data.ids[i];
      if (nid == null) return;
      if (AI.undo[r.id]) {
        AI.undo[nid] = AI.undo[r.id];
        delete AI.undo[r.id];
      }
      if (AI.keep[r.id]) {
        AI.keep[nid] = AI.keep[r.id];
        delete AI.keep[r.id];
      }
      r.id = nid;
    });
    const last = rows[rows.length - 1];
    AI.peek = { ...(AI.peek || {}), unread: 0, last: { id: last.id, role: last.role, kind: last.kind, body: last.body, at: last.at } };
    const ib = $('#inbox');
    if (ib) ib._sig = null;
    aiDraw();
  } catch (_) {}
}
async function aiSend(text, kind) {
  text = String(text || '').trim();
  if (AI.busy || (!text && !kind)) return !text;
  if (roGuard()) return false;
  if (!kind && /^(?:내|우리|오늘(?:의)?)?맞춤소식(?:보여줘|알려줘)?[?.!]*$/.test(text.replace(/\s+/g, ''))) kind = 'digest';
  if (AI.step) {
    AI.step = null;
    AI.msgs = AI.msgs.filter(m => !m.ask);
  } // 묻는 중에 다른 말을 하면 그 말에 먼저 답함(첫인사는 다음에 열 때 다시)
  const mine = text ? aiAdd({ role: 'me', body: text.slice(0, 300) }) : null,
    t0 = Date.now();
  if (mine) aiSeen();
  const k = kind || aiIntent(text);
  AI.busy = true;
  AI.talked = true;
  AI.doing = AI_DOING[k] || '';
  aiDraw(true);
  if (kind === 'digest') {
    if (mine) aiStore([mine]);
    await aiWait(500);
    AI.busy = false;
    await aiDigest();
    return true;
  }
  let reply;
  try {
    reply = kind ? aiTag(await aiAsk(kind), kind.replace(/^f:/, '')) : (await aiGovSay(text)) || (await aiAnswer(text));
  } catch (e) {
    console.warn('ai', e);
    reply = { body: '잠깐 문제가 생겼어요. 다시 말해 주세요.' };
  }
  await aiWait(Math.max(0, ([].concat(reply)[0].kind === 'rec' ? 750 : 1100) - (Date.now() - t0))); // 읽음 → 입력 중이 눈에 보일 만큼만
  AI.seen = true;
  await aiPut(reply, mine);
  return true;
}
// 답 하나 또는 여러 개를 차례로 보여주고 남김
async function aiPut(reply, mine) {
  const l = [].concat(reply).filter(Boolean),
    rows = mine ? [mine] : [],
    dig = l.some(x => x.digest);
  for (const [i, x] of l.filter(y => !y.digest).entries()) {
    if (i) {
      AI.busy = true;
      aiDraw(true);
      await aiWait(550);
    }
    AI.busy = false;
    AI.doing = '';
    rows.push(aiAdd({ role: 'ai', ...x }));
    aiDraw(true);
    if (x.keep && x.keep.imgs) {
      aiBookKeep(x.keep);
      if (aiInRoom() && !document.hidden)
        setTimeout(() => {
          if (aiInRoom()) aiBookView(x.keep);
        }, 450);
    }
  } // 앨범은 다 만들면 바로 펼쳐 보여 줌
  AI.busy = false;
  AI.doing = '';
  aiDraw(true);
  const st = rows.length ? aiStore(rows) : null;
  if (dig) {
    await st;
    await aiDigest();
  }
}
const aiGeneral = s =>
  /보통|평균|정상|적당|괜찮|왜|이유|언제부터|언제까지|언제쯤|추천|방법|어떻게(?!돼)|어떡|해도|줘도|먹여도|재워도|좋을까|좋아\?|도돼|도되|될까|차이|개월에|개월엔/.test(
    String(s).replace(/\s+/g, ''),
  );
const aiQuestion = t => {
  const s = String(t).replace(/\s+/g, '');
  return !/기록|적어줘|남겨/.test(s) && (aiGeneral(s) || /[?？]$|뭐야|뭘까|알려줘|인가요?$|일까요?$|할까요?$|될까요?$|나요$|는지/.test(s));
};
// 물음인지 → 어떤 물음인지
function aiIntent(text) {
  const s = String(text || '').replace(/\s+/g, '');
  const q = /[?？]|얼마|몇|언제|어때|어땠|알려|보여|정리|요약|뭐야|남았|어떻게돼/.test(s);
  if (
    !/가야|갈까|가볼까|다녀/.test(s) &&
    ((/소아과|소아청소년과|달빛어린이|어린이병원|아동병원/.test(s) &&
      (q || /찾|근처|가까|추천|어디|여는|열었|문연|야간|주말|휴일|후기|동네/.test(s) || s.length <= 8)) ||
      /(?:근처|가까운|주변|동네)(?:에)?(?:있는)?병원/.test(s))
  )
    return 'hosp'; // "소아과 가야 해?"는 목록이 아니라 답을 해 줌
  if (/부모급여|아동수당|신청기한/.test(s)) return 'due';
  if (/특례|버팀목|디딤돌/.test(s)) return 'loan';
  if (/청약|특공|특별공급|분양|신혼희망타운|행복주택|임대주택/.test(s)) return 'home';
  if (/금리|이자/.test(s) || (/적금|대출|예금|주담대/.test(s) && (q || s.length <= 10)))
    return /주담대|주택담보|집살/.test(s)
      ? 'finMort'
      : /전세/.test(s)
        ? 'finRent'
        : /대출/.test(s)
          ? /금리|이자|은행/.test(s)
            ? 'finRent'
            : 'loan'
          : 'fin';
  if (/(?:신혼|부부|결혼|혼인).*(?:혜택|지원|정책)/.test(s)) return 'wed';
  if (/혜택|지원금|첫만남|바우처|장려금/.test(s)) return 'gov';
  if (/(?:기록|패턴).*(?:흥미|재미|재밌|신기|특이|패턴)|(?:흥미|재미|재밌|신기).*(?:기록|패턴)|패턴/.test(s)) return 'insight';
  if (/도움말|뭐할수|무엇을할수|뭘할수|사용법/.test(s)) return 'help';
  // 기록이 아니라 일반적인 육아 질문("보통 몇 번 먹어?", "왜 안 자?")은 숫자 카드 대신 자유 대화로
  if (aiGeneral(s)) return null;
  if (/리포트|주간(?:정리|요약|기록)/.test(s) || (/이번주|일주일|한주/.test(s) && /수유|먹|잤|잠|수면|기저귀|기록|정리|요약|어땠|어때/.test(s)))
    return 'week';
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
function aiWho(text) {
  const s = String(text).replace(/\s+/g, ''),
    l = [
      ...Object.values(S.members || {}).map(m => String((m && m.nickname) || '').replace(/\s+/g, '')),
      '외할머니',
      '외할아버지',
      '친할머니',
      '친할아버지',
      '할머니',
      '할아버지',
      '엄마',
      '아빠',
      '이모',
      '고모',
      '삼촌',
    ]
      .filter(x => x.length >= 2)
      .sort((a, b) => b.length - a.length);
  return l.find(x => new RegExp(x.replace(/[.*+?^${}()|[\]\\]/g, '') + '(?:님)?(?:이|가|께서)?(?:새로)?(?:올린|올렸|찍은|보낸)').test(s)) || '';
}
// ----- 기록 그림과 앨범(PDF): 이 휴대폰에서 그림. 파일은 서버에 남기지 않고, 다시 열면 다시 만듦 -----
const aiLogs = async (from, to) => {
  const { data } = await byBaby(DB.babyLogs.selectByStartedAtGteStartedAtLt3(new Date(from - 12 * 3600e3).toISOString(), new Date(to).toISOString()));
  return devFilter(data) || [];
};
const aiDaysOf = (from, to, max) => {
  const out = [];
  for (let k = dkey(new Date(to - 1)); out.length < max && parseKey(k).getTime() >= from; k = addDays(k, -1)) out.unshift(k);
  return out;
};
async function aiChart(to, n) {
  const end = parseKey(to).getTime() + 864e5,
    birth = S.fam.baby_birth ? parseKey(String(S.fam.baby_birth).slice(0, 10)).getTime() : 0,
    days = aiDaysOf(Math.max(birth, end - n * 864e5), end, n),
    logs = await aiLogs(parseKey(days[0]).getTime(), end),
    B = await GiaReact.book();
  return {
    url: URL.createObjectURL(
      await B.rhythmImage({ title: `${aiBaby().name}의 하루 리듬`, sub: `${fmtDate(days[0])} ~ ${fmtDate(days[days.length - 1])}`, logs, days }),
    ),
  };
}
async function aiInsight() {
  const b = aiBaby();
  AI.doing = '기록을 하나하나 넘겨 보는 중';
  aiDraw();
  let r = null;
  try {
    const x = await DB.rpc.aiInsight({ p_baby: b.id });
    r = x.error ? null : x.data;
  } catch (_) {}
  if (!r) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
  const B = await GiaReact.book(),
    rows = B.facts(r, b.name, Math.floor(Date.now() / 864e5)).map(f => ({ h: '', t: f.t, s: f.s, u: '' }));
  if (rows.length < 2)
    return { body: '아직 기록이 조금 모자라요. 며칠만 더 쌓이면 재미있는 점을 찾아 드릴게요. 🌱', data: { intro: true, card: 'insight' } };
  AI.doing = '그림을 그리는 중';
  aiDraw();
  const to = dkey(new Date()),
    n = 10;
  let c = null;
  try {
    c = await aiChart(to, n);
  } catch (e) {
    console.warn('chart', e);
  }
  return {
    kind: 'stat',
    body: `${b.name} 기록에서 찾은 재미있는 점`,
    data: {
      intro: true,
      card: 'insight',
      title: `🔎 ${b.name} 기록에서 찾은 재미있는 점`,
      ...(c ? { chart: { to, n } } : {}),
      rows,
      note: '남긴 기록만으로 셌어요. 빠진 기록이 있으면 실제와 다를 수 있어요.',
    },
    keep: c ? { chart: c.url } : null,
  };
}
