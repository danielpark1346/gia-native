/* 말로 기록 5: 문장 전체 읽기 (밖에서 쓰는 함수는 여기서 내보냄) */
import { F, FOODS0, HOUR, ICON, MIN, normalize } from './voice/words.js';
import { dayLabel, takeDur, takeTime, whenLabel } from './voice/when.js';
import {
  CAUS_RX,
  COND_RX,
  DEL_RX,
  DONE_RX,
  EVT_RX,
  FIX_RX,
  FUT_RX,
  HABIT_RX,
  HORT_RX,
  MARK,
  MERGE,
  NOTE_CMD,
  OTHERS_RX,
  Q_RX,
  SELF_RX,
  STOP_RX,
  TIME_TAIL,
  UNSURE_RX,
  WAKE_RX,
  WANT_ALL,
  WANT_RX,
  fixNumber,
  isFeel,
} from './voice/signs.js';
import { amounts, findKinds, parseOne, splitTail } from './voice/what.js';
export { normalize } from './voice/words.js';
export { dayKey, whenLabel } from './voice/when.js';
export { isFeel } from './voice/signs.js';
// 말한 문장 → { items: [기록거리], fails: [이유], babyId, text, noteOffer(메모로 남길 수 있는 글), skipped(빼고 기록한 부분의 이유) }
export function parseVoice(text, opts = {}) {
  const ctx = {},
    out = parseCore(text, opts, ctx);
  if (!out.items.length && out.fails.length && out.fails.every(f => f === F.what) && ctx.body) symptom(out, ctx.body, opts.now ?? Date.now());
  if (out.items.length && !out.fails.length) {
    // 오전·오후를 말하지 않아 한참 전 시간으로 읽은 것 → 화면이 바로 저장하지 않고 확인받음
    const now = opts.now ?? Date.now(),
      n = fixNumber(normalize(String(text || '')));
    if (
      /\d{1,2}\s*시(?!간)/.test(n) &&
      !/오전|오후|새벽|아침|점심|저녁|밤|낮|어제|어저께|그저께|그제|자정|정오|\d\s*일|요일/.test(n) &&
      out.items.some(i => i.type !== 'growth' && i.start < now - 8 * HOUR)
    )
      out.guess = true;
  }
  if (!out.items.length && out.fails.includes(F.tempNum) && !out.noteOffer) out.noteOffer = out.text.slice(0, 2000); // "열이 좀 있어": 온도를 묻되, 체온계가 없으면 메모로 남길 수 있게
  return out;
}
/* 아픈 증상·보챔처럼 급할 때 하는 말 → 묻지 않고 메모·일기로 ("토했어", "30분 전에 게워냈어", "콧물 나"). 다른 사람 이야기·안 한 일·질문·확실하지 않은 말은 아님 */
const SYM_RX = new RegExp(
  '(?:^|[^가-힣])(?:' +
    [
      '토(?:\\s*했|함|하[고네는더]|해(?:서|요|\\s|$)|를)',
      '게(?:워|웠|움|우고)',
      '구토',
      '역류',
      '분수토',
      '사레',
      '콧물',
      '코피',
      '코(?:가|를)?\\s*(?:꽉\\s*|좀\\s*|많이\\s*)?(?:막|훌쩍|골[았아])',
      '재채기',
      '기침',
      '콜록',
      '가래(?!떡)',
      '쌕쌕',
      '그렁그렁',
      '발진',
      '두드러기',
      '땀띠',
      '아토피',
      '습진',
      '태열',
      '열꽃',
      '진물',
      '물집',
      '뾰루지',
      '좁쌀',
      '눈곱',
      '충혈',
      '상처',
      '딸꾹질',
      '방[귀구]',
      '배앓이',
      '변비',
      '경련',
      '경기(?:를|\\s*했|\\s*일으)',
      '오한',
      '식은땀',
      '보채',
      '보챘',
      '보챔',
      '칭얼',
      '찡찡',
      '울(?:어(?:요|서|\\s|$)|었|고\\s|음|기만|다가)',
      '자지러',
      '짜증',
      '축\\s*(?:처|늘어)',
      '늘어져',
      '기운\\s*(?:이\\s*)?없',
      '힘\\s*(?:이\\s*)?없',
      '빨(?:갛|개|갰|간\\s*(?:점|반점|게))',
      '붉',
      '부었',
      '부어(?:올|서)',
      '긁',
      '멍(?:이)?\\s*(?:들|생)',
      '아프(?!리)',
      '아파(?!트)',
      '아픈',
      '넘어[졌져지]',
      '부딪',
      '부딛',
      '다쳤',
      '다침',
      '데였',
      '떨어졌',
      '굴러',
      '이앓이',
      '이가?\\s*나[려느]',
    ].join('|') +
    ')',
);
const EVT_NOTE =
  /예방\s*접종|접종\s*(?:했|하고|맞)|주사\s*(?:를\s*)?맞|병원\s*(?:에\s*)?(?:다녀|갔다|가서|갔어|진료)|소아과|영유아\s*검진|검진\s*(?:받|했|다녀)|진료\s*(?:받|봤)|뒤집(?:었|기\s*(?:성공|했))|되집|배밀이|(?:혼자\s*)?앉았|기었|기어\s*(?:다녔|갔)|잡고\s*(?:섰|일어)|혼자\s*섰|걸음마|걸었|옹알이|첫\s*(?:니|이|걸음|뒤집|말)|산책|외출\s*(?:했|하고|다녀)|터미\s*타임|손톱|발톱|머리\s*(?:를\s*)?(?:잘랐|깎|밀었)|처음으로|처음\s*(?:했|봤|먹|웃|앉|섰)/;
const SYM_NEG = /(?:^|\s)(?:안|못)\s|(?:지|질|진)\s*(?:는|도)?\s*(?:않|안|못)|없어(?:졌|요?$|요?\s)|없음|없네/,
  SYM_KEEP = /(?:기운|힘)\s*(?:이\s*)?없/;
const SYM_WHO =
  /^\s*(?:우리\s*)?(?:나|난|내가|제가|저|전|엄마|아빠|외?할머니|외?할아버지|할미|할비|이모님?|고모|삼촌|남편|아내|와이프|언니|오빠|형|누나|동생|선생님|강아지|고양이|친구)(?:가|이|는|은|도|한테|께서)?\s/;
const SYM_SHOP = /분유|기저귀\s*(?:가|도|는)?\s*(?:다\s*)?떨어|물티슈|샀|주문|예약|배달|성적|주가|가격|온도|날씨/;
function symptom(out, body, now) {
  const s = normalize(body).trim();
  if (!(SYM_RX.test(s) || EVT_NOTE.test(s)) || SYM_WHO.test(out.text) || SYM_SHOP.test(s)) return;
  const stop = f => {
    out.fails = [f];
  };
  if (Q_RX.test(s) || /\?\s*$/.test(out.text)) return stop(F.question);
  if (UNSURE_RX.test(s) || WANT_RX.test(s)) return;
  if (SYM_NEG.test(s.replace(SYM_KEEP, ' '))) return stop(F.neg);
  if (FUT_RX.test(s) || /(?:하|나|지|프)면(?=\s|$)/.test(s)) return;
  const T = takeTime(s, now),
    bad = T.future
      ? F.future
      : T.ask === 'ampm'
        ? F.ampm
        : T.ask === 'future'
          ? F.notYet
          : T.ask === 'many'
            ? F.one
            : T.dayOnly
              ? F.dayOnly
              : T.vague
                ? F.vague
                : null;
  if (bad) return stop(bad);
  const start = T.t ?? T.t2 ?? now;
  if (start > now + 5 * MIN) return stop(F.notYet);
  const memo = (T.t != null || T.t2 != null || T.nowWord ? T.rest : body)
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.]+|[\s,.!~]+$/g, '')
    .slice(0, 2000);
  if (memo.length < 2) return;
  out.fails = [];
  out.noteOffer = null;
  out.items = [
    {
      type: 'log',
      kind: 'note',
      icon: ICON.note,
      start,
      end: null,
      memo,
      label: '메모·일기',
      when: T.t != null || T.t2 != null ? whenLabel(start, now) : '지금',
    },
  ];
}
function parseCore(text, opts, ctx) {
  const now = opts.now ?? Date.now(),
    raw = String(text || '').trim();
  const foods = [...new Set([...(opts.foods || []), ...FOODS0].map(x => String(x).toLowerCase()))].sort((a, b) => b.length - a.length);
  const out = { items: [], fails: [], babyId: null, text: raw, noteOffer: null };
  if (!raw) return out;
  const stop = why => {
    out.items = [];
    out.fails = [why];
    return out;
  };
  let body = raw.replace(/^\s*(?:음+|어+|아+|저기|있잖아|그러니까|그니까)[\s,]+/, '');
  // "지아야 …", "우리 서준이는 …" 떼기 — 다른 아기 이름이면 그 아기로
  const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    allNames = [];
  for (const b of opts.babies || []) for (const n of [...new Set((b.names || []).filter(Boolean))]) allNames.push({ id: b.id, n });
  allNames.sort((x, y) => y.n.length - x.n.length);
  const SUF = '(?:아|야|이는|이가|이도|이한테|이에게|이랑|이|는|가|도|한테|에게|랑|하고|와|과|,)?';
  // "서준이 메모 …"처럼 메모 앞에 붙은 이름만 먼저 뗌
  for (const { id, n } of allNames) {
    const m = body.match(new RegExp(`^\\s*(?:우리\\s*)?${esc(n)}${SUF}\\s+(?=메모|일기|${MARK})`));
    if (m && !out.babyId) {
      out.babyId = id;
      body = body.slice(m[0].length);
    }
  }
  // 메모·일기: "메모 …", "… 라고 메모해 줘"
  let note = body.match(/^\s*(?:메모|일기)(?:해\s*줘|해줘|해|로|는|장에?)?(?:\s*[:：,]\s*|\s+)([\s\S]+)$/);
  if (!note) {
    note = body.match(
      /^([\s\S]+?)\s*(?:메모|일기)(?:로|에|장에)?\s*(?:해\s*줘|해줘|해\s*주세요|남겨\s*줘|적어\s*줘|써\s*줘|저장해\s*줘|기록해\s*줘|해|남겨)[\s.!]*$/,
    );
    if (note) note[1] = note[1].replace(/\s*이?라고$/, '').replace(/([다요야어음함])고$/, '$1');
  }
  if (note && note[1].trim()) {
    out.items.push({
      type: 'log',
      kind: 'note',
      icon: ICON.note,
      start: now,
      end: null,
      memo: note[1].trim().slice(0, 2000),
      label: '메모·일기',
      when: '지금',
    });
    return out;
  }
  // 특이사항: "분유 120 먹었어, 특이사항 조금 토했어" → 그 기록의 특이사항 칸. "…라고 특이사항에 적어 줘"도 됨. 붙일 기록이 없으면 메모·일기로
  let extra = null;
  const mk = body.match(new RegExp(`^([\\s\\S]*?)${MARK}\\s*(?:으로는?|로는?|에는?|은|는|엔|란에|칸에)?\\s*[:：,]?\\s*([\\s\\S]*)$`));
  if (mk) {
    const unq = x =>
      x
        .replace(/\s*이?라고\s*$/, '')
        .replace(/([다요야어음함])고\s*$/, '$1')
        .trim();
    let pre = mk[1],
      post = unq(
        mk[2]
          .replace(new RegExp(`^\\s*${NOTE_CMD}\\s*[,.:：]?\\s*`), '')
          .replace(new RegExp(`\\s*${NOTE_CMD}[\\s.!]*$`), '')
          .replace(/[\s.!]+$/, ''),
      );
    if (!post) {
      // "… 조금 토했다고 특이사항에 적어 줘": 특이사항 글이 앞에 있음 → 마지막 문장을 특이사항으로
      const p2 = unq(pre);
      let cut = -1;
      const rx = /[어아여요다음함죠네지]\s+(?=\S)/g;
      let m;
      while ((m = rx.exec(p2))) cut = m.index + 1;
      if (cut < 0 && findKinds(normalize(p2), foods).length) return stop(F.noteWhere);
      post = (cut < 0 ? p2 : p2.slice(cut)).trim();
      pre = cut < 0 ? '' : p2.slice(0, cut);
    }
    if (/^(?:딱히\s*|별\s*다른\s*|별거\s*|별로\s*)?(?:없어요?|없음|없다|없습니다)$/.test(post))
      post = ''; // "특이사항 없음"은 남길 게 없음
    else if (!post) return stop(F.noteWhat);
    extra = post.slice(0, 2000) || null;
    body = pre.replace(/[\s,.]+$/, '').replace(/\s*(?:그리고|이랑|하고)\s*$/, '');
    if (!body.trim() || allNames.some(x => new RegExp(`^\\s*(?:우리\\s*)?${esc(x.n)}${SUF}\\s*$`).test(body))) {
      for (const { id, n } of allNames) if (!out.babyId && new RegExp(`^\\s*(?:우리\\s*)?${esc(n)}${SUF}\\s*$`).test(body)) out.babyId = id;
      if (!extra) return stop(F.what);
      out.items.push({ type: 'log', kind: 'note', icon: ICON.note, start: now, end: null, memo: extra, label: '메모·일기', when: '지금' });
      return out;
    }
  }
  const seen = new Set(out.babyId ? [out.babyId] : []);
  for (const { id, n } of allNames) {
    const rx = new RegExp(`(^|[^가-힣])(?:우리\\s*)?${esc(n)}${SUF}(?=\\s|,|$)\\s*,?\\s*`),
      m = body.match(rx);
    if (m) {
      seen.add(id);
      body = body.replace(rx, '$1 ');
    }
  }
  if (seen.size > 1) return stop(F.baby1);
  if (seen.size === 1) out.babyId = [...seen][0];
  if (
    (opts.babies || []).length > 1 &&
    !out.babyId &&
    /(?:^|[^가-힣])(?:첫째|둘째|셋째|막내|큰\s*애|작은\s*애|쌍둥이|둘\s*다\s*(?=분유|모유|수유))/.test(body)
  )
    return stop(F.babyName);
  body = body
    .replace(/^\s*(?:우리\s*)?(?:아기|애기|아가|애|얘)(?:가|는|도)?(?=\s|,)\s*,?\s*/, '')
    .replace(/^\s*(?:엄마|아빠|외?할머니|외?할아버지|친할머니|친할아버지|이모님?|고모|삼촌|선생님)(?:가|이|께서)\s+/, '');
  ctx.body = body;
  let s = fixNumber(normalize(body));
  s = s.replace(/(\d\s*(?:분|시간))\s*(?:밖에|도)\s*(?:안|못)\s+(?=잤|자고|잠)/g, '$1 '); // "30분밖에 안 잤어"는 잔 것
  if (!s) return stop(F.what);
  s = s
    .replace(/(?:^|\s)(?:기록|저장|입력|추가|등록)\s*(?:해\s*줘요?|해\s*주세요|해줘|해|좀)?\s*$/, ' ')
    .replace(/^\s*(?:기록|저장|입력|추가)\s*(?:해\s*줘|해줘|해)\s+/, ' ')
    .replace(/\s+(?:해\s*줘|해\s*주세요|해줘)\s*$/, ' ')
    .trim();
  if (!s) return stop(F.what);
  // 기록하면 안 되는 말인지 (지우기·질문·확실하지 않음·고쳐 말함·평소 이야기·조건·권유). 덧붙인 말(특이사항)은 빼고 기록 부분만 봄
  const guard = g =>
    DEL_RX.test(g)
      ? F.del
      : Q_RX.test(g)
        ? F.question
        : UNSURE_RX.test(g)
          ? F.unsure
          : FIX_RX.test(g)
            ? F.fix
            : HABIT_RX.test(g)
              ? F.habit
              : COND_RX.test(g)
                ? F.unsure
                : HORT_RX.test(g)
                  ? F.future
                  : null;
  if ((SELF_RX.test(s) && !CAUS_RX.test(s)) || OTHERS_RX.test(s)) {
    const g0 = guard(s);
    if (g0) return stop(g0);
    out.noteOffer = raw.slice(0, 2000);
    return stop(F.what);
  }
  s = s.replace(/자고\s+(일어났|일어남|깼|깸|있)/g, '자고$1').replace(/자다가\s+(깼|일어났)/g, '자다가$1');
  const C = {
    now,
    foods,
    bottle: opts.bottle || null,
    bottleMixed: !!opts.bottleMixed,
    feed: opts.feed || null,
    solidUnit: opts.solidUnit || 'ml',
    sleeping: opts.sleeping,
  }; // sleeping: 수면 타이머가 켜져 있는지 (모르면 undefined)
  // 문장 나누기: "…먹고 …했어", "…, …", "그리고", "…이랑 …"
  const clauses = s
    .replace(/([가-힣]고)\s+(?=\S)/g, '$1\u0001')
    .replace(/(일어나서|일어나자마자|깨어나서|깨자마자|(?:^|[^가-힣])깨서)\s+(?=\S)/g, '$1\u0001')
    .split(
      /\s*(?:,|그리고\s*나서|그리고|그\s*다음에|그다음에|그\s*다음|그러고\s*나서|그러고|다음에|하고\s*나서|고\s*나서|한\s*다음에?|한\s*뒤에?|한\s*후에?)\s*|이랑\s+|\u0001/,
    )
    .map(x => x.trim())
    .filter(Boolean);
  let parts = [];
  for (const c of clauses) {
    const ks = findKinds(c, foods);
    if (!ks.length) {
      if (parts.length) parts[parts.length - 1].text += ' ' + c;
      else parts.push({ text: c, kind: null });
      continue;
    }
    const cut = k => {
      const m = c.slice(0, k.i).match(TIME_TAIL);
      return m ? k.i - m[0].length : k.i;
    };
    const segs = ks.map((k, i) => ({ kind: k.k, text: c.slice(i ? cut(k) : 0, ks[i + 1] ? cut(ks[i + 1]) : undefined).trim() }));
    if (parts.length && parts[parts.length - 1].kind == null) {
      const pre = parts.pop().text;
      segs[0].text = pre + ' ' + segs[0].text;
    }
    for (const g of segs) {
      const last = parts[parts.length - 1];
      if (g.kind === 'bath' && last && last.kind === 'diaper' && !/목욕|샤워/.test(g.text)) last.text += ' ' + g.text;
      else parts.push(g);
    }
  }
  parts.forEach(p => {
    if (p.kind == null && /먹|마셨|줬|주었/.test(p.text)) p.kind = 'ate';
  });
  if (parts.some(p => p.kind) && isFeel(s)) {
    out.noteOffer = raw.slice(0, 2000);
    return stop(F.feel);
  } // 수유·기저귀 이야기지만 한 일이 아니라 마음을 말한 것
  if (!parts.some(p => p.kind)) {
    const g0 = guard(s);
    if (g0) return stop(g0);
    if (FUT_RX.test(s)) return stop(F.future);
    out.fails.push(F.what);
    if (raw.length >= 2) out.noteOffer = raw.slice(0, 2000);
    return out;
  }
  parts = parts.filter(p => p.kind);
  parts.forEach(p => {
    p.T = takeTime(p.text, now);
  });
  parts = parts.filter(
    p => !(STOP_RX.test(p.text) && !EVT_RX.test(p.text) && !['growth', 'temp'].includes(p.kind) && !amounts(takeDur(p.T.rest).rest).length),
  );
  // 달라고 한 것·하기 싫어한 것은 한 일이 아님: "쭈쭈 달라고 울었어", "약 먹기 싫어해" (그 말을 빼고도 한 일이 남으면 기록: "약 먹기 싫어해서 겨우 먹였어")
  parts = parts.filter(p => {
    if (!WANT_RX.test(p.text)) return true;
    const rest = p.text.replace(WANT_ALL, ' ');
    return DONE_RX.test(rest) || amounts(takeDur(takeTime(rest, now).rest).rest).length > 0;
  });
  if (!parts.length) {
    const g0 = guard(s);
    if (g0) return stop(g0);
    out.fails.push(F.what);
    out.noteOffer = raw.slice(0, 2000);
    return out;
  }
  // 같은 종류가 이어지면 하나로 ("왼쪽 10분 먹이고 오른쪽 15분", "쉬하고 응가", "3시에 자고 5시에 깼어")
  const timed = p => p.T.t != null || p.T.t2 != null;
  for (let i = 1; i < parts.length; i++) {
    const a = parts[i - 1],
      b = parts[i];
    if (a.kind !== b.kind || !MERGE.includes(a.kind)) continue;
    if (a.kind === 'sleep') {
      if (WAKE_RX.test(a.text) || !WAKE_RX.test(b.text)) continue;
    } else if (a.kind !== 'growth' && timed(b)) continue;
    a.text += ' ' + b.text;
    a.T = takeTime(a.text, now);
    parts.splice(i, 1);
    i--;
  }
  // 지나가는 말로 나온 잠: "자고 일어나서 …", "7시에 일어나서 …". 깼다는 말은 타이머가 켜져 있을 때만 '수면 끝', 아니면 시간만 뒤 기록에 넘김
  parts.forEach((p, i) => {
    if (p.kind !== 'sleep' || i === parts.length - 1 || !/(?:고|서|다가|자마자|면서)$/.test(p.text.trim()) || /\d+\s*(?:시간|분)/.test(p.T.rest))
      return;
    const timed = p.T.t != null || p.T.t2 != null;
    if (WAKE_RX.test(p.text)) {
      if (timed && /잤|자서|자고|자다가|잠들|재웠/.test(p.text))
        p.conn = true; // "3시에 자고 일어나서 …": 3시가 잠든 시각인지 깬 시각인지 모름
      else if (!C.sleeping) p.skip = true;
    } else if (!timed) p.skip = true;
    else p.conn = true;
  });
  // 덧붙인 말 떼기(→ 특이사항) + 기록 부분 검사
  for (const p of parts) {
    const sp = p.skip ? { rec: p.T.rest, tail: null } : splitTail(p.T.rest, foods);
    p.rec = sp.rec;
    p.tail = sp.tail;
  }
  const g1 = guard(parts.map(p => p.rec).join(' , '));
  if (g1) return stop(g1);
  // 아직 안 한 일
  for (const p of parts) if (FUT_RX.test(p.rec) && !/려고\s*(?:했|하다|해서)/.test(p.rec)) p.fut = true;
  // 시간 물려받기(차례대로): 앞에서 시간을 말했으면 뒤 기록은 앞 기록이 끝난 시각. 뒤에만 말했으면 앞 기록 시간은 알 수 없음 → 되물음
  let base = null,
    seenT = false;
  const laterTimed = i => parts.slice(i + 1).find(q => !q.fut && q.kind !== 'growth' && (q.T.t != null || q.T.t2 != null));
  parts.forEach((p, i) => {
    let T = p.T;
    if (p.skip) {
      if (T.t != null) {
        base = T.t;
        seenT = true;
      } else if (T.nowWord) {
        base = null;
        seenT = true;
      }
      return;
    }
    if (!T.has && p.kind !== 'growth') {
      if (base != null) T = { ...T, t: base, has: true };
      else if (!seenT) {
        const nx = laterTimed(i);
        if (nx) {
          if (p.kind === 'sleep' && /\d+\s*(?:시간|분)/.test(T.rest) && nx.T.t != null) T = { ...T, t2: nx.T.t, until: true, has: true };
          else p.earlier = true;
        }
      }
    }
    const r = p.fut ? { fail: F.future } : p.conn ? { fail: F.sleepHow } : p.earlier ? { fail: F.earlier } : parseOne(p.kind, p.rec, T, C);
    if (p.kind !== 'growth' && !p.fut) {
      if (T.t != null || T.t2 != null) {
        base = r.fail ? (T.t ?? T.t2) : (r.end ?? r.start);
        seenT = true;
      } else if (T.nowWord) {
        base = null;
        seenT = true;
      }
    } // 나중에 할 일의 시간("3시에 목욕할 거야")은 다른 기록에 물려주지 않음
    if (r.fail) {
      if (!out.fails.includes(r.fail)) out.fails.push(r.fail);
      return;
    }
    if (r.type === 'sleepEnd') C.sleeping = C.sleeping === undefined ? undefined : false;
    else if (r.type === 'sleepStart') C.sleeping = C.sleeping === undefined ? undefined : true;
    if (p.tail && r.type !== 'sleepStart' && r.kind !== 'note') {
      r.note = p.tail;
      r.memo = [r.memo, p.tail].filter(Boolean).join(', ').slice(0, 2000);
    } // 덧붙인 말은 이 기록의 특이사항
    out.items.push({ ...r, when: r.type === 'growth' ? dayLabel(r.start, now) : whenLabel(r.start, now) });
  });
  // 특이사항 붙이기: 마지막 기록의 특이사항 칸으로. 수면 타이머 시작처럼 칸이 없는 기록이면 메모·일기로 따로
  if (extra && out.items.length) {
    const it = out.items[out.items.length - 1];
    if (it.type === 'sleepStart')
      out.items.push({ type: 'log', kind: 'note', icon: ICON.note, start: now, end: null, memo: extra, label: '메모·일기', when: '지금' });
    else {
      it.note = [it.note, extra].filter(Boolean).join(', ');
      it.memo = [it.memo, extra].filter(Boolean).join(', ').slice(0, 2000);
    }
  }
  // 잠은 한 번에 하나. 단 "깨서 … 다시 잤어"(끝 → 시작), "2시간 자고 … 다시 잤어"(기록 → 시작)는 됨
  const sl = out.items.filter(i => i.kind === 'sleep');
  if (
    sl.length > 2 ||
    (sl.length === 2 && !(sl[0].type !== 'sleepStart' && sl[1].type === 'sleepStart' && sl[1].start >= (sl[0].end ?? sl[0].start)))
  )
    return stop(F.one);
  if (!out.items.length && out.fails.includes(F.what) && !out.noteOffer && raw.length >= 2) out.noteOffer = raw.slice(0, 2000);
  // "분유는 안 먹었고 이유식만 80 먹었어", "이유식 80 먹고 이따 분유 줄 거야": 하지 않은 일·아직 안 한 일만 빼고 나머지는 기록
  if (out.items.length && out.fails.length && out.fails.every(f => f === F.neg || f === F.future)) {
    out.skipped = out.fails;
    out.fails = [];
  }
  return out;
}
/* ---------- 2단계: 규칙이 못 읽은 말을 배운 규칙·AI로 넘길 때 쓰는 것들 ----------
   AI는 문장을 '표준 문장'(규칙이 읽을 수 있는 말)으로만 바꿔 주고, 기록거리는 언제나 위의 규칙이 만듦 → 검사(양·시간·체온 범위)가 똑같이 적용됨 */
const F_CODE = new Map(
  Object.entries(F)
    .filter(([, v]) => typeof v === 'string')
    .map(([k, v]) => [v, k]),
);
export const failCode = f => F_CODE.get(f) || (/체온인지 먹은 양인지/.test(f) ? 'tempOrAmount' : /^양\(/.test(f) ? 'amountCheck' : 'other');
// AI를 불러 볼 만한 실패: 못 알아들음 · 고쳐 말함 · 한 문장에 여러 번. 그 밖(시간·양·쪽이 빠짐, 안 한 일, 질문, 확실하지 않은 말)은 AI도 알 수 없거나 일부러 기록하지 않는 것 → 바로 되물음
const AI_CODES = new Set(['what', 'fix', 'one', 'amount1']);
const LOGGY =
  /\d|먹|마셨|마시|줬|주었|수유|젖|분유|모유|우유|맘마|밥|이유식|간식|쌌|싸[고서]|눴|응가|똥|대변|소변|쉬|오줌|기저귀|잤|자[고서는]|잠|주무|졸|깼|깨[서고]|재우|재웠|목욕|씻|체온|열이|열나|약|몸무게|토했|게웠|유축|짰/;
export function aiWorth(r) {
  if (!r || !r.fails || !r.fails.length) return false;
  const t = String(r.text || ''),
    n = t.replace(/[^가-힣a-z0-9]/gi, '').length;
  if (n < 4 || t.length > 300 || !LOGGY.test(normalize(t))) return false; // 인사·혼잣말처럼 기록과 상관없는 말은 부르지 않음
  return r.fails.map(failCode).every(c => AI_CODES.has(c) || (c === 'future' && /[았었였했쌌잤깼줬눴봤](?:어|다|음|고|는데|지|네|습|으)/.test(t)));
}
// 이름·번호를 지운 글 (AI와 운영 화면에는 이 글만 감)
const hasJong = ch => {
  const c = ch.charCodeAt(0) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 !== 0;
};
export function maskText(text, names = []) {
  let s = ' ' + String(text || '') + ' ';
  for (const n of [...new Set(names.map(x => String(x || '').trim()).filter(x => x.length >= 2))].sort((a, b) => b.length - a.length))
    s = s.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (hasJong(n[n.length - 1]) ? '이?' : ''), 'g'), '아기');
  s = s
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\d[\d\s-]{6,}\d/g, ' '); // 메일·주소·전화번호 같은 긴 숫자
  return normalize(s).replace(/\s+/g, ' ').trim().slice(0, 300);
}
// 문장 꼴: 숫자를 {1}{2}… 칸으로 바꾸고 띄어쓰기·끝의 '요'를 뺀 것. 같은 꼴이면 숫자만 달라도 같은 규칙으로 읽음 (서버 voice-ai 함수와 같은 셈법)
export function tplOf(masked) {
  const nums = [],
    key = String(masked || '')
      .toLowerCase()
      .replace(/\d+(?:\.\d+)?/g, x => {
        nums.push(x);
        return `{${nums.length}}`;
      })
      .replace(/[^0-9a-z가-힣{}]/g, '')
      .replace(/요$/, '');
  return { key, nums };
}
export const fillCanon = (canon, nums) => (canon || []).map(c => String(c).replace(/\{(\d+)\}/g, (_, i) => nums[i - 1] ?? ''));
// 표준 문장에 나온 숫자가 모두 처음 말에 있던 숫자인가 (AI가 셈했거나 지어낸 숫자가 있으면 바로 저장하지 않고 확인받음)
export function numbersKept(text, sentences) {
  const have = (normalize(text).match(/\d+(?:\.\d+)?/g) || []).map(Number);
  return (sentences || []).every(s => (normalize(s).match(/\d+(?:\.\d+)?/g) || []).every(x => have.includes(Number(x))));
}
// 표준 문장 여러 개를 하나씩 읽어 합침. 하나라도 못 읽으면 fails 에 담김
export function parseMany(sentences, opts = {}) {
  const out = { items: [], fails: [], babyId: null, text: (sentences || []).join(', '), noteOffer: null };
  let sleeping = opts.sleeping;
  for (const s of sentences || []) {
    const r = parseVoice(s, { ...opts, sleeping });
    out.items.push(...r.items);
    out.babyId = out.babyId || r.babyId;
    for (const f of r.fails) if (!out.fails.includes(f)) out.fails.push(f);
    for (const it of r.items) {
      if (it.type === 'sleepEnd') sleeping = sleeping === undefined ? undefined : false;
      else if (it.type === 'sleepStart') sleeping = sleeping === undefined ? undefined : true;
    }
  }
  if (!out.items.length && !out.fails.length) out.fails.push(F.what);
  return out;
}
// 되물음에 이어서 한 말을 앞말에 붙이기. 앞말에 특이사항이 있으면 그 앞에 끼워 넣음 ("아까 응가했어 특이사항 묽었어" + "30분 전에")
export function joinFollowUp(prev, next) {
  const a = String(prev || '').trim(),
    b = String(next || '').trim();
  if (!a || !b) return a || b;
  const m = a.match(new RegExp(`^([\\s\\S]+?)(\\s*,?\\s*${MARK}[\\s\\S]*)$`));
  return m && m[1].trim() ? `${m[1].trim()} ${b} ${m[2].replace(/^[\s,]+/, '')}` : `${a} ${b}`;
}
// 음성 인식이 준 여러 후보 가운데 규칙에 맞는 첫 문장 고르기
export function parseBest(alts, opts = {}) {
  const list = (Array.isArray(alts) ? alts : [alts]).map(x => String(x || '').trim()).filter(Boolean);
  let first = null;
  for (const t of list) {
    const r = parseVoice(t, opts);
    if (!first) first = r;
    if (r.items.length && !r.fails.length) return r;
  }
  return first || parseVoice('', opts);
}
// 말이 끝난 것처럼 보이는지 (글로 쓸 때 자동 기록은 이럴 때만)
export const looksDone = t => /(어|아|여|요|다|음|함|네|지|죠|줘|임|ㅁ)\s*[.!~]*\s*$/.test(String(t || '').trim());
