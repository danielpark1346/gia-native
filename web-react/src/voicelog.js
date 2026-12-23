/* 말로 기록: "분유 120 먹었어" 같은 말을 정해진 규칙으로 읽어서 기록거리로 바꿈 (AI 없음, 서버 안 감).
   - 시간을 말하지 않으면 '지금'. "30분 전", "세 시에", "어제 밤 11시", "1시부터 3시까지"는 그 시간으로.
   - 못 알아들은 건 추측하지 않고 fails에 이유를 담음.
   - 시각은 앱과 같이 한국 시간(KST) 기준으로 계산. */
const KST = 9 * 3600e3, MIN = 6e4, DAY = 864e5;
const SINO = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
const NATIVE = { 열한: 11, 열두: 12, 열: 10, 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
const UNIT = '(?:ml|미리리터|밀리리터|미리|밀리|씨씨|cc|시시|분(?!유)|도|그램|그람|g|킬로그램|킬로|키로|kg|센티미터|센티|센치|cm|시간|시(?!작)|회|번|부)';
const ML = '(?:ml|미리리터|밀리리터|미리|밀리|씨씨|cc|시시)', GR = '(?:그램|그람|g)';
const ICON = { breast: '🤱', formula: '🍼', pumped: '🥛', pump: '💧', solid: '🥣', diaper: '🧷', sleep: '😴', bath: '🛁', temp: '🌡️', med: '💊', note: '📝', growth: '📏' };
const MEDS = ['해열제', '타이레놀', '챔프', '부루펜', '맥시부펜', '유산균', '비타민d', '비타민', '영양제', '철분제', '철분', '항생제', '감기약', '콧물약', '기침약', '변비약', '소화제', '연고', '안약', '시럽'];
const FOODS0 = ['쌀미음', '미음', '죽', '퓨레', '소고기', '닭고기', '애호박', '브로콜리', '단호박', '고구마', '감자', '당근', '양배추', '시금치', '사과', '배', '바나나', '달걀노른자', '두부', '오트밀', '청경채', '오이', '아보카도', '요거트', '치즈', '떡뻥', '과자'];

function sino(w) {
  let total = 0, cur = 0, last = 1e4;
  for (const ch of w) {
    if (ch in SINO) { if (cur) return null; cur = SINO[ch]; if (!cur && w.length > 1) return null; continue; }
    const u = ch === '천' ? 1000 : ch === '백' ? 100 : ch === '십' ? 10 : 0;
    if (!u || u >= last) return null;
    total += (cur || 1) * u; cur = 0; last = u;
  }
  return total + cur;
}

// 한글 숫자를 아라비아 숫자로 (단위가 붙었거나 십·백·천이 들어간 경우만 — '이유식'의 '이' 같은 건 건드리지 않음)
export function normalize(text) {
  let s = ' ' + String(text || '').toLowerCase().replace(/[“”"'`]/g, '').replace(/[!?~…]+/g, ' ').replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/[.,]/g, (m, i, t) => /\d/.test(t[i - 1] || '') && /\d/.test(t[i + 1] || '') ? m : ' , ').replace(/\s+/g, ' ').trim() + ' ';
  s = s.replace(/반\s*시간/g, '30분');
  s = s.replace(new RegExp(`(^|[^가-힣])(${Object.keys(NATIVE).join('|')})\\s*(시간|시(?!작)|번|숟|스푼|방울|알|포)`, 'g'), (_, p, w, u) => p + NATIVE[w] + u);
  s = s.replace(new RegExp(`(^|[^가-힣\\d])([영공일이삼사오육륙칠팔구십백천]+)(?=\\s*(${UNIT})|\\s|$)`, 'g'), (m, p, w, unit) => {
    if (!unit && !/[십백천]/.test(w)) return m;
    const n = sino(w); return n == null ? m : p + n; });
  s = s.replace(/(\d+)\s*점\s*(\d|[영공일이삼사오육륙칠팔구])/g, (_, a, b) => `${a}.${b in SINO ? SINO[b] : b}`);
  s = s.replace(/(\d+)\s*도\s*(\d)\s*부/g, '$1.$2도');
  return s.replace(/\s+/g, ' ').trim();
}

const kparts = ms => { const d = new Date(ms + KST); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; };
const kday0 = ms => { const p = kparts(ms); return Date.UTC(p.y, p.m, p.d) - KST; };
export const dayKey = ms => { const p = kparts(ms); return `${p.y}-${String(p.m + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
const hm = min => { min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60), m = min % 60; return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`; };
const clockLabel = ms => { const p = kparts(ms), h = p.h % 12 || 12; return `${p.h < 12 ? '오전' : '오후'} ${h}:${String(p.mi).padStart(2, '0')}`; };
export function whenLabel(ms, now) {
  if (Math.abs(now - ms) < 90e3) return '지금';
  const dd = Math.round((kday0(now) - kday0(ms)) / DAY);
  return (dd === 1 ? '어제 ' : dd === 2 ? '그저께 ' : dd > 2 ? `${dd}일 전 ` : '') + clockLabel(ms);
}

const AM = /오전|아침|새벽/, PM = /오후|낮|점심|저녁|밤/;
function resolveClock(c, dayOff, now, hadDay) {
  const base = kday0(now) + dayOff * DAY, at = h => base + h * 3600e3 + c.m * MIN, lim = now + 5 * MIN;
  let h = c.h;
  if (c.mer) {
    if (AM.test(c.mer)) h = h === 12 ? 0 : h;
    else if (c.mer === '밤' && (h === 12 || h <= 5)) h = h === 12 ? 0 : h;   // 밤 12시·밤 2시 = 새벽
    else h = h < 12 ? h + 12 : h;
    let t = at(h); if (!hadDay && t > lim) t -= DAY; return t;
  }
  if (h === 0 || h >= 13) { let t = at(h); if (!hadDay && t > lim) t -= DAY; return t; }
  if (hadDay) return at(h === 12 ? 12 : h < 7 ? h + 12 : h);   // "어제 세 시" → 낮 시간으로
  const cands = [at(h % 12), at(h % 12 + 12), at(h % 12) - DAY, at(h % 12 + 12) - DAY].filter(t => t <= lim);
  return Math.max(...cands);
}

// 시간 표현을 떼어내고 { t(시각), t2(끝 시각), until(…까지), rest(나머지 글) }
function takeTime(s, now) {
  let dayOff = 0, hadDay = false, t = null, t2 = null, nowWord = false;
  s = s.replace(/그저께|그제|엊그제/g, () => { dayOff = -2; hadDay = true; return ' '; })
    .replace(/어젯밤/g, () => { dayOff = -1; hadDay = true; return ' 밤 '; })
    .replace(/어제|어저께/g, () => { dayOff = -1; hadDay = true; return ' '; })
    .replace(/오늘/g, ' ');
  s = s.replace(/(\d+)\s*시간\s*(?:(\d+)\s*분|(반))?\s*(?:쯤|정도)?\s*전(?:에|쯤)?/g, (_, h, m, half) => { t = now - (+h * 60 + (m ? +m : half ? 30 : 0)) * MIN; return ' '; })
    .replace(/(\d+)\s*분\s*(?:쯤|정도)?\s*전(?:에|쯤)?/g, (_, m) => { t = now - +m * MIN; return ' '; })
    .replace(/(?:조금|좀|방금)\s*전(?:에)?|방금|지금|이제\s*막|막(?=\s)/g, () => { nowWord = true; return ' '; })
    .replace(/\d+\s*(?:시간|분)\s*(?:반\s*)?(?:뒤|후|있다가|지나서)(?:에)?/g, ' ');
  const clocks = [];
  s = s.replace(/(오전|오후|아침|낮|점심|저녁|밤|새벽)?\s*(?:에\s*)?(\d{1,2})\s*시(?!간|작)\s*(?:(\d{1,2})\s*분|(반))?\s*(부터|에서|까지|쯤|경)?(?:에)?/g, (m0, mer, h, mi, half, post) => {
    if (+h > 24 || (mi && +mi > 59)) return m0;
    clocks.push({ mer: mer || '', h: +h, m: mi ? +mi : half ? 30 : 0, post: post || '' }); return ' '; })
    .replace(/(\d{1,2}):(\d{2})\s*(부터|에서|까지)?(?:에)?/g, (m0, h, mi, post) => { if (+h > 24 || +mi > 59) return m0; clocks.push({ mer: '', h: +h, m: +mi, post: post || '' }); return ' '; });
  let until = false;
  if (clocks.length) {
    const a = resolveClock(clocks[0], dayOff, now, hadDay);
    if (clocks.length > 1) {
      const c2 = { ...clocks[1] }; let b = resolveClock(c2, dayOff, now, hadDay);
      if (b <= a && !c2.mer) { for (const add of [12 * 3600e3, DAY]) if (b + add > a && b + add <= now + 5 * MIN) { b += add; break; } }
      if (b <= a && a - DAY < b) { t = a - DAY; t2 = b; } else { t = a; t2 = b; }
    } else if (clocks[0].post === '까지') { t2 = a; until = true; }
    else t = a;
  }
  let dayOnly = false;
  if (!clocks.length && hadDay && t == null) { t = now + dayOff * DAY; dayOnly = true; }
  return { t, t2, until, nowWord, hadDay, dayOnly, rest: s.replace(/\s+/g, ' ').trim() };
}
function takeDur(s) {
  let dur = null;
  s = s.replace(/(\d+)\s*시간\s*(?:(\d+)\s*분|(반))?\s*(?:동안|정도|쯤)?/, (_, h, m, half) => { dur = +h * 60 + (m ? +m : half ? 30 : 0); return ' '; });
  if (dur == null) s = s.replace(/(\d+)\s*분(?!유)\s*(?:동안|정도|쯤|간)?/, (_, m) => { dur = +m; return ' '; });
  return { dur, rest: s };
}
const NUM = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${ML}|${GR})?(?!\\s*(?:번|회|개월|일|살|명|개|킬로|키로|kg|cm|센티|센치|도|시|분|\\d|\\.))`);
function takeAmount(s) {
  const all = [...s.matchAll(new RegExp(NUM.source, 'g'))].map(m => ({ n: +m[1], unit: m[2] ? (new RegExp('^' + GR + '$').test(m[2]) ? 'g' : 'ml') : '', i: m.index }));
  if (!all.length) return null;
  const eat = s.search(/먹/); const before = eat >= 0 ? all.filter(a => a.i < eat) : [];
  return { ...(all.length > 1 && before.length ? before[before.length - 1] : all[0]), many: all.length > 1 };
}

// 종류 찾기: [종류, 정규식] — 앞에 있을수록 먼저 봄
const KIND_RX = [
  ['growth', /몸무게|체중|(?:^|\s)키(?:는|가)?\s*\d|신장\s*\d/],
  ['temp', /체온|(?:^|[^해])열(?=이|은|\s*\d)|\d{2}(?:\.\d)?\s*도/],
  ['med', new RegExp(`${MEDS.join('|')}|투약|(?:^|[^예계절])약(?!간|속|하)`)],
  ['diaper', /기저귀|소변|오줌|쉬야|쉬(?!었|는|고|워|운|면)|대변|응가|응아|똥|끙가|설사|묽은\s*변/],
  ['pump', /유축/],
  ['formula', /분유|젖병/],
  ['solid', /이유식|유아식|미음|퓨레|간식|떡뻥|(?:^|[^가-힣])죽(?=\s|을|도|이|$)|밥\s*(?:을\s*)?먹/],
  ['breast', /모유|직수|젖(?!병)|왼쪽|오른쪽|양쪽|왼\s*젖|오른\s*젖/],
  ['feed', /수유|맘마/],
  ['sleep', /낮잠|밤잠|잠(?!깐|시|자리)|잤|재웠|재움|수면|취침|기상|깼|깨어났|일어났|잔다|자요|자는\s*중|자고|꿈나라/],
  ['bath', /목욕|씻겼|씻었|씻김|샤워/],
];

function findKinds(s, foods) {
  const hits = [];
  for (const [k, rx] of KIND_RX) { const m = s.match(rx); if (m) hits.push({ k, i: m.index }); }
  const has = k => hits.some(h => h.k === k), drop = k => { const i = hits.findIndex(h => h.k === k); if (i >= 0) hits.splice(i, 1); };
  if (!has('solid') && /먹|줬|주었/.test(s)) { const f = foods.find(x => x.length > 1 && s.includes(x)) || (/(?:^|[^가-힣])배(?=\s|를|도|$)/.test(s) ? '배' : null); if (f && !has('formula') && !has('pump')) hits.push({ k: 'solid', i: s.indexOf(f) }); }
  if (has('pump')) drop('breast');
  if (has('pump') || has('formula') || has('breast')) drop('feed');
  if (has('temp') && !/\d/.test(s)) drop('temp');
  if (has('solid') || has('formula') || has('pump')) { const b = hits.find(h => h.k === 'breast'); if (b && !/모유|직수|젖|왼|오른|양쪽/.test(s)) drop('breast'); }
  const seen = new Set();   // 같은 자리에서 두 종류로 읽히면 먼저 본 것만
  return hits.filter(h => !seen.has(h.i) && seen.add(h.i)).sort((a, b) => a.i - b.i);
}

function parseOne(kind, clause, raw, C) {
  const { now, foods } = C, fail = why => ({ fail: why });
  const T = takeTime(clause, now); let s = T.rest;
  const span = (dur, t = T.t, t2 = T.t2) => {   // 시작·끝 정하기
    if (t != null && t2 != null) return { start: t, end: t2 };
    if (T.until && t2 != null) return dur != null ? { start: t2 - dur * MIN, end: t2 } : { start: null, end: t2 };
    if (t != null) return { start: t, end: dur != null ? t + dur * MIN : null };
    return dur != null ? { start: now - dur * MIN, end: now } : { start: now, end: null };
  };
  const check = it => {
    if (it.start == null) return fail('언제부터인지 같이 말해 주세요.');
    if (it.start > now + 5 * MIN || (it.end && it.end > now + 5 * MIN)) return fail('아직 오지 않은 시간이에요. 시간을 확인해 주세요.');
    if (it.end != null && it.end < it.start) return fail('끝난 시간이 시작보다 빨라요.');
    return it;
  };
  const mk = (o, label) => check({ type: 'log', kind, icon: ICON[kind], label, ...o });

  if (T.dayOnly && kind !== 'growth') return fail('몇 시인지 같이 말해 주세요. 예: 어제 밤 11시에 분유 100');
  if (kind === 'feed') {
    const am = takeAmount(takeDur(s).rest);
    if (am || new RegExp(ML).test(s)) kind = 'formula'; else return fail('모유인지 분유인지 같이 말해 주세요. 예: 분유 120 먹었어');
  }
  if (kind === 'growth') {
    const w = s.match(/(?:몸무게|체중)(?:는|가|이)?\s*(\d+(?:\.\d+)?)\s*(kg|킬로그램|킬로|키로|g|그램|그람)?/), h = s.match(/(?:(?:^|\s)키|신장)(?:는|가)?\s*(\d+(?:\.\d+)?)/);
    let wk = w ? +w[1] : null; const hc = h ? +h[1] : null;
    if (wk != null && (/^(g|그램|그람)$/.test(w[2] || '') || wk > 200)) wk = Math.round(wk) / 1000;
    if (wk == null && hc == null) return fail('키나 몸무게 숫자를 같이 말해 주세요. 예: 몸무게 6.2킬로');
    if ((wk != null && !(wk > 0 && wk <= 150)) || (hc != null && !(hc > 0 && hc <= 250))) return fail('키·몸무게 숫자를 다시 확인해 주세요.');
    const at = T.t ?? now; if (at > now + 5 * MIN) return fail('아직 오지 않은 날이에요.');
    return { type: 'growth', icon: ICON.growth, kind: 'growth', start: at, day: dayKey(at), w: wk, h: hc, label: [hc != null ? `키 ${hc}cm` : '', wk != null ? `몸무게 ${wk}kg` : ''].filter(Boolean).join(' · ') };
  }
  if (kind === 'temp') {
    const m = s.match(/(?:^|[^\d.])((?:3[4-9]|4[0-3])(?:\.\d+)?)\s*도/) || s.match(/(?:체온|열)[^\d]{0,6}(\d{2}(?:\.\d+)?)/); const v = m ? +m[1] : NaN;
    if (!(v >= 30 && v <= 45)) return fail('체온을 다시 확인해 주세요. 예: 체온 37.5도');
    return mk({ ...span(null), end: null, val: Math.round(v * 10) / 10 }, `체온 ${Math.round(v * 10) / 10}℃`);
  }
  if (kind === 'diaper') {
    const pee = /소변|오줌|쉬/.test(s), poo = /대변|응가|응아|똥|끙가|설사|묽은\s*변/.test(s) || /둘\s*다/.test(s);
    const dia = (pee && poo) || /둘\s*다/.test(s) ? 'both' : poo ? 'poo' : 'pee';
    const memo = /설사/.test(s) ? '설사' : /묽은/.test(s) ? '묽은 변' : null;
    return mk({ ...span(null), end: null, dia, memo }, `기저귀 ${{ pee: '소변', poo: '대변', both: '소변+대변' }[dia]}`);
  }
  if (kind === 'med') {
    const names = MEDS.filter((n, i) => s.includes(n) && !MEDS.some((o, j) => j !== i && o.includes(n) && s.includes(o)));
    const am = s.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${ML}|방울|알|포|정)`));
    const det = [names.map(n => n === '비타민d' ? '비타민D' : n).join(', '), am ? `${am[1]}${new RegExp('^' + ML + '$').test(am[2]) ? 'ml' : am[2]}` : ''].filter(Boolean).join(' ') || null;
    return mk({ ...span(null), end: null, det }, `투약${det ? ' ' + det : ''}`);
  }
  if (kind === 'breast') {
    let L = 0, R = 0, last = null;
    const both = s.match(/(?:양쪽|양\s*쪽|왼쪽\s*오른쪽|오른쪽\s*왼쪽|좌우)\s*(?:다|모두|각각|각)?\s*(\d+)\s*분\s*(?:씩)?/);
    if (both) { L = R = +both[1]; last = /오른쪽\s*왼쪽/.test(both[0]) ? 'L' : 'R'; s = s.replace(both[0], ' '); }
    else {
      const side = /(왼쪽|왼|오른쪽|오른)\s*(?:젖|가슴)?\s*(?:에서|으로|은|는|만|을)?\s*(\d+)\s*분/g; let m;
      while ((m = side.exec(s))) { if (m[1][0] === '왼') { L += +m[2]; last = 'L'; } else { R += +m[2]; last = 'R'; } }
      s = s.replace(side, ' ');
      if (!L && !R) { const d = takeDur(s); if (d.dur != null) {
        const only = /왼/.test(s) && !/오른/.test(s) ? 'L' : /오른/.test(s) && !/왼/.test(s) ? 'R' : null;
        if (!only) return fail('어느 쪽으로 먹였는지 같이 말해 주세요. 예: 왼쪽 10분 오른쪽 10분, 양쪽 10분씩');
        if (only === 'L') L = d.dur; else R = d.dur; last = only; } }
    }
    if (L > 180 || R > 180) return fail('수유 시간(분)을 다시 확인해 주세요.');
    const tot = L + R, sp = span(tot || null);
    const label = tot ? `모유 ${[L ? `왼쪽 ${L}분` : '', R ? `오른쪽 ${R}분` : ''].filter(Boolean).join(' · ')}` : '모유수유';
    return mk({ ...sp, L, R, last }, label);
  }
  if (kind === 'sleep') {
    const wake = /깼|깨어났|일어났|기상/.test(s), fell = /잠들|자기\s*시작|재웠|재움|잔다|자요|자는\s*중|자고\s*있|자고있|코\s*자|꿈나라|잠\s*시작|취침/.test(s);
    const d = takeDur(s);
    if (T.t != null && T.t2 != null) { if (T.t2 - T.t > DAY) return fail('수면 시간을 다시 확인해 주세요.'); return mk({ start: T.t, end: T.t2 }, `수면 ${hm((T.t2 - T.t) / MIN)}`); }
    if (d.dur != null) {
      if (d.dur > 24 * 60) return fail('수면 시간을 다시 확인해 주세요.');
      const sp = T.until && T.t2 != null ? { start: T.t2 - d.dur * MIN, end: T.t2 } : wake && T.t != null ? { start: T.t - d.dur * MIN, end: T.t } : span(d.dur);
      return mk(sp, `수면 ${hm(d.dur)}`);
    }
    if (wake) return { type: 'sleepEnd', kind: 'sleep', icon: ICON.sleep, start: T.t ?? now, label: '수면 끝' };
    if (fell) return { type: 'sleepStart', kind: 'sleep', icon: ICON.sleep, start: T.t ?? now, label: '수면 타이머 시작' };
    return fail('얼마나 잤는지 같이 말해 주세요. 예: 2시간 잤어, 1시부터 3시까지 잤어, 지금 잠들었어');
  }
  if (kind === 'bath') { const d = takeDur(s); if (d.dur != null && d.dur > 180) return fail('목욕 시간을 다시 확인해 주세요.'); return mk(span(d.dur), `목욕${d.dur ? ' ' + hm(d.dur) : ''}`); }

  // 분유 · 유축 모유 · 유축하기 · 이유식: 양과 걸린 시간
  if (kind === 'pump' && /먹|수유|줬|주었/.test(s)) kind = 'pumped';
  const d = takeDur(s), am = takeAmount(d.rest);
  if (kind === 'solid') {
    const fs = [...new Set(foods.filter(x => x === '배' ? /(?:^|[^가-힣])배(?=\s|를|도|$)/.test(s) : s.includes(x)))].filter((x, _, a) => !a.some(o => o !== x && o.includes(x)));
    const react = /안\s*먹|거부|뱉|못\s*먹/.test(s) ? 'no' : /잘\s*먹|다\s*먹|완밥|싹싹|맛있게/.test(s) ? 'like' : /조금|반만|남겼|남김|보통/.test(s) ? 'ok' : '';
    if (am && am.n > 1000) return fail('양을 다시 확인해 주세요.');
    const unit = am && am.unit === 'g' ? 'g' : 'ml';
    return mk({ ...span(d.dur), foods: fs, unit, react, ml: am ? Math.round(am.n) : null },
      `이유식${fs.length ? ' ' + fs.join(', ') : ''}${am ? ` ${Math.round(am.n)}${unit}` : ''}${react ? { like: ' · 잘 먹음', ok: ' · 보통', no: ' · 안 먹음' }[react] : ''}`);
  }
  if (am && am.unit === 'g') return fail('양을 ml로 말해 주세요. 예: 분유 120');
  if (am && !am.many && /반만|절반|남겼|남김|남기/.test(s)) return fail('실제로 먹은 양을 말해 주세요. 예: 분유 80 먹었어');
  const max = kind === 'pump' ? 1000 : 500;
  if (am && !(am.n > 0 && am.n <= max)) return fail(`양(${am.n}ml)을 다시 확인해 주세요.`);
  const name = { formula: '분유', pumped: '유축 모유', pump: '유축' }[kind];
  return mk({ ...span(d.dur), ml: am ? Math.round(am.n) : null }, `${name}${am ? ` ${Math.round(am.n)}ml` : ''}${d.dur ? ` · ${hm(d.dur)}` : ''}`);
}

// 말한 문장 → { items: [기록거리], fails: [이유], babyId }
export function parseVoice(text, opts = {}) {
  const now = opts.now ?? Date.now(), raw = String(text || '').trim();
  const foods = [...new Set([...(opts.foods || []), ...FOODS0].map(x => String(x).toLowerCase()))].sort((a, b) => b.length - a.length);
  const out = { items: [], fails: [], babyId: null, text: raw };
  if (!raw) return out;
  let body = raw;
  for (const b of opts.babies || []) for (const n of [...new Set((b.names || []).filter(Boolean))].sort((x, y) => y.length - x.length)) {   // "지아야 …" 떼기, 다른 아기 이름이면 그 아기로
    const m = body.match(new RegExp(`^\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:아|야|이는|이가|이|는|가|,)?(?=\\s|,|$)\\s*,?\\s*`));
    if (m && !out.babyId) { out.babyId = b.id; body = body.slice(m[0].length); }
  }
  const note = body.match(/^\s*(?:메모|일기)\s*(?:[:：,]|는|로)?\s*([\s\S]+)$/);
  if (note && note[1].trim()) { out.items.push({ type: 'log', kind: 'note', icon: ICON.note, start: now, end: null, memo: note[1].trim().slice(0, 2000), label: '메모·일기', when: '지금' }); return out; }
  let s = normalize(body);
  if (!s) return out;
  s = s.replace(/자고\s+(일어났|깼|있)/g, '자고$1');
  const C = { now, foods };
  // 문장 나누기: "…먹고 …했어", "…, …", "그리고"
  let clauses = s.replace(/([가-힣])고\s+(?=\S)/g, '$1\u0001').split(/\s*(?:,|그리고|그\s*다음에|그다음에|다음에|하고\s*나서|고\s*나서)\s*|\u0001/).map(x => x.trim()).filter(Boolean);
  const parts = [];
  for (const c of clauses) {
    const ks = findKinds(c, foods);
    if (!ks.length) { if (parts.length) parts[parts.length - 1].text += ' ' + c; else parts.push({ text: c, kind: null }); continue; }
    if (parts.length && parts[parts.length - 1].kind == null) { parts[parts.length - 1].text += ' ' + c; parts[parts.length - 1].kind = ks[0].k; if (ks.length === 1) continue; parts.pop(); const pre = s.slice(0, s.indexOf(c)); ks.forEach((k, i) => parts.push({ text: (i ? '' : pre + ' ') + c.slice(i ? k.i : 0, ks[i + 1] ? ks[i + 1].i : undefined), kind: k.k })); continue; }
    ks.forEach((k, i) => parts.push({ text: c.slice(i ? k.i : 0, ks[i + 1] ? ks[i + 1].i : undefined), kind: k.k }));
  }
  if (!parts.some(p => p.kind)) {
    out.fails.push(/\d/.test(s) && /먹/.test(s) ? '무엇을 먹었는지 같이 말해 주세요. 예: 분유 120 먹었어' : '무엇을 기록할지 못 알아들었어요. 예: 분유 120 먹었어, 응가했어, 2시간 잤어');
    return out;
  }
  // 시간을 한 번만 말했으면 모든 기록에 같은 시간 ("세 시에 분유 먹고 응가했어")
  const timed = parts.map(p => { const T = takeTime(p.text, now); return T.t != null || T.t2 != null; });
  const lead = timed.filter(Boolean).length === 1 && timed[0] ? leadTime(parts[0].text) : '';
  parts.forEach((p, i) => {
    if (!p.kind) return;
    const r = parseOne(p.kind, i && lead ? lead + ' ' + p.text : p.text, raw, C);
    if (r.fail) out.fails.push(r.fail); else out.items.push({ ...r, when: r.type === 'growth' ? (r.day === dayKey(now) ? '오늘' : whenLabel(r.start, now).split(' ')[0]) : whenLabel(r.start, now) });
  });
  return out;
}
// 문장 맨 앞의 시간 표현만 떼어 옴 (뒤 문장에 물려줄 것)
function leadTime(s) {
  const m = s.match(/^(?:\s*(?:그저께|그제|엊그제|어젯밤|어제|어저께|오늘|오전|오후|아침|낮|점심|저녁|밤|새벽|\d+\s*시간(?:\s*\d+\s*분|\s*반)?\s*전(?:에)?|\d+\s*분\s*전(?:에)?|\d{1,2}\s*시(?!간)(?:\s*\d{1,2}\s*분|\s*반)?(?:쯤|경)?(?:에)?|\d{1,2}:\d{2}(?:에)?))+/);
  return m ? m[0].trim() : '';
}
// 말이 끝난 것처럼 보이는지 (자동 기록은 이럴 때만)
export const looksDone = t => /(어|아|여|요|다|음|함|네|지|죠|줘|임|ㅁ)\s*[.!~]*\s*$/.test(String(t || '').trim());
