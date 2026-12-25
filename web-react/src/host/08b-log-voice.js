/* 오늘 탭: 기록 창·말로 기록 */
function logModal(l) {
  const edit = !!l.id,
    k = l.kind,
    K = KINDS[k];
  const defStart = l.started_at || (S.logDate === dkey(new Date()) ? new Date() : new Date(parseKey(S.logDate).getTime() + 12 * 3600e3));
  return logModalR(l, edit, k, K, defStart);
}

// 오늘 탭: 살아 있는 화면(한 번 붙이고 그 뒤로는 '바뀜' 신호만). 탭이 안 보이면 계산 안 함
function renderTodayR() {
  GiaReact.live(document.getElementById('todaySlot'), 'todayTab', { topic: 'today', get: todayModel, isOn: () => S.tab === 'today' }, TODAY_ACT);
}
// 성장 곡선 그리기 값 (growthChartSVG와 같은 계산)
// 기록 입력 시트 (Today.jsx LogForm) — logModal과 같은 칸·저장 규칙
function logModalR(l, edit, k, K, defStart) {
  const feedAll = FEED_ALL.includes(k);
  let vis = null;
  if (!feedAll) {
    const vKey = logVisKey(k),
      def = PARENT_ONLY_KINDS.includes(k) ? 0 : 99;
    vis = { max: l.max_chon ?? LS.get(vKey, def), side: l.vis_side ?? LS.get(vKey + '_side', null) };
  }
  const endInit = ['sleep', 'bath', 'pump'].includes(k)
    ? l.ended_at
      ? toLocalInput(l.ended_at)
      : ''
    : ['breast', 'formula', 'pumped'].includes(k)
      ? l.ended_at
        ? toLocalInput(l.ended_at)
        : logEnd(l)
          ? toLocalInput(logEnd(l))
          : ''
      : '';
  return openReactSheet(
    'logForm',
    {
      key: 'lf' + Date.now(),
      edit,
      kind: k,
      icon: K.icon,
      name: K.name,
      babyName: shortName(),
      feedAll,
      vis,
      visEnv: VIS_ENV,
      diaper: Object.entries(DIAPER),
      start: toLocalInput(defStart),
      end: endInit,
      L: l.left_sec ? String(Math.round(l.left_sec / 60)) : '',
      R: l.right_sec ? String(Math.round(l.right_sec / 60)) : '',
      ml: String(l.amount_ml ?? ''),
      dur: l.started_at && l.ended_at ? String(Math.round((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)) : '',
      dia: l.detail || 'pee',
      val: String(l.value ?? '36.8'),
      det: k === 'solid' ? '' : l.detail || '',
      memo: l.memo || '',
      solid: k === 'solid' ? solidOpen(l) : null,
    },
    {
      who: (mx, sd) => (mx === -1 ? '나만 볼 수 있어요. 다른 가족에게는 보이지 않아요.' : `볼 수 있는 가족: ${whoCanSee(mx, sd).join(', ')}`),
      save: async f => {
        const st = fromLocalInput(f.start);
        if (!okDate(st)) return '시작 시간을 확인해 주세요.';
        if (f.end && !okDate(fromLocalInput(f.end))) return '끝난 시간을 확인해 주세요.';
        if (!(+f.dur >= 0 && +f.dur <= 1440)) f = { ...f, dur: '' };
        if (st.getTime() > Date.now() + 5 * 6e4) return '아직 오지 않은 시간이에요. 시작 시간을 확인해 주세요.';
        const inRange = (v, max) => {
          const n = +v;
          return Number.isFinite(n) && n >= 0 && n <= max;
        };
        if (k === 'breast' && !(inRange(f.L || 0, 600) && inRange(f.R || 0, 600))) return '수유 시간(분)을 확인해 주세요.';
        if (['formula', 'pumped', 'pump'].includes(k) && f.ml && !inRange(f.ml, 2000)) return '양(ml)을 확인해 주세요.';
        if (k === 'temp' && !(+f.val >= 30 && +f.val <= 45)) return '체온을 확인해 주세요. (30~45℃)';
        const row = { kind: k, started_at: st.toISOString(), memo: (f.memo || '').trim() || null };
        if (feedAll) {
          row.max_chon = 99;
          row.vis_side = null;
        } else {
          row.max_chon = f.vis.max_chon;
          row.vis_side = f.vis.vis_side;
          const vKey = logVisKey(k);
          LS.set(vKey, row.max_chon);
          LS.set(vKey + '_side', f.vis.vis_side);
        }
        const hasEnd = ['sleep', 'bath', 'pump', 'breast', 'formula', 'pumped'].includes(k);
        let endISO = hasEnd && f.end ? fromLocalInput(f.end).toISOString() : null;
        if (k === 'breast') {
          row.left_sec = (+f.L || 0) * 60;
          row.right_sec = (+f.R || 0) * 60;
          const sec = row.left_sec + row.right_sec;
          if (!endISO && sec) endISO = new Date(st.getTime() + sec * 1000).toISOString();
        }
        if (['formula', 'pumped'].includes(k) && !endISO && f.dur) endISO = new Date(st.getTime() + +f.dur * 6e4).toISOString();
        row.ended_at = endISO;
        if (['formula', 'pumped', 'pump'].includes(k)) row.amount_ml = f.ml ? +f.ml : null;
        if (k === 'diaper') row.detail = f.dia || 'pee';
        if (k === 'temp') row.value = +f.val;
        if (k === 'med') row.detail = (f.det || '').trim() || null;
        if (k === 'solid') {
          const e = solidSave(row, f, st);
          if (e) return e;
        }
        if (row.ended_at && row.ended_at < row.started_at) return '끝난 시간이 시작 시간보다 빨라요.';
        if (!edit && S.babyId) row.baby_id = S.babyId;
        const { error } = await (edit ? DB.babyLogs.updateById(row, l.id) : DB.babyLogs.insert(row));
        if (error) return error.message;
        closeModal();
        toast(edit ? '수정했어요' : `${K.name} 기록 완료`);
        if (!edit && ['breast', 'formula', 'pumped', 'solid'].includes(k)) wakeByFeed(st.getTime()); // 자는 중이었으면 이때 깬 것으로
        S.logDate = dkey(row.started_at);
        logsChanged();
        return null;
      },
      del: async () => {
        if (!(await ask('이 기록을 삭제할까요?', { ok: '삭제', bad: true }))) return;
        const { error } = await DB.babyLogs.deleteById(l.id);
        if (error) return toast('삭제 실패: ' + error.message);
        closeModal();
        logsChanged();
      },
    },
  );
}

// ===== 말로 기록: 문장을 규칙으로 읽어(src/voicelog.js) 바로 저장. 저장 직후 토스트의 '취소'로 되돌릴 수 있음 =====
// 이 집이 최근에 쓴 수유 기록으로 "120 먹었어"(무엇을?) 같은 말을 읽음: 최근 12번이 모두 분유면 분유, 섞여 있으면 되물음
function voiceOpts() {
  const fs = (S.feeds || []).slice(0, 12),
    bot = [...new Set(fs.filter(l => l.kind === 'formula' || l.kind === 'pumped').map(l => l.kind))],
    all = [...new Set(fs.map(l => l.kind))];
  return {
    now: Date.now(),
    foods: [...SOLID_FOODS, ...LS.get('gia_solid_recent', [])],
    bottle: bot.length === 1 ? bot[0] : null,
    bottleMixed: bot.length > 1,
    feed: all.length === 1 ? all[0] : null,
    solidUnit: LS.get('gia_solid_unit', 'ml'),
    sleeping: !!SL.start,
    babies: (S.babies || [])
      .map(b => ({ id: b.id, names: [b.baby_name, b.baby_first] }))
      .concat(S.babies && S.babies.length ? [] : [{ id: null, names: [S.fam.baby_name, S.fam.baby_first] }]),
  };
}
/* 2단계: 규칙이 못 읽은 말은 ① 배운 규칙(운영 대시보드에서 '규칙에 추가'한 문장 꼴) → ② 이 폰이 기억해 둔 AI의 답 → ③ AI(voice-ai 함수) 차례로.
   AI는 문장을 '표준 문장'으로만 바꿔 주고 기록거리는 언제나 규칙(parseMany)이 만듦 → 양·시간 검사가 똑같이 적용됨.
   AI에는 이름·번호를 지운 글만 보냄. 빠진 정보를 되묻는 말, 일부러 기록하지 않는 말(안 한 일·질문 등)은 AI를 부르지 않음(aiWorth). */
const VX = { rules: null, ai: null, upd: null, at: 0, res: new Map(), ticked: new Set(), last: null, limit: false };
function voiceNames() {
  const out = [S.fam && S.fam.baby_name, S.fam && S.fam.baby_first];
  for (const b of S.babies || []) out.push(b.baby_name, b.baby_first, b.name);
  for (const m of Object.values(S.members || {})) out.push(m && m.nickname, m && m.real_name);
  return out.filter(
    x =>
      x &&
      String(x).trim().length >= 2 &&
      !/^(?:엄마|아빠|아기|애기|할머니|할아버지|외할머니|외할아버지|이모|고모|삼촌|가족)$/.test(String(x).trim()),
  ); // 호칭은 이름이 아님
}
function voiceRulesLoad() {
  // 배운 규칙 받아 두기 (시트를 열 때, 10분에 한 번)
  if (!VX.rules) {
    const c = LS.get('gia_vl_rules', null);
    VX.rules = new Map((c && c.r) || []);
    if (c) {
      VX.ai = c.ai !== false;
      VX.upd = c.upd || null;
    }
  }
  if (Date.now() - VX.at < 600e3) return;
  VX.at = Date.now();
  try {
    DB.rpc.voiceRules().then(
      ({ data, error }) => {
        if (error || !data || !Array.isArray(data.rules)) return;
        VX.rules = new Map(data.rules.map(x => [x.t, x.c]));
        VX.ai = data.ai !== false;
        VX.upd = data.upd || null;
        LS.set('gia_vl_rules', { r: [...VX.rules], ai: VX.ai, upd: VX.upd });
      },
      () => {},
    );
  } catch (_) {}
}
// 예전 앱 빌드(음성 인식이 안 들어 있음)에서 '말로 기록'을 열었고, 스토어에 새 버전이 올라가 있으면(운영 대시보드에서 켬) → "업데이트가 필요해요" + 스토어로
const VL_STORE = { android: /^https:\/\/play\.google\.com\//, ios: /^https:\/\/apps\.apple\.com\// };
function voiceUpdate() {
  try {
    const C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform() || (C.Plugins && C.Plugins.SpeechRecognition)) return null; // speech.js 와 같은 기준
    const pf = C.getPlatform && C.getPlatform(),
      url = VX.upd && VX.upd[pf];
    return url && VL_STORE[pf] && VL_STORE[pf].test(url) ? { url, pf } : null;
  } catch (_) {
    return null;
  }
}
function voiceGoUpdate() {
  const u = voiceUpdate();
  if (!u) return;
  try {
    window.open(u.url, '_blank');
  } catch (_) {
    try {
      location.href = u.url;
    } catch (_) {}
  }
}
const voiceAiOn = () => VX.ai !== false && !VX.limit && navigator.onLine !== false && Date.now() - LS.get('gia_vl_aioff', 0) > 600e3; // 서버가 'AI 꺼짐·키 없음'이라고 답하면 10분 동안은 부르지 않음
const vxMem = () => LS.get('gia_vl_ai', {}); // 이 폰이 기억해 둔 AI의 답: 문장 꼴 → { c: 표준 문장(칸), sure, n: 기록 아님, a: 되물을 말, t }
function vxMemSet(key, v) {
  const c = vxMem();
  if (v) c[key] = { ...v, t: Date.now() };
  else delete c[key];
  const ks = Object.keys(c);
  if (ks.length > 150)
    ks.sort((a, b) => (c[a].t || 0) - (c[b].t || 0))
      .slice(0, ks.length - 150)
      .forEach(k => {
        delete c[k];
      });
  LS.set('gia_vl_ai', c);
}
function voiceTick(src, tpl) {
  try {
    DB.rpc.voiceTick({ p_src: src, p_tpl: tpl || null }).then(
      () => {},
      () => {},
    );
  } catch (_) {}
}
// 수상한 값은 바로 저장하지 않고 확인받음(confirm): 양 없는 분유 · 평소와 크게 다른 양 · 드문 체온 · 오전/오후를 추측한 시간. 아기가 둘 이상이면 누구 기록인지(who)도 알려줌
function voiceCheck(r) {
  if (!r || !r.items || !r.items.length || r.fails.length) return r;
  const bid = r.babyId || S.babyId || null,
    why = [],
    bs = S.babies || [];
  if (bs.length > 1) {
    const b = bs.find(x => x.id === bid);
    if (b) r.who = b.baby_first || b.baby_name || null;
  }
  for (const it of r.items) {
    if (it.type === 'log' && (it.kind === 'formula' || it.kind === 'pumped')) {
      if (it.ml == null) why.push('먹은 양 없이 기록해요.');
      else {
        const xs = (S.feeds || [])
            .filter(l => (l.kind === 'formula' || l.kind === 'pumped') && l.amount_ml > 0 && (!bid || !l.baby_id || l.baby_id === bid))
            .sort((a, b) => (a.started_at < b.started_at ? 1 : -1))
            .slice(0, 9)
            .map(l => +l.amount_ml)
            .sort((a, b) => a - b),
          med = xs.length >= 3 ? xs[xs.length >> 1] : null;
        if (med ? it.ml < med * 0.5 || it.ml > med * 2 : it.ml < 10 || it.ml > 350)
          why.push(med ? `평소(${med}ml쯤)와 많이 달라요.` : `${it.ml}ml가 맞는지 봐 주세요.`);
      }
    }
    if (it.type === 'log' && it.kind === 'temp' && (it.val < 35.5 || it.val >= 40)) why.push(`체온 ${it.val}도가 맞는지 봐 주세요.`);
  }
  if (r.guess) why.push(`읽은 시간: ${r.items[0].when}.`);
  if (why.length && !r.confirm) {
    r.confirm = true;
    r.why = why[0];
  }
  return r;
}
function voiceParse(text) {
  const V = GiaReact.voice,
    o = voiceOpts(),
    r = V.parseVoice(text, o),
    raw = String(text || '').trim();
  r.src = 'rule';
  if (!raw || (r.items.length && !r.fails.length) || !V.maskText) return voiceCheck(r);
  const masked = V.maskText(raw, voiceNames()),
    T = V.tplOf(masked);
  const via = (sentences, src, more) => {
    const x = V.parseMany(sentences, o);
    return x.items.length && !x.fails.length ? voiceCheck({ ...x, text: r.text, babyId: r.babyId || x.babyId, src, tpl: T.key, ...more }) : null;
  };
  const stay = (src, more) => ({ ...r, src, tpl: T.key, noAi: true, ...more });
  // ① 배운 규칙
  const rule = VX.rules && VX.rules.get(T.key);
  if (rule) {
    if (!rule.length) return stay('learned');
    const x = via(V.fillCanon(rule, T.nums), 'learned');
    if (x) return x;
  }
  // ② 방금 AI가 답한 것
  const hit = VX.res.get(raw);
  if (hit) {
    if (hit.sentences && hit.sentences.length) {
      const x = via(hit.sentences, 'ai', { caseId: hit.id, confirm: !(hit.sure && V.numbersKept(raw, hit.sentences)) });
      return x || stay('ai', { caseId: hit.id });
    }
    return hit.ask ? stay('ai', { fails: [hit.ask], asked: true, caseId: hit.id }) : stay('ai', { caseId: hit.id });
  }
  // ③ 이 폰이 기억해 둔 답 (같은 꼴의 말을 전에 AI가 읽었음)
  const mem = vxMem()[T.key];
  if (mem) {
    if (mem.c) {
      const x = via(V.fillCanon(mem.c, T.nums), 'cache', { confirm: !mem.sure });
      if (x) return x;
    } else if (mem.a) return stay('cache', { fails: [mem.a], asked: true });
    else if (mem.n) return stay('cache');
  }
  r.tpl = T.key;
  r.masked = masked;
  r.aiOk = voiceAiOn() && V.aiWorth(r);
  return r;
}
// 다 말한(쓴) 문장 하나를 마무리: 규칙이 못 읽었고 AI가 볼 만하면 AI를 부름(true를 돌려주면 화면을 다시 그림). 아니면 '되물음/못 읽음'으로 셈
async function voiceFinal(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;
  const r = voiceParse(raw);
  if (r.items.length && !r.fails.length) return false;
  if (!r.aiOk) {
    if (!VX.ticked.has(raw) && r.src !== 'ai') {
      VX.ticked.add(raw);
      voiceTick(r.src !== 'rule' ? r.src : GiaReact.voice.failCode(r.fails[0] || '') === 'what' ? 'none' : 'ask', r.src === 'learned' ? r.tpl : null);
    }
    return false;
  }
  if (voiceFinal.busy) return false;
  voiceFinal.busy = true;
  try {
    const res = await Promise.race([
      DB.rpc.voiceAi({ text: r.masked }),
      new Promise(ok => setTimeout(() => ok({ error: new Error('timeout') }), 15000)),
    ]);
    const d = res && !res.error ? res.data : null;
    if (!d || d.off || !Array.isArray(d.sentences)) {
      const why = (d && d.off) || 'error';
      VX.res.set(raw, { off: why });
      if (why === 'nokey' || why === 'disabled') {
        VX.ai = false;
        LS.set('gia_vl_aioff', Date.now());
      } else if (/limit/.test(why)) VX.limit = true;
      voiceTick('off');
      return true;
    }
    VX.res.set(raw, d);
    voiceTick('ai');
    if (d.sentences.length) {
      VX.last = { id: d.id, text: raw, tpl: r.tpl };
      if (d.canon) vxMemSet(r.tpl, { c: d.canon, sure: !!d.sure && GiaReact.voice.numbersKept(raw, d.sentences) });
    } // 같은 꼴이면 다음엔 AI를 부르지 않음
    else if (d.ask) vxMemSet(r.tpl, { a: d.ask });
    else vxMemSet(r.tpl, { n: 1 });
    return true;
  } catch (_) {
    VX.res.set(raw, { off: 'error' });
    return true;
  } finally {
    voiceFinal.busy = false;
  }
}
function voiceFeedback(id, outcome, recorded) {
  if (!id) return;
  try {
    DB.rpc.voiceAiFeedback({ p_id: id, p_outcome: outcome, p_recorded: recorded || null }).then(
      () => {},
      () => {},
    );
  } catch (_) {}
}
function uuid4() {
  try {
    return crypto.randomUUID();
  } catch (_) {}
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function openVoiceLog(opt) {
  if (!(isParent() || isGod())) return;
  VX.res = new Map();
  VX.ticked = new Set();
  VX.last = null;
  VX.dupAsk = null;
  voiceRulesLoad();
  return openReactSheet(
    'voiceLog',
    {
      key: 'vl' + Date.now(),
      autoMs: 1600,
      mic: !!(opt && opt.mic === true),
      touch: !(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches),
      examples: [
        '분유 120 먹었어',
        '방금 응가했어',
        '30분 전에 쉬했어',
        '왼쪽 10분 오른쪽 15분 먹였어',
        '2시간 잤어',
        '체온 37.5도',
        '응가했어 변이 좀 묽어',
      ],
    },
    {
      parse: t => voiceParse(t),
      parseAlts: a => GiaReact.voice.parseBest(a, voiceOpts()),
      save: async t => {
        // 나모 방에서 연 창이면 결과를 그 방에 카드로 남김
        if (!(S.tab === 'chat' && S.chatView === 'room' && S.room === 'ai')) return voiceSave(t);
        const r = await voiceSave(t, { card: true });
        if (!r || typeof r === 'string') return r;
        closeModal();
        aiVoiceDone(t, r);
        return null;
      },
      final: t => voiceFinal(t),
      update: () => voiceUpdate(),
      goUpdate: () => voiceGoUpdate(),
    },
  );
}
// opt.card: 나모 방에서 부름 → 토스트 대신 결과(무엇을 기록했는지 + 되돌리는 함수)를 돌려줌
async function voiceSave(text, opt) {
  const card = !!(opt && opt.card);
  if (voiceSave.busy) return '저장하고 있어요.';
  const r = voiceParse(text);
  if (r.fails.length) return r.fails[0];
  if (!r.items.length) return '무엇을 기록할지 말해 주세요.';
  const other = r.babyId && r.babyId !== S.babyId && S.babies.some(b => b.id === r.babyId) ? S.babies.find(b => b.id === r.babyId) : null;
  const bid = other ? other.id : S.babyId || null,
    iso = ms => new Date(ms).toISOString();
  const vis = k => {
    if (FEED_ALL.includes(k)) return { max_chon: 99, vis_side: null };
    const vKey = logVisKey(k),
      mx = LS.get(vKey, PARENT_ONLY_KINDS.includes(k) ? 0 : 99);
    return { max_chon: mx, vis_side: mx === 0 || mx === -1 ? null : LS.get(vKey + '_side', null) || null };
  };
  const rows = [];
  let growth = null,
    slStart = null,
    slEnd = null;
  for (const it of r.items) {
    if (it.type === 'growth') {
      growth = it;
      continue;
    }
    if (it.type === 'sleepStart') {
      if (SL.start && !slEnd) return '수면 타이머가 이미 켜져 있어요. 깼으면 "방금 깼어"라고 말해 주세요.';
      slStart = it;
      continue;
    } // "깨서 … 다시 잤어": 끝내고 새로 시작
    if (it.type === 'sleepEnd') {
      if (!SL.start) return '수면 타이머가 꺼져 있어요. "2시간 잤어"처럼 얼마나 잤는지 말해 주세요.';
      if (SL.fam && SL.fam !== ACTIVE_FAM) return '이 수면 타이머는 다른 스페이스에서 시작했어요.';
      if (it.start <= SL.start) return '깬 시간이 잠든 시간보다 빨라요.';
      slEnd = it;
      continue;
    }
    const k = it.kind,
      row = { id: uuid4(), kind: k, started_at: iso(it.start), ended_at: it.end ? iso(it.end) : null, memo: it.memo || null, ...vis(k) };
    if (bid) row.baby_id = bid;
    if (k === 'breast') {
      row.left_sec = it.L * 60;
      row.right_sec = it.R * 60;
      row.detail = it.last || null;
    }
    if (['formula', 'pumped', 'pump'].includes(k)) row.amount_ml = it.ml ?? null;
    if (k === 'diaper') row.detail = it.dia;
    if (k === 'temp') row.value = it.val;
    if (k === 'med') row.detail = it.det || null;
    if (k === 'solid') {
      row.detail = JSON.stringify({ f: it.foods, u: it.unit, ...(it.react ? { r: it.react } : {}) });
      row.amount_ml = it.ml ?? null;
      if (it.foods.length) LS.set('gia_solid_recent', [...new Set([...it.foods, ...LS.get('gia_solid_recent', [])])].slice(0, 10));
    }
    rows.push(row);
  }
  // 방금(2분 안) 똑같은 기록을 했으면 한 번 물어봄 (저장됐는지 몰라 다시 말한 경우)
  const sig = JSON.stringify([
    bid,
    r.items.map(it => [
      it.type,
      it.kind,
      it.ml ?? null,
      it.val ?? null,
      it.dia ?? null,
      it.L ?? null,
      it.R ?? null,
      it.w ?? null,
      it.h ?? null,
      it.memo ?? null,
    ]),
  ]);
  if (VX.dup && VX.dup.sig === sig && Date.now() - VX.dup.at < 120e3 && VX.dupAsk !== sig) {
    VX.dupAsk = sig;
    return card
      ? '방금 같은 기록을 했어요. 한 번 더 기록하려면 같은 말을 다시 보내 주세요.'
      : '방금 같은 기록을 했어요. 한 번 더 기록하려면 ‘기록하기’를 눌러 주세요.';
  }
  const undo = [],
    prevSL = SL;
  let gErr = null;
  voiceSave.busy = true;
  try {
    const slRow = slEnd ? SL.row : null;
    if (slEnd && slRow) {
      const { error } = await DB.babyLogs.endSleep(slRow, { ended_at: iso(slEnd.start), ...(slEnd.memo ? { memo: slEnd.memo } : {}) });
      if (error) return '저장 실패: ' + error.message;
      undo.push(() => DB.babyLogs.updateById({ ended_at: null }, slRow));
    } else if (slEnd)
      rows.push({
        id: uuid4(),
        kind: 'sleep',
        max_chon: LS.get('jia_log_vis', 99),
        started_at: iso(SL.start),
        ended_at: iso(slEnd.start),
        memo: slEnd.memo || null,
        ...(timerBaby(SL) ? { baby_id: timerBaby(SL) } : {}),
      });
    if (rows.length) {
      const { error } = await DB.babyLogs.insert(rows);
      if (error) return '저장 실패: ' + error.message;
      undo.push(async () => {
        for (const x of rows) await DB.babyLogs.deleteById(x.id);
      });
    }
    if (slEnd) {
      SL = { start: null };
      LS.set('jia_sleep', SL);
      undo.push(() => {
        SL = prevSL;
        LS.set('jia_sleep', SL);
      });
    }
    if (slStart) {
      SL = { start: slStart.start, baby: bid, fam: ACTIVE_FAM };
      LS.set('jia_sleep', SL);
      undo.push(() => {
        SL = { start: null };
        LS.set('jia_sleep', SL);
      });
      const sid = await sleepRowStart(SL);
      if (sid) undo.push(() => DB.babyLogs.deleteById(sid));
    }
    if (growth) {
      const old = other ? null : (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === growth.day),
        patch = {};
      if (growth.w != null) patch.weight_kg = growth.w;
      if (growth.h != null) patch.height_cm = growth.h;
      if (growth.memo) patch.memo = growth.memo;
      if (old) {
        const { error } = await DB.babyGrowth.updateById(patch, old.id);
        gErr = error;
        if (!error)
          undo.push(() =>
            DB.babyGrowth.updateById(
              { weight_kg: old.weight_kg, height_cm: old.height_cm, ...(growth.memo ? { memo: old.memo ?? null } : {}) },
              old.id,
            ),
          );
      } else {
        const g = {
          id: uuid4(),
          measured_on: growth.day,
          weight_kg: growth.w,
          height_cm: growth.h,
          ...(growth.memo ? { memo: growth.memo } : {}),
          ...(bid ? { baby_id: bid } : {}),
        };
        const { error } = await DB.babyGrowth.insert(g);
        gErr = error;
        if (!error) undo.push(() => DB.babyGrowth.deleteById(g.id));
      }
      if (gErr && !undo.length) return '저장 실패: ' + gErr.message;
    }
  } catch (e) {
    return '저장 실패: ' + ((e && e.message) || e);
  } finally {
    voiceSave.busy = false;
  }
  VX.dup = { sig, at: Date.now() };
  VX.dupAsk = null;
  if (!card) closeModal();
  renderTimers();
  const done = r.items.filter(it => !(it.type === 'growth' && gErr)),
    whens = [...new Set(done.map(it => it.when))];
  // 어느 단계에서 읽었는지 셈 + AI가 읽은 문장이면 결과(그대로/확인 후/고쳐서 저장)와 무엇으로 기록됐는지 남김
  const recd = done
      .map(it => `${it.icon} ${it.label} · ${it.when}`)
      .join(', ')
      .slice(0, 300),
    raw = String(text || '').trim(),
    aiCase = r.src === 'ai' ? r.caseId : null,
    was = VX.last;
  if (r.src !== 'ai') voiceTick(r.src, r.src === 'learned' ? r.tpl : null);
  if (aiCase) voiceFeedback(aiCase, r.confirm ? 'confirmed' : 'saved', recd);
  else if (was && was.text !== raw) {
    voiceFeedback(was.id, 'edited', recd);
    vxMemSet(was.tpl, null);
  } // AI가 읽은 걸 고쳐서 저장 → 그 답은 잊음
  VX.last = null;
  const undoAll = async () => {
    VX.dup = null;
    try {
      for (const u of undo.reverse()) await u();
      if (!card) toast('기록을 취소했어요');
    } catch (e) {
      if (card) throw e;
      toast('취소하지 못했어요: ' + ((e && e.message) || e));
    }
    if (aiCase) {
      voiceFeedback(aiCase, 'undone');
      const m0 = vxMem()[r.tpl];
      if (m0 && m0.c) vxMemSet(r.tpl, { ...m0, sure: false });
    } else if (r.src === 'cache') {
      const m0 = vxMem()[r.tpl];
      if (m0 && m0.c) vxMemSet(r.tpl, { ...m0, sure: false });
    } // 취소했으면 다음엔 바로 저장하지 않고 확인받음
    renderTimers();
    logsChanged();
    if (growth) loadGrowth();
  };
  const doneLabel = `${other ? (other.baby_first || other.baby_name) + ' · ' : ''}${done.map(it => `${it.icon} ${it.label}`).join(', ')}`;
  if (!card) toast(`${doneLabel}${whens.length === 1 ? ' · ' + whens[0] : ''} 기록했어요`, 7000, { label: '취소', fn: undoAll });
  if (gErr) toast('키·몸무게 저장 실패: ' + gErr.message, 4000);
  if (rows.length && !other) S.logDate = dkey(rows[0].started_at);
  logsChanged();
  if (growth) loadGrowth();
  if (card) {
    const fd = done.filter(it => it.type === 'log' && FEED.includes(it.kind)).sort((a, b) => b.start - a.start)[0];
    return {
      ok: true,
      label: doneLabel,
      icon: (done[0] && done[0].icon) || '📝',
      undo: undoAll,
      sub: [whens.length === 1 ? whens[0] : '', fd ? `다음 수유는 ${fmtTime(new Date(fd.start + intervalMin() * 6e4).toISOString())}쯤` : '']
        .filter(Boolean)
        .join(' · '),
    };
  }
  return null;
}
