// 나모: 이어지는 대화("송파구 근처로", "그럼 어제는?", "4시로 바꿔줘")와 일정 말하기("내일 3시 소아과 넣어줘") 알아듣기
import { whenOf } from './find.js';
const DAY = 864e5,
  KST = 9 * 3600e3,
  WD = '일월화수목금토',
  pad = n => String(n).padStart(2, '0');
const key = t => new Date(t + KST).toISOString().slice(0, 10),
  nos = s => String(s || '').replace(/\s+/g, '');
const cut = (s, r) => (r ? s.replace(r, ' ') : s);

// ----- 동네 -----
const GENERIC = /^(?:고성|연수|사상|수성|강서|강북|강동|강남|기장|고흥|보성|장수|부안|진도|영주|상주|청송|화성|안성|하남|이천|과천|안산|구리|파주)$/;
// regions: { sido: [], sgg: [{ org: '서울특별시 송파구', sido }] }. loose: 앞에서 동네 얘기를 하던 중이면 '송파'만 말해도 알아들음
export function regionOf(text, regions, mine, loose) {
  const s = nos(text),
    hit = [];
  for (const r of (regions && regions.sgg) || []) {
    const nm = String(r.org).split(' ').pop(),
      stem = nm.replace(/[시군구]$/, '');
    if (/교육청/.test(nm)) continue;
    const at = s.indexOf(nm);
    if (at >= 0) {
      hit.push({ ...r, nm, w: nm });
      continue;
    }
    if (stem.length >= 2 && (loose || !GENERIC.test(stem)) && s.includes(stem)) hit.push({ ...r, nm, w: stem });
  }
  if (hit.length) {
    const len = Math.max(...hit.map(h => h.w.length));
    let l = hit.filter(h => h.w.length === len);
    const sd = l.filter(h =>
      s.includes(
        String(h.sido || '')
          .replace(/특별자치시|특별자치도|특별시|광역시|도$/, '')
          .slice(0, 2),
      ),
    );
    if (l.length > 1 && sd.length) l = sd;
    if (l.length > 1 && mine) {
      const m = l.filter(h => h.sido === mine);
      if (m.length) l = m;
    }
    const one = l[0];
    return l.length === 1 ? { sido: one.sido, sgg: one.org, name: one.nm, w: one.w } : { many: l.map(h => h.org), w: one.w };
  }
  return null;
}

// ----- 날짜 하나 고르기 (앞날) -----
const WHEN =
  /(\d{4}-\d{2}-\d{2})|크리스마스\s*이브|크리스마스|성탄절|(?:내년|올해|이번\s*달|다음\s*달)?\s*\d{1,2}\s*월\s*\d{1,2}\s*일|(?:다음\s*달|이번\s*달)\s*\d{1,2}\s*일|\d{1,3}\s*일\s*(?:뒤|후|있다가)|(?:일주일|이\s*주일?|한\s*달|\d+\s*주일?|사흘|나흘|열흘|보름)\s*(?:뒤|후|있다가)|(?:다다음\s*주|다음\s*주|담\s*주|이번\s*주|돌아오는|오는)?\s*[월화수목금토일](?:요일|욜)|그저께|엊그제|그제|어제|오늘|내일|모레|글피|(?:다음|담|이번|지난|저번)\s*(?:주말|주|달)|주말|최근|요즘|\b\d{1,2}\s*일(?!\s*(?:째|동안|간))/;
export function dayOf(text, now = Date.now()) {
  const m = WHEN.exec(String(text || ''));
  if (!m) return null;
  const s = nos(m[0]),
    t0 = Math.floor((now + KST) / DAY) * DAY - KST,
    k = new Date(now + KST),
    wd = k.getUTCDay(),
    mon = t0 - ((wd + 6) % 7) * DAY;
  let x;
  const ok = t => ({ day: key(t), w: m[0] });
  if (/크리스마스|성탄/.test(s)) {
    const y = k.getUTCFullYear(),
      q = Date.UTC(y, 11, /이브/.test(s) ? 24 : 25) - KST;
    return ok(q < t0 ? Date.UTC(y + 1, 11, /이브/.test(s) ? 24 : 25) - KST : q);
  }
  if (m[1]) return { day: m[1], w: m[0] };
  if ((x = /^(\d+)일(?:뒤|후|있다가)/.exec(s))) return ok(t0 + +x[1] * DAY);
  if (/(?:뒤|후|있다가)$/.test(s)) {
    if (/한달/.test(s)) return ok(Date.UTC(k.getUTCFullYear(), k.getUTCMonth() + 1, k.getUTCDate()) - KST);
    const n = /사흘/.test(s)
      ? 3
      : /나흘/.test(s)
        ? 4
        : /열흘/.test(s)
          ? 10
          : /보름/.test(s)
            ? 15
            : (/일주/.test(s) ? 1 : /이주/.test(s) ? 2 : +(/\d+/.exec(s) || [1])[0]) * 7;
    return ok(t0 + n * DAY);
  }
  if ((x = /([월화수목금토일])(?:요일|욜)/.exec(s))) {
    const i = (WD.indexOf(x[1]) + 6) % 7;
    if (/다다음주/.test(s)) return ok(mon + (14 + i) * DAY);
    if (/다음주|담주/.test(s)) return ok(mon + (7 + i) * DAY);
    const t = mon + i * DAY;
    return ok(t < t0 ? t + 7 * DAY : t);
  }
  if (/글피/.test(s)) return ok(t0 + 3 * DAY);
  if ((x = /^(이번|다음)달(\d+)일/.exec(s))) return ok(Date.UTC(k.getUTCFullYear(), k.getUTCMonth() + (x[1] === '다음' ? 1 : 0), +x[2]) - KST);
  if ((x = /^내년(\d+)월(\d+)일/.exec(s))) return ok(Date.UTC(k.getUTCFullYear() + 1, x[1] - 1, +x[2]) - KST);
  const w = whenOf(s, now, true);
  return w && w.one ? ok(w.from) : null;
}
// ----- 시각 -----
const HANGUL = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열한: 11, 열두: 12, 열: 10 };
const TIME =
  /(오전|오후|아침|새벽|낮|점심|저녁|밤)?\s*(?:(\d{1,2})\s*:\s*(\d{2})|(\d{1,2}|열한|열두|열|한|두|세|네|다섯|여섯|일곱|여덟|아홉)\s*시(?!간)(?:\s*(\d{1,2})\s*분|\s*(반))?)/;
export function timeOf(text) {
  const m = TIME.exec(String(text || ''));
  if (!m) return null;
  let h = m[2] != null ? +m[2] : HANGUL[m[4]] || +m[4],
    mi = m[3] != null ? +m[3] : m[5] ? +m[5] : m[6] ? 30 : 0;
  const ap = m[1] || '';
  if (h > 24 || mi > 59) return null;
  if (/오후|저녁|밤|낮|점심/.test(ap)) {
    if (h < 12 && !(ap === '낮' && h >= 10) && !(ap === '점심' && h >= 11)) h += 12;
  } else if (/오전|아침|새벽/.test(ap)) {
    if (h === 12) h = 0;
  } else if (h >= 1 && h <= 7) h += 12; // 그냥 '3시'는 오후 3시
  return { time: `${pad(h % 24)}:${pad(mi)}`, w: m[0], guess: !ap && +h !== 12 && m[2] == null };
}
// 말에 든 날짜·시각 (AI가 셈한 날짜보다 이걸 먼저 씀)
export function momentOf(text, now = Date.now()) {
  const t = String(text || ''),
    d = dayOf(t, now),
    tm = timeOf(d ? cut(t, d.w) : t);
  return { day: d ? d.day : null, time: tm ? tm.time : null };
}
// ----- 일정 -----
const ADD = /(?:넣어|추가(?:해)?|등록(?:해)?|잡아|적어|저장(?:해)?|올려|만들어)\s*(?:줘|줄래|주라|주세요|둬|놔|놓아|두자|하자|해)?(?:요)?/,
  EVWORD = /일정|캘린더|달력|스케줄|약속/;
const MOVE = /바꿔|바꾸|변경|옮겨|옮기|미뤄|미루|당겨|수정/,
  DEL = /지워|삭제|취소해|취소하|빼\s*줘|없애/,
  LOGS = /분유|수유|모유(?!\s*(?:클리닉|수유\s*(?:클리닉|상담)))|유축|기저귀|응가|쉬했|잤|체온|몸무게|먹었|먹였|갈았/;
const NOUN =
  /소아과|클리닉|치과|어린이집|문화센터|병원|진료|접종|예방\s*접종|주사|BCG|검진|예약|모임|돌잔치|백일|생일|여행|방문|촬영|상담|약속|외출|제사|결혼식/i;
export const evKind = t =>
  /접종|주사|BCG|백신|간염|로타|폐렴구균|독감/i.test(t)
    ? 'vaccine'
    : /검진/.test(t)
      ? 'checkup'
      : /소아과|병원|진료|치과|이비인후과|피부과|안과|한의원|산부인과|클리닉/.test(t)
        ? 'hospital'
        : /생일|백일|돌잔치|첫돌|기념일|결혼/.test(t)
          ? 'anniv'
          : /할머니|할아버지|가족|이모|고모|삼촌/.test(t)
            ? 'family'
            : 'etc';
export function titleOf(text, ...ws) {
  let s = ` ${String(text || '')} `;
  for (const w of ws) if (w) s = s.replace(w, ' ');
  s = s
    .replace(/[?!.~,]+/g, ' ')
    .replace(/(?:일정|캘린더|달력|스케줄)\s*(?:에|으로|로|을|를|도|좀)?(?=\s|$|넣|추|등|잡|적|저|올|만)/g, ' ')
    .replace(ADD, ' ')
    .replace(MOVE, ' ')
    .replace(DEL, ' ')
    .replace(
      /\s(?:가야\s*(?:해|돼|함|한다|하는데|하고)?(?:요)?|가기로\s*(?:했어|함)?(?:요)?|갈\s*(?:거야|예정(?:이야)?)|있어(?:요)?|있음|있다|잡혔어(?:요)?|했어(?:요)?|이야|이에요|예요|해\s*줘|해|줘|줄래|좀|나|우리)(?=\s|$)/g,
      ' ',
    )
    .replace(/(예약)(?:했어|함|됐어|돼\s*있어|잡았어|잡혔어)(?:요)?/g, '$1');
  s = s
    .replace(/^\s*(?:에|에는|엔|부터|까지|으로|로|은|는|날)(?=\s)/, ' ')
    .replace(/\s(?:에|에는|엔|부터|까지|으로|로|은|는|날|을|를)(?=\s)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(?:을|를|이|가)$/, m => (/(?:놀이|아이|나이|어린이|휴가)$/.test(s) ? m : ''))
    .trim();
  return s.slice(0, 60);
}
// 말 → { op: add|move|del, title, day, time, allDay, kind, need: 'day'|'title'|null }. 일정 얘기가 아니면 null
export function parseEvent(text, now = Date.now()) {
  const t = String(text || '').trim(),
    s = nos(t);
  if (!t || s.length > 80) return null;
  const ev = EVWORD.test(t),
    d = dayOf(t, now),
    tm = timeOf(d ? cut(t, d.w) : t),
    future = d && d.day >= key(now),
    q = /[?？]|뭐|무슨|언제|몇시|있나|있니|어때|알려|보여/.test(s);
  if ((LOGS.test(t) && !ev) || /사진|영상|댓글/.test(t)) return null;
  const add = ADD.test(t) && !/말해|기록/.test(s),
    move = MOVE.test(t),
    del = DEL.test(t),
    noun = NOUN.test(t);
  let op = null;
  if (del && (ev || noun)) op = 'del';
  else if (move && (ev || noun || (d && tm))) op = 'move';
  else if (!q && add && (ev || noun || d || tm)) op = 'add';
  else if (
    !q &&
    future &&
    !/갔|다녀|왔/.test(s) &&
    (noun || ev) &&
    /(?:예약|일정|약속|검진|접종|진료|모임|방문|생일|촬영|상담|여행|잔치|있어요?|있음|잡혔어요?|했어요?|이야|이에요|예요|가야해요?|가야돼요?|가기로했어요?|갈거야|예정(?:이야)?)$/.test(
      s,
    )
  )
    op = 'add';
  if (!op) return null;
  const title = titleOf(t, d && d.w, tm && tm.w);
  return {
    op,
    title,
    day: d ? d.day : null,
    time: tm ? tm.time : null,
    guess: !!(tm && tm.guess),
    allDay: !tm,
    kind: evKind(title || t),
    need: op !== 'add' ? null : !title ? 'title' : !d ? 'day' : null,
  };
}
// 일정을 묻거나 확인받는 중에 한 말로 고치기. 고칠 게 없으면 null
export function patchEvent(ev, text, now = Date.now()) {
  const t = String(text || '').trim(),
    s = nos(t),
    d = dayOf(t, now),
    tm = timeOf(d ? cut(t, d.w) : t);
  if (!t || s.length > 40) return null;
  if (/^(?:응|어|네|예|넵|ㅇㅇ|그래|좋아|맞아|넣어|추가|등록|오케이|ok|확인|해줘)(?:요|줘|해줘|해|넣어줘|주세요)*[.!~]*$/i.test(s))
    return { yes: true };
  if (/^(?:아니|아냐|취소|됐어|안할래|그만|넣지마|하지마)/.test(s) && !d && !tm) return { no: true };
  const p = {};
  if (d) p.day = d.day;
  if (tm) {
    p.time = tm.time;
    p.allDay = false;
    p.guess = tm.guess;
  }
  if (/종일|하루종일/.test(s)) {
    p.allDay = true;
    p.time = null;
  }
  const am = /^(?:아니)?(오전|오후|저녁|아침)(?:이야|으로|이에요|말고)?$/.exec(s);
  if (!tm && am && ev.time) {
    let h = +ev.time.slice(0, 2) % 12;
    if (/오후|저녁/.test(am[1])) h += 12;
    p.time = pad(h) + ev.time.slice(2);
  }
  const rest = titleOf(cut(cut(t, d && d.w), tm && tm.w))
    .replace(/^(?:아니|아냐|그럼|그러면)\s*/, '')
    .replace(/(?:종일|하루\s*종일|말고)/g, '')
    .trim();
  if (ev.need === 'title' && rest && !/[?？]/.test(t)) {
    p.title = rest;
    p.kind = evKind(rest);
  } else if (rest && !am && !/^(?:으?로|에|정도|쯤|요|이야)$/.test(rest)) return null; // 다른 이야기
  return Object.keys(p).length ? p : null;
}
// ----- 앞말에 이어진 말인지 -----
const FILL =
  /그럼|그러면|그리고|아니면|아니|말고|근처|주변|쪽|동네|다시|찾아봐|찾아|검색해|검색|알려|보여|추천해|추천|해줘|해봐|줘봐|줘|볼래|봐줘|있어|있나|어때|어땠어|뭐야|몇개|몇장|얼마나|얼마|으로|에서는|에서|에는|에|로|는|은|도|만|요|좀|[?？!.~,]/g;
export function followUp(text, ctx, opt = {}) {
  if (!ctx) return null;
  const raw = String(text || ''),
    s = nos(raw);
  if (!s || s.length > 24) return null;
  const now = opt.now || Date.now();
  if (
    /^(?:더|또)(?:보여줘?|보기|없어|있어|알려줘|줘)?(?:요)?[?？]?$|^다른(?:데|곳|거|것)(?:은|도)?(?:없어|있어|보여줘|알려줘)?[?？]?$|^나머지/.test(s)
  )
    return { more: true };
  const reg = opt.regions ? regionOf(raw, opt.regions, opt.mine, true) : null,
    ahead = ctx.k === 'hosp' || ctx.what === 'event',
    d = ahead ? dayOf(raw, now) : null,
    wm = WHEN.exec(raw),
    w = !d && wm ? whenOf(wm[0], now, ahead) : null;
  let rest = s;
  if (reg)
    rest = rest
      .replace(reg.w, '')
      .replace(
        /^(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)(?:특별자치시|특별자치도|특별시|광역시|시|도)?/,
        '',
      );
  if (d) rest = rest.replace(nos(d.w), '');
  else if (w) rest = rest.replace(nos(wm[0]), '');
  if (ctx.k === 'hosp') rest = rest.replace(/소아과|소아청소년과|병원|여는데|여는곳|여는|문연|하는데|하는곳/g, '');
  rest = rest.replace(FILL, '');
  if (rest) return null;
  const out = {};
  if (reg) out.region = reg;
  if (d) out.day = d.day;
  else if (w) out.when = w;
  return Object.keys(out).length ? out : null;
}
