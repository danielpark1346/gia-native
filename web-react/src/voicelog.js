/* 말로 기록: "분유 120 먹었어" 같은 말을 정해진 규칙으로 읽어서 기록거리로 바꿈 (AI 없음, 서버 안 감).
   - 시간을 말하지 않으면 '지금'. "30분 전", "세 시에", "어제 밤 11시", "1시부터 3시까지"는 그 시간으로.
   - 헷갈리는 말(아까·아침에·어제 3시·양쪽 20분…)은 추측하지 않고 fails에 '무엇을 더 말해 달라'를 담음.
   - 하지 않은 일("안 먹었어"), 아직 안 한 일("먹일 거야"), 질문("얼마나 먹었지")은 기록하지 않음.
   - 시각은 앱과 같이 한국 시간(KST) 기준으로 계산.
   - 예전 아이폰에서도 돌아가야 하므로 정규식 뒤돌아보기는 쓰지 않음 (test/voicelog.test.mjs 가 지킴). */
const KST = 9 * 3600e3, MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const SINO = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
const NAT1 = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
const NAT10 = { 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 열: 10 };
const D = '일이삼사오육륙칠팔구';
// 한자어 숫자 뒤에 올 수 있는 단위. 뒤쪽 묶음(도·시·시간·월·일)은 '이 시간', '이 도'처럼 다른 말일 수 있어 두 글자 이상 숫자에만
const UNIT_A = 'ml|미리\\s*리터|밀리\\s*리터|미리|밀리|엠엘|씨씨|cc|시시|분(?!유)|그램|그람|g(?![a-z])|킬로\\s*그램|킬로|키로|kg|센티\\s*미터|센티|센치|cm|회|개월|부(?=\\s|$|야|예|요|입|임|였)';
const UNIT_B = '도|시간|시(?!작)|월|일(?=\\s|에|날|$)';
const UNIT = `(?:${UNIT_A}|${UNIT_B})`;
const COUNTER = '시간|시(?!작|럽|금|도|원|장|댁)|번|개(?!월|인)|숟가락|숟갈|숟|스푼|방울|알|포|병|통|팩|그릇|입|모금|컵|봉지|봉|끼|장|살|달';
const MER = '오전|오후|아침|낮|점심|저녁|밤|새벽|한밤중';
const ICON = { breast: '🤱', formula: '🍼', pumped: '🥛', pump: '💧', solid: '🥣', diaper: '🧷', sleep: '😴', bath: '🛁', temp: '🌡️', med: '💊', note: '📝', growth: '📏' };
const MEDS = ['해열제', '타이레놀', '챔프', '부루펜', '맥시부펜', '세토펜', '써스펜', '이부프로펜', '덱시부프로펜', '아세트아미노펜', '유산균', '비타민d', '비타민', '영양제', '철분제', '철분', '아연', '항생제', '정장제', '지사제', '소화제', '진통제', '항히스타민제',
  '감기약', '콧물약', '기침약', '가래약', '변비약', '설사약', '알레르기약', '알러지약', '비염약', '장약', '물약', '가루약', '한약', '코약', '피부약', '멀미약', '구충제', '연고', '안약', '좌약', '시럽', '네뷸라이저', '네블라이저', '호흡기 치료'];
const FOODS0 = ['쌀미음', '미음', '죽', '퓨레', '소고기', '닭고기', '돼지고기', '흰살생선', '생선', '대구살', '연어', '애호박', '브로콜리', '단호박', '고구마', '감자', '당근', '양배추', '시금치', '비트', '무', '오이', '양파', '버섯', '완두콩', '콩', '옥수수', '토마토',
  '사과', '배', '바나나', '딸기', '블루베리', '귤', '수박', '포도', '키위', '망고', '복숭아', '자두', '달걀노른자', '달걀', '계란', '노른자', '두부', '오트밀', '청경채', '아보카도', '요거트', '요구르트', '치즈', '떡뻥', '과자', '빵', '국수', '우유', '두유', '주스', '보리차', '물', '김', '국'];
const F = {
  what: '무엇을 기록할지 못 알아들었어요. 예: 분유 120 먹었어, 응가했어, 2시간 잤어',
  whatAte: '무엇을 먹었는지 같이 말해 주세요. 예: 분유 120 먹었어',
  whichFeed: '모유인지 분유인지 같이 말해 주세요. 예: 분유 120 먹었어',
  whichBottle: '분유인지 유축 모유인지 같이 말해 주세요. 예: 분유 120 먹었어',
  side: '어느 쪽으로 먹였는지 같이 말해 주세요. 예: 왼쪽 10분 오른쪽 10분, 양쪽 10분씩',
  bothHow: '양쪽 각각인지 합쳐서인지 같이 말해 주세요. 예: 양쪽 10분씩, 양쪽 합쳐서 20분',
  breastUnit: '몇 분 먹였는지, 유축한 모유라면 몇 ml인지 말해 주세요. 예: 왼쪽 10분, 유축 모유 80',
  breastLen: '수유 시간(분)을 다시 확인해 주세요.',
  actual: '실제로 먹은 양을 말해 주세요. 예: 분유 80 먹었어',
  prepOnly: '먹은 양을 말해 주세요. 예: 분유 120 타서 80 먹었어',
  amount1: '먹은 양을 하나만 말해 주세요. 예: 분유 120 먹었어',
  total: '하루 합계는 기록하지 않아요. 한 번에 먹은 양을 말해 주세요. 예: 분유 120 먹었어',
  habit: '평소 이야기는 기록하지 않아요. 방금 한 일을 말해 주세요. 예: 분유 120 먹었어',
  amountCheck: '양을 다시 확인해 주세요.',
  ml: '양을 ml로 말해 주세요. 예: 분유 120',
  one: '한 번에 하나씩 말해 주세요. 예: 3시에 분유 120 먹었어',
  vague: '몇 시쯤인지 같이 말해 주세요. 예: 30분 전에 응가했어, 오후 2시에 분유 120',
  dayOnly: '몇 시인지 같이 말해 주세요. 예: 어제 밤 11시에 분유 100',
  ampm: '오전인지 오후인지 같이 말해 주세요. 예: 어제 오후 3시에 분유 100',
  notYet: '아직 오지 않은 시간이에요. 시간을 확인해 주세요.',
  timeCheck: '시간을 다시 확인해 주세요.',
  future: '아직 하지 않은 일은 기록하지 않아요. 하고 나서 말해 주세요.',
  ongoing: '다 끝난 뒤에 말해 주세요. 예: 분유 120 먹었어',
  neg: '하지 않은 일은 기록하지 않아요.',
  question: '질문에는 아직 답하지 못해요. 기록할 내용을 말해 주세요. 예: 분유 120 먹었어',
  unsure: '확실한 내용만 기록해요. 확인한 뒤에 다시 말해 주세요.',
  fix: '고쳐 말한 것 같아요. 한 번 더 말해 주세요.',
  del: '지우거나 고치는 건 오늘 탭에서 그 기록을 눌러서 해 주세요.',
  sleepHow: '얼마나 잤는지 같이 말해 주세요. 예: 2시간 잤어, 1시부터 3시까지 잤어, 지금 잠들었어',
  sleepFrom: '언제부터 잤는지 같이 말해 주세요. 예: 1시부터 3시까지 잤어',
  sleepLen: '수면 시간을 다시 확인해 주세요.',
  noTimer: '수면 타이머가 꺼져 있어요. "2시간 잤어"처럼 얼마나 잤는지 말해 주세요.',
  timerOn: '수면 타이머가 이미 켜져 있어요. 깼으면 "방금 깼어"라고 말해 주세요.',
  wakeCount: '몇 번 깼는지는 메모로 남겨 주세요. 예: 메모 밤에 두 번 깼어',
  temp: '체온을 다시 확인해 주세요. 예: 체온 37.5도',
  tempNum: '체온 숫자를 같이 말해 주세요. 예: 체온 37.5도',
  tempOrAmount: n => `${n}이 체온인지 먹은 양인지 헷갈려요. "분유 ${n} 먹었어"나 "체온 ${n}도"처럼 말해 주세요.`,
  growth: '키나 몸무게 숫자를 같이 말해 주세요. 예: 몸무게 6.2킬로',
  growthCheck: '키·몸무게 숫자를 다시 확인해 주세요.',
  growthDay: '아직 오지 않은 날이에요.',
  head: '머리둘레는 아직 말로 기록할 수 없어요.',
  baby1: '아기 한 명씩 말해 주세요.',
  babyName: '어느 아기인지 이름으로 말해 주세요.',
  start: '언제부터인지 같이 말해 주세요.',
  endBefore: '끝난 시간이 시작보다 빨라요.',
  earlier: '앞에 말한 기록이 몇 시였는지도 같이 말해 주세요. 예: 2시에 분유 먹고 3시에 응가했어',
  bathLen: '목욕 시간을 다시 확인해 주세요.',
  durCheck: '걸린 시간을 다시 확인해 주세요.',
};

function sinoNum(w) {
  let total = 0, cur = 0, last = 1e4;
  for (const ch of w) {
    if (ch in SINO) { if (cur) return null; cur = SINO[ch]; if (!cur && w.length > 1) return null; continue; }
    const u = ch === '천' ? 1000 : ch === '백' ? 100 : ch === '십' ? 10 : 0;
    if (!u || u >= last) return null;
    total += (cur || 1) * u; cur = 0; last = u;
  }
  return total + cur;
}
function natNum(w) {
  w = w.replace(/\s+/g, ''); let n = 0;
  for (const k of Object.keys(NAT10)) if (w.startsWith(k)) { n = NAT10[k]; w = w.slice(k.length); break; }
  if (!w) return n || null;
  return w in NAT1 ? n + NAT1[w] : null;
}
// 음성 인식이 자주 틀리게 받아쓰는 낱말·띄어쓰기 바로잡기
const ALIAS = [
  [/분류|분뉴/g, '분유'], [/유출|유측/g, '유축'], [/응아|엉가|응까|끙가|끙아/g, '응가'], [/귀저귀|기저기|기져귀|귀저기|기저궤|기저구/g, '기저귀'],
  [/해열재|해열\s+제/g, '해열제'], [/채온/g, '체온'], [/이유\s+식/g, '이유식'], [/유아\s+식/g, '유아식'],
  [/(?:왼|왠|웬)\s*쪽/g, '왼쪽'], [/(?:오른|올은)\s*쪽/g, '오른쪽'], [/양\s+쪽/g, '양쪽'], [/왼\s*(?=젖|가슴)/g, '왼쪽 '], [/오른\s*(?=젖|가슴)/g, '오른쪽 '],
  [/먹엿|멕였|맥였|머겼/g, '먹였'], [/먹엇|머겄/g, '먹었'], [/잣(?=어|다|음|네|는데|고|지)/g, '잤'], [/(?:깻|꺴)(?=어|다|음|네|는데|고|지)/g, '깼'], [/쌋(?=어|다|음|네|는데|고|지)/g, '쌌'],
  [/모유\s+수유/g, '모유수유'], [/낮\s+잠/g, '낮잠'], [/밤\s+잠/g, '밤잠'], [/몸\s+무게/g, '몸무게'], [/쉬\s+야/g, '쉬야'], [/((?:응가|똥|쉬야|쉬|오줌|소변|대변)(?:을|를)?\s*)샀/g, '$1쌌'], [/까까/g, '과자'], [/코코\s*낸내|낸내/g, '잠'], [/비타민\s*(?:디|d)(?![a-z가-힣])/g, '비타민d'],
];
const NAT_RX = new RegExp(`(^|[^가-힣])((?:열|스물|스무|서른|마흔|쉰)\\s*(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)?|한|두|세|네|다섯|여섯|일곱|여덟|아홉)\\s*(${COUNTER})`, 'g');
const JOIN_RX = new RegExp(`([${D}]?[천백십])\\s+(?=[${D}]?[천백십]|[${D}](?=\\s*(?:${UNIT})|\\s|$))`, 'g');
const SINO_RX = new RegExp(`(^|[^가-힣\\d])([영공${D}십백천]+)(?=\\s*(${UNIT_A})|\\s*(${UNIT_B})|\\s|$|을|를|쯤|씩|만\\s|이나|밖에|정도|은\\s|는\\s|이\\s|가\\s)`, 'g');
const POINT_RX = new RegExp(`(\\d+|[${D}영공])\\s*점\\s*([\\d${D}영공]{1,2})(?=\\s*${UNIT}|\\s|$)`, 'g');

// 한글 숫자·단위를 한 가지 꼴로: "백이십 미리" → "120ml", "세 시 반" → "3시 반", "삼십칠 점 오 도" → "37.5도"
export function normalize(text) {
  let s = ' ' + String(text || '').toLowerCase().replace(/[“”"'`‘’]/g, '').replace(/[!?…·]+/g, ' ').replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/[.,]/g, (m, i, t) => /\d/.test(t[i - 1] || '') && /\d/.test(t[i + 1] || '') ? m : ' , ').replace(/\s+/g, ' ') + ' ';
  for (const [rx, to] of ALIAS) s = s.replace(rx, to);
  s = s.replace(/반\s*시간/g, '30분');
  s = s.replace(NAT_RX, (m, p, w, u) => { const n = natNum(w); return n == null ? m : p + n + u; });
  for (let k = 0; k < 3; k++) s = s.replace(JOIN_RX, '$1');
  s = s.replace(SINO_RX, (m, p, w, ua, ub) => {
    if (w === '백일' || w === '천일') return m;
    if (!ua && !ub && !/[십백천]/.test(w)) return m;      // 단위도 없고 한 자리면 숫자가 아닐 수 있음 ('이', '오')
    if (ub && w.length === 1) return m;                    // '이 시간', '이 도'
    const n = sinoNum(w); return n == null ? m : p + n; });
  s = s.replace(POINT_RX, (m, a, b) => `${/\d/.test(a) ? a : SINO[a]}.${[...b].map(ch => ch in SINO ? SINO[ch] : ch).join('')}`);
  s = s.replace(/(\d+)\s*도\s*(\d)\s*부/g, '$1.$2도');
  s = s.replace(/(\d)\s+(시간|분(?!유)|시(?!작)|도(?=\s|$|야|예|요|였|입|까지|라)|번|개월|월(?=\s|$))/g, '$1$2');
  s = s.replace(/(\d)\s*(?:mg|밀리\s*그램|미리\s*그램)(?![a-z])/g, '$1mg');
  s = s.replace(/(\d)\s*(?:ml|㎖|미리\s*리터|밀리\s*리터|미리|밀리|엠엘|씨씨|cc|시시)(?![a-z])/g, '$1ml')
    .replace(/(\d)\s*(?:킬로\s*그램|키로\s*그램|킬로|키로|kg|㎏|케이지)(?![a-z])/g, '$1kg')
    .replace(/(\d)\s*(?:그램|그람|g)(?![a-z])/g, '$1g')
    .replace(/(\d)\s*(?:센티\s*미터|센치\s*미터|센티|센치|cm|㎝)(?![a-z])/g, '$1cm')
    .replace(/(\d)\s*(?:도씨|℃|°c|°)/g, '$1도');
  s = s.replace(new RegExp(`(\\d|시|분|반)\\s*[~∼～〜–—-]\\s*(?=(?:${MER})?\\s*\\d)`, 'g'), '$1부터 ').replace(/[~∼～〜]/g, ' ');
  s = s.replace(/(^|\s)(?:한|대략|대충|거의|얼추)\s+(?=\d)/g, '$1')
    .replace(/(^|\s)약\s+(?=\d+(?:\.\d+)?\s*(?:시간|분(?!유)|번|kg|cm|g(?![a-z])|도))/g, '$1')
    .replace(/(^|\s)약\s+(?=(\d+))/g, (m, p, n) => +n > 30 ? p : m)
    .replace(/((?:분유|유축|모유|이유식|수유|젖병|우유)[^,]*?\s)약\s+(?=\d)/g, '$1');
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
const dayLabel = (ms, now) => { const dd = Math.round((kday0(now) - kday0(ms)) / DAY), p = kparts(ms); return dd <= 0 ? '오늘' : dd === 1 ? '어제' : dd === 2 ? '그저께' : `${p.m + 1}월 ${p.d}일`; };
const num = n => String(Math.round(n * 10) / 10);

/* ---------- 시간 읽기 ---------- */
// 시계 시각 → 가능한 '시'(0~23) 목록. next: '밤 12시·밤 2시'처럼 말한 날의 다음 날 새벽 / bare: 오전·오후를 말하지 않음
function hours24(c) {
  const h = c.h, mer = c.mer;
  if (mer) {
    if (/오전|아침|새벽/.test(mer)) return { H: [h === 12 ? 0 : h] };
    if (/밤|한밤중/.test(mer)) return h === 12 || h <= 5 ? { H: [h % 12], next: true } : { H: [h < 12 ? h + 12 : h] };
    if (mer === '저녁') return h === 12 ? { H: [0], next: true } : { H: [h < 12 ? h + 12 : h] };
    if (/낮|점심/.test(mer)) return { H: [h >= 1 && h <= 6 ? h + 12 : h] };
    return { H: [h < 12 ? h + 12 : h] };   // 오후
  }
  if (h === 24) return { H: [0], next: true };
  if (h === 0 || h >= 13) return { H: [h] };
  return { H: [h % 12, h % 12 + 12], bare: true };
}
function cands(c, now) {
  const { H, next, bare } = hours24(c), base = kday0(now), out = [];
  const days = c.day != null ? [c.day + (next ? 1 : 0)] : c.float ? c.float.map(d => d + (next ? 1 : 0)) : next ? [1, 0, -1] : [0, -1];
  for (const d of days) for (const h of H) out.push(base + d * DAY + h * HOUR + c.m * MIN - c.minus * MIN);
  return { list: out, bare: !!bare };
}
function resolve1(c, now) {
  const { list, bare } = cands(c, now), ok = list.filter(t => t <= now + 5 * MIN);
  if (c.day != null && c.day < 0 && bare) return { ask: 'ampm' };
  if (!ok.length) return { ask: 'future' };
  return { t: Math.max(...ok) };
}
// "1시부터 3시까지": 끝이 지금보다 뒤가 아니고, 길이가 가장 짧고, 그중 가장 최근인 짝
function resolve2(a, b, now) {
  if (b.day == null && a.day != null) b.float = [a.day, a.day + 1];
  const A = cands(a, now), B = cands(b, now), lim = now + 5 * MIN; let best = null, tie = false;
  for (const x of A.list) for (const y of B.list) {
    if (y > lim || y <= x || y - x > DAY) continue;
    if (!best || y - x < best.d) { best = { x, y, d: y - x }; tie = false; }
    else if (y - x === best.d) { if (kparts(x).h !== kparts(best.x).h) tie = true; if (y > best.y) best = { x, y, d: y - x }; }
  }
  if (!best) return { ask: 'future' };
  if (tie && a.day != null && a.day < 0 && A.bare) return { ask: 'ampm' };
  return { t: best.x, t2: best.y };
}
const NOW_PERIOD = { 새벽: [0, 7], 아침: [5, 12], 오전: [0, 13], 낮: [11, 18], 점심: [11, 15], 오후: [12, 24], 저녁: [17, 23], 밤: [19, 24], 한밤중: [22, 24] };

// 시간 표현을 떼어내고 { t(시각), t2(끝 시각), since(…부터), until(…까지), marked(범위를 분명히 말함), nowWord, vague, ask, dayOff, dayOnly, future, rest(나머지 글) }
function takeTime(src, now) {
  let s = src; const toks = [];
  const eat = (rx, fn, pre) => { s = s.replace(rx, (...a) => {
    const m = a[0], i = a[a.length - 2], p = pre ? a[1] || '' : '', tok = fn(a, a[a.length - 1].slice(i + m.length));
    if (!tok) return m; tok.i = i + p.length + (m.length - p.length - m.slice(p.length).trimStart().length); toks.push(tok);
    const keep = tok.keep || ''; return p + ' '.repeat(m.length - p.length - keep.length) + keep; }); };
  const today0 = kday0(now), P0 = kparts(now);
  eat(/(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:날)?(?:에)?/g, a => { const mo = +a[1], d = +a[2]; if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let base = Date.UTC(P0.y, mo - 1, d) - KST; if (base > today0) base = Date.UTC(P0.y - 1, mo - 1, d) - KST; return { type: 'day', off: Math.round((base - today0) / DAY) }; });
  eat(/(\d+)\s*일\s*전(?:에)?/g, a => ({ type: 'day', off: -a[1] }));
  eat(/(^|[^\d.])(\d{1,2})\s*일(?:날)?(?:에는|에|엔)?(?=\s|,|$)(?!\s*(?:동안|째|간|만에|됐|된|지났|차|정도|쯤))/g, a => { const d = +a[2]; if (d < 1 || d > 31) return null;
    let base = Date.UTC(P0.y, P0.m, d) - KST; if (base > today0) base = Date.UTC(P0.y, P0.m - 1, d) - KST; return { type: 'day', off: Math.round((base - today0) / DAY) }; }, true);
  eat(/(?:지난|저번|이번)?\s*(?:주\s*)?[월화수목금토일]요일(?:에|날)?|주말(?:에)?/g, () => ({ type: 'vague' }));
  eat(/그저께|그제|엊그제|그끄저께/g, () => ({ type: 'day', off: -2 }));
  eat(/어젯밤|어제\s*밤|간밤|지난\s*밤/g, () => ({ type: 'day', off: -1, keep: '밤' }));
  eat(/어제|어저께/g, () => ({ type: 'day', off: -1 }));
  eat(/오늘/g, () => ({ type: 'day', off: 0 }));
  eat(/내일|모레|다음\s*(?:주|달)/g, () => ({ type: 'future' }));
  eat(/지난\s*주|저번\s*주|지난\s*달|저번\s*달|며칠\s*전(?:에)?|몇\s*일\s*전(?:에)?/g, () => ({ type: 'vague' }));
  const POST = '(부터|에서|까지|쯤|경|즈음)?(?:에는|에|엔)?';
  eat(new RegExp(`(${MER})?\\s*(?:에\\s*)?(\\d{1,2})\\s*시(?!간|작)\\s*(?:(\\d{1,2})\\s*분\\s*전(?!부|혀|체)|(\\d{1,2})\\s*분(?!유)|(반))?\\s*(?:정각)?\\s*${POST}`, 'g'), a => {
    const h = +a[2], minus = a[3] ? +a[3] : 0, mi = a[4] ? +a[4] : a[5] ? 30 : 0;
    if (h > 24 || mi > 59 || minus > 59) return null;
    return { type: 'clock', mer: a[1] || '', h, m: mi, minus, post: a[6] || '' }; });
  eat(new RegExp(`(${MER})?\\s*(\\d{1,2}):(\\d{2})\\s*${POST}`, 'g'), a => { const h = +a[2], mi = +a[3]; if (h > 24 || mi > 59) return null; return { type: 'clock', mer: a[1] || '', h, m: mi, minus: 0, post: a[4] || '' }; });
  eat(new RegExp(`정오\\s*${POST}`, 'g'), a => ({ type: 'clock', mer: '낮', h: 12, m: 0, minus: 0, post: a[1] || '' }));
  eat(new RegExp(`자정\\s*${POST}`, 'g'), a => ({ type: 'clock', mer: '밤', h: 12, m: 0, minus: 0, post: a[1] || '' }));
  const FZ = '(?:쯤|정도|가량|여)?', AGO = '(?:이나\\s*)?(?:됐|되었|됨|지났|지남|넘었|넘음|이야|째)';
  eat(new RegExp(`지\\s*(?:벌써\\s*)?(\\d+)\\s*시간\\s*(?:(\\d+)\\s*분|(반))?\\s*${FZ}\\s*${AGO}`, 'g'), a => ({ type: 'rel', min: +a[1] * 60 + (a[2] ? +a[2] : a[3] ? 30 : 0), post: '' }));
  eat(new RegExp(`지\\s*(?:벌써\\s*)?(\\d+)\\s*분\\s*${FZ}\\s*${AGO}`, 'g'), a => ({ type: 'rel', min: +a[1], post: '' }));
  eat(new RegExp(`(\\d+)\\s*시간\\s*(?:(\\d+)\\s*분|(반))?\\s*${FZ}\\s*전(?!부|혀|체|반|화|자)\\s*(?:쯤)?\\s*(부터|까지)?(?:에는|에|엔)?`, 'g'), a => ({ type: 'rel', min: +a[1] * 60 + (a[2] ? +a[2] : a[3] ? 30 : 0), post: a[4] || '' }));
  eat(new RegExp(`(\\d+)\\s*분\\s*${FZ}\\s*전(?!부|혀|체|반|화|자)\\s*(?:쯤)?\\s*(부터|까지)?(?:에는|에|엔)?`, 'g'), a => ({ type: 'rel', min: +a[1], post: a[2] || '' }));
  s = s.replace(/\d+\s*(?:시간|분)\s*(?:반\s*)?(?:뒤|후|있다가|이따가|지나서)(?:에)?/g, m => ' '.repeat(m.length));
  eat(/(?:지금|방금|현재)\s*까지/g, () => ({ type: 'untilNow' }));
  eat(/(?:조금|좀|방금)\s*전(?!부|혀|체)(?:에)?|방금|지금\s*막|지금|금방/g, () => ({ type: 'now' }));
  eat(/(^|[^가-힣])(이제\s*막|막|이제)(?=\s)/g, () => ({ type: 'now' }), true);
  eat(/아까|한참\s*전(?:에)?|얼마\s*전(?:에)?/g, () => ({ type: 'vague' }));
  eat(new RegExp(`(^|[^가-힣])(${MER})(?:에는|에|엔|때|쯤)?(?=\\s|,|$)`, 'g'), (a, after) => ({ type: 'period', w: a[2], meal: /^\s*(?:이유식|유아식|밥|맘마|간식|식사|분유|수유|약|우유)/.test(after) }), true);

  toks.sort((x, y) => x.i - y.i);
  const of = t => toks.filter(x => x.type === t), clocks = of('clock'), days = of('day'), rels = of('rel'), periods = of('period');
  const R = { t: null, t2: null, since: false, until: false, marked: false, nowWord: of('now').length > 0, vague: false, ask: null, dayOff: days.length ? days[0].off : null, dayOnly: false,
    future: of('future').length > 0, rest: s.replace(/\s+/g, ' ').trim() };
  clocks.forEach((c, k) => { const prevI = k ? clocks[k - 1].i : -1, own = days.filter(d => d.i > prevI && d.i < c.i).pop(); if (own) c.day = own.off; });
  if (clocks.length && clocks[0].day == null && days.length && days[0].i > clocks[clocks.length - 1].i) clocks[0].day = days[0].off;   // "3시에 먹었어 어제"
  for (const p of periods) { const free = x => !x.mer && x.h >= 1 && x.h <= 12, tail = !/\S/.test(s.slice(p.i).replace(new RegExp(`^(?:${MER})(?:에는|에|엔|때|쯤)?`), '')),
    c = clocks.find(x => x.i > p.i && free(x)) || (tail ? [...clocks].reverse().find(x => x.i < p.i && free(x)) : null); if (c) { c.mer = p.w; p.used = true; } }   // 맨 끝에 덧붙인 "… 오후"는 앞 시각의 것
  const lim = now + 5 * MIN;
  if (clocks.length >= 2) {
    const [a, b] = clocks, r = resolve2(a, b, now);
    if (r.ask) R.ask = r.ask; else { R.t = r.t; R.t2 = r.t2; }
    R.marked = /부터|에서/.test(a.post) || b.post === '까지'; if (clocks.length > 2) R.ask = 'many';
  } else if (clocks.length === 1) {
    const c = clocks[0], r = resolve1(c, now), relEnd = rels.find(x => x.post === '까지');
    if (r.ask) R.ask = r.ask;
    else if (c.post === '까지') { R.t2 = r.t; R.until = true; if (rels.length && rels[0].post === '부터') { R.t = now - rels[0].min * MIN; R.until = false; R.marked = true; } }
    else { R.t = r.t; if (/부터|에서/.test(c.post)) R.since = true; if (relEnd) { R.t2 = now - relEnd.min * MIN; R.since = false; R.marked = true; } }
  } else if (rels.length) {
    const r0 = rels[0], tt = now - r0.min * MIN;
    if (r0.post === '까지') { R.t2 = tt; R.until = true; } else { R.t = tt; if (r0.post === '부터') R.since = true; }
    if (rels.some(x => x.min !== r0.min)) { const end = rels.find(x => x !== r0 && x.post === '까지'); if (end && r0.post === '부터') { R.t2 = now - end.min * MIN; R.since = false; R.marked = true; } else R.ask = 'many'; }
  }
  if (of('untilNow').length) { if (R.t != null && R.t2 == null) { R.t2 = now; R.since = false; R.marked = true; } else if (R.t == null && R.t2 == null) { R.t2 = now; R.until = true; } }
  if (R.t != null && R.t2 != null && R.t2 <= R.t) R.ask = 'future';
  if (!R.ask && ((R.t != null && R.t > lim) || (R.t2 != null && R.t2 > lim))) R.ask = 'future';
  if (!clocks.length && !rels.length && R.dayOff != null && R.dayOff !== 0) R.dayOnly = true;
  const h0 = P0.h, loose = periods.filter(p => !p.used), fits = p => { const w = NOW_PERIOD[p.w]; return p.meal && w && h0 >= w[0] && h0 < w[1]; };
  R.vague = (R.t == null && R.t2 == null && !R.nowWord && (of('vague').length > 0 || loose.some(p => !fits(p)))) || loose.some(p => clocks.some(c => c.i < p.i));   // "3시에 자서 저녁에 깼어"의 저녁은 몇 시인지 모름
  R.has = R.t != null || R.t2 != null || R.nowWord || R.vague || R.dayOnly || !!R.ask || R.future;
  return R;
}
function takeDur(s) {
  let dur = null, ongoing = false, many = false;
  const H = /(\d+)\s*시간\s*(?:(\d+)\s*분(?!유)|(반))?\s*(동안|정도|쯤|가량|째|간)?/, M = /(\d+)\s*분(?!유)\s*(동안|정도|쯤|가량|째|간)?/;
  s = s.replace(H, (m, h, mi, half, suf) => { dur = +h * 60 + (mi ? +mi : half ? 30 : 0); if (suf === '째') ongoing = true; return ' '; });
  if (dur == null) s = s.replace(M, (m, mi, suf) => { dur = +mi; if (suf === '째') ongoing = true; return ' '; });
  if (dur != null && (H.test(s) || M.test(s))) many = true;
  return { dur, ongoing, many, rest: s };
}

/* ---------- 양 읽기 ---------- */
const NUM_SRC = '(^|[^\\d.])(\\d+(?:\\.\\d+)?)(?:\\s*(ml|g(?![a-z])))?(?!\\d|\\.\\d|\\s*(?:번|회|개월|개|일|살|명|kg|cm|시|분|숟|스푼|그릇|입|모금|방울|알|포|병|통|팩|컵|끼|장|차례|봉|주|월|년|째|%|퍼|mg|단계|호|인분|가지|종류|조각|공기|온스|oz))';
// 숫자마다 역할: eat(먹은 양) · prep(탄·준 양) · left(남긴 양) · add(더 먹은 양)
function amounts(s) {
  const out = [], rx = new RegExp(NUM_SRC, 'g'); let m;
  while ((m = rx.exec(s))) {
    const i = m.index + m[1].length, before = s.slice(0, i), after = s.slice(m.index + m[0].length);
    const tail = after.match(/^\s*(?:을|를|은|는|이|가|만|씩|정도|쯤|가량|이나|밖에|도)*\s*/)[0], rest = after.slice(tail.length);
    const rest2 = rest.replace(/^(?:(?:다|잘|겨우|전부|싹|모두|쭉|꿀꺽|금방|빨리|천천히|맛있게|한\s*번에)\s+)+/, '');
    let role = '';
    if (/^(?:남겼|남김|남기|남았|남음|남아|남고|남은|버렸|버림)/.test(rest)) role = 'left';
    else if (/(?:더|또|추가로?)\s*$/.test(before) || /^(?:더|또|추가)/.test(rest)) role = 'add';
    else if (/^(?:탔|타서|탄|타고|타\s*줬|타\s*놨|타\s*놓|줬는데|줬더니|줬지만|주니까|중에|중(?=\s|$)|짜리|준비|만들|먹이다|주다가|먹다가|먹였는데|먹이는데|먹이려|주려|줄려|먹일려)/.test(rest)) role = 'prep';
    else if (/^(?:먹|마셨|마시|줬|주었|원샷|클리어|완분|완밥|비웠|수유|했|함)/.test(rest2) || (/밖에/.test(tail) && /^(?:안|못)\s*(?:먹|마셨|마시)/.test(rest))) role = 'eat';
    out.push({ n: +m[2], unit: m[3] || '', i, role, each: /씩/.test(tail) });
    rx.lastIndex = m.index + m[0].length;
  }
  return out;
}
// 실제로 먹은 양: "120 타서 40 남겼어" → 80, "60 줬는데 반만" → 30, "80 먹고 40 더" → 120. 헷갈리면 { ask }
function eaten(s) {
  const nums = amounts(s), by = r => nums.filter(x => x.role === r), sum = a => a.reduce((t, x) => t + x.n, 0);
  const E = by('eat'), A = by('add'), P = by('prep'), L = by('left'), U = by('');
  const half = /반만|절반|반\s*(?:정도|쯤|밖에)?\s*(?:만\s*)?(?:먹|마셨|마시|남)|반쯤/.test(s);
  const part = /다\s*(?:는\s*)?(?:못|안)\s*(?:먹|마셨|마시)|못\s*다\s*먹|(?:조금|좀|약간|살짝|많이|꽤)\s*남|남겼|남김|남기고|남았|남음|먹다\s*(?:말|남)/.test(s);
  const all = !part && /다\s*(?:먹|마셨|마시|비웠|비움)|완분|완밥|원샷|클리어|싹\s*(?:비|다)|남김\s*없이|전부\s*(?:다\s*)?먹/.test(s);
  if (nums.some(x => x.each) || /(?:^|[^\d])(?:[2-9]|\d{2,})\s*(?:번(?!째)|회|차례)/.test(s)) return { ask: F.one };
  const unit = (nums.find(x => x.unit) || {}).unit || '';
  if (nums.some(x => x.unit && x.unit !== unit)) return { ask: F.amount1 };
  if (!nums.length) return half || part ? { ask: F.actual } : { n: null, unit: '' };
  let n = null, calc = '';
  if (P.length === 1 && L.length === 1 && !E.length && !A.length && !U.length) { n = P[0].n - L[0].n; calc = `${P[0].n}에서 ${L[0].n} 남김`; }
  else if (E.length === 1 && (!U.length || (U.length === 1 && part && !A.length && U[0].n >= E[0].n))) { n = E[0].n + sum(A); if (A.length) calc = [E[0].n, ...A.map(x => x.n)].join('+'); }
  else if (!E.length && A.length && U.length <= 1 && !P.length && !L.length) { n = sum(U) + sum(A); if (U.length || A.length > 1) calc = [...U, ...A].map(x => x.n).join('+'); }
  else if (!E.length && !A.length && !L.length && P.length === 1 && U.length === 1) { if (U[0].n > P[0].n) return { ask: F.amount1 }; n = U[0].n; }
  else if (!E.length && !A.length && L.length === 1 && U.length === 1 && !P.length) { n = U[0].n - L[0].n; calc = `${U[0].n}에서 ${L[0].n} 남김`; }
  else if (!E.length && !A.length && !L.length && P.length + U.length === 1) { const x = (P[0] || U[0]).n;
    if (half) { n = x / 2; calc = `${x}의 반`; } else if (part) return { ask: F.actual };
    else if (P.length && !all && !/먹|마셨|마시|수유/.test(s)) return { ask: F.prepOnly }; else n = x; }
  else return { ask: F.amount1 };
  if (!(n > 0)) return { ask: F.amountCheck };
  return { n, unit, calc };
}

// 숫자·단위·조사·먹는 말을 뺀 나머지 글자 (군말이 남는지 볼 때)
const residue = s => s.replace(/\d+(?:\.\d+)?\s*(?:ml|g|분|시간)?/g, ' ').replace(/먹이려고|먹이다가|먹이다|먹다가|주려고|했는데|하다가|줬는데|줬더니|탔는데|타서|남겼어?|남김|남기고|남았어?|반만|절반|원샷|완분|클리어|중에|전부|해서/g, ' ').replace(/분유|유축|모유|젖병|수유|맘마|먹였|먹었|먹임|먹음|먹고|먹어|먹|마셨|줬|주었|했|함|정도|쯤|가량|동안|겨우|조금|많이|잘|다|더|또|만|밖에|으로|로|을|를|은|는|이|가|도|요|어요|어|습니다|ㅁ/g, ' ').replace(/[^가-힣a-z]/g, '');
const TOTAL_RX = /(?:^|[^가-힣])(?:총|합계|토탈)(?=\s|\d)|다\s*합쳐|전부\s*합|하루에|하루\s*동안|하루\s*종일|오늘\s*하루/;
/* ---------- 종류 찾기: [종류, 정규식] — 앞에 있을수록 먼저 봄 ---------- */
const TEMPVAL = /(^|[^\d.])((?:3[4-9]|4[0-3])(?:\.\d+)?)\s*도/;
const PEE = '소변(?!\\s*검사)|오줌|쉬야|쉬(?=\\s|를|도|만|랑|했|함|해|쌌|싸|하고|하구|$|는\\s*(?:했|쌌|하고|싸고|안|못))|소피';
const POO = '대변(?!\\s*검사)|응가|똥(?!강아지|배|꼬|개|파리|손|싸개|고집|폼|차|값)|설사|묽은\\s*변|된\\s*변|황금변|녹변|혈변|배변|(?:^|[^가-힣])변(?=을|\\s*봤|\\s*보|\\s*쌌|\\s*눴)';
const KIND_RX = [
  ['growth', /몸무게|체중(?!계)|(?:^|\s)키(?:는|가|도)?\s*\d|신장\s*\d|\d+(?:\.\d+)?\s*(?:kg|cm)|머리\s*둘레|두위/],
  ['temp', new RegExp(`체온(?!계)|미열|고열|열나|(?:^|[^해가-힣])열(?=이|은|도|\\s*\\d|\\s*나|\\s*났|\\s*재|\\s*쟀)|${TEMPVAL.source}`)],
  ['med', new RegExp(`${MEDS.join('|')}|투약|(?:^|[^가-힣])약(?=\\s|을|를|도|은|이|만|$)`)],
  ['diaper', new RegExp(`기저귀(?!\\s*(?:가방|갈이대|발진|함|쓰레기통|사이즈|크림|파우치|케이크|값))|${PEE}|${POO}`)],
  ['pump', /유축(?!기|팩|깔때기)/],
  ['formula', /분유(?!\s*(?:포트|통|값|케이스|제조기|쉐이커|광고))/],
  ['solid', /이유식|유아식|미음|퓨레|간식|떡뻥|과자|반찬|(?:아침|점심|저녁)밥|(?:^|[^가-힣])죽(?=\s|을|도|이|$)|밥\s*(?:을\s*)?(?:먹|줬)/],
  ['breast', /모유(?!\s*(?:저장|팩))|직수|젖(?=\s|을|이\s|도|만|먹|물|$)|쭈쭈|찌찌|왼쪽|오른쪽|양쪽|한쪽|좌우/],
  ['feed', /수유(?!등|쿠션|복|실|텀|브라|패드|시트|의자|\s*(?:간격|텀))|맘마|젖병(?!\s*(?:소독|세척|솔|꼭지|건조))/],
  ['sleep', /낮잠|밤잠|통잠|잠(?!깐|시|자리|옷|바|투정|꼬대|버릇|결|귀)|잤|재웠|재움|재우|수면(?!\s*교육)|취침|기상(?!청|예보|캐스터)|깼|깸|깨웠|깨어났|일어났|일어남|일어나서|일어나자마자|깨어나서|깨자마자|잔다|꿈나라|눈\s*떴|(?:^|[^가-힣])깨서|(?:^|[^가-힣])(?:자고|자서|자요|자네|자는|자다가|잘\s*자)|(?:지금|이제|막|방금|아직|벌써|코)\s*자(?=\s|$)/],
  ['bath', /목욕(?!물|탕|통|용품|의자|가운|타월|장난감)|씻겼|씻었|씻김|씻기|샤워/],
];
const ONE_CHAR_FOOD = x => new RegExp(`(?:^|[^가-힣])${x}(?=\\s|을|를|도|이|가|은|는|랑|하고|과|와|만|$)`);
const hasFood = (s, x) => x.length === 1 ? ONE_CHAR_FOOD(x).test(s) : s.includes(x);
const EATV = /먹|줬|주었|마셨|마시/;

function findKinds(s, foods) {
  const hits = [];
  for (const [k, rx] of KIND_RX) { const m = s.match(rx); if (m) hits.push({ k, i: m.index + (/^[^가-힣a-z\d]/.test(m[0]) && m[0].length > 1 ? 1 : 0), e: m.index + m[0].length, m: m[0] }); }
  const has = k => hits.some(h => h.k === k), drop = k => { const i = hits.findIndex(h => h.k === k); if (i >= 0) hits.splice(i, 1); };
  const feedish = () => has('formula') || has('pump') || has('breast') || has('solid') || has('feed');
  if (!has('solid') && (EATV.test(s) || /\d\s*(?:g|숟|스푼|그릇|개|입)/.test(s))) { const f = foods.find(x => hasFood(s, x)); if (f && !has('formula') && !has('pump') && !has('med')) hits.push({ k: 'solid', i: Math.max(0, s.indexOf(f)), m: f }); }
  if (has('pump')) drop('breast');
  if (has('pump') || has('formula') || has('breast')) drop('feed');
  if (/(?:컵|그릇|접시|유리|병|젖병|안경)(?:을|를)?\s*깼/.test(s) && !/잠|잤|자다/.test(s)) drop('sleep');
  if (has('solid') || has('formula') || has('pump')) { const b = hits.find(h => h.k === 'breast'); if (b && !/모유|직수|젖(?!병)|왼|오른|양쪽/.test(s)) drop('breast'); }
  const t = hits.find(h => h.k === 'temp');   // "분유 40도 먹었어"의 40도는 체온이 아닐 수 있음 → 체온 낱말 없이 먹는 말이 바로 뒤따르면 체온으로 보지 않음(그쪽에서 되물음)
  if (t && !/체온|미열|고열|열/.test(t.m) && (feedish() || has('bath'))) drop('temp');
  const br = hits.find(h => h.k === 'breast');   // "왼쪽 다리", "오른쪽으로 누워"는 수유가 아님 → 먹이는 말이나 '왼쪽 10분' 꼴일 때만
  if (br && /쪽|좌우/.test(br.m) && !/모유|직수|젖(?=\s|을|이\s|도|만|먹|물|$)|쭈쭈|찌찌|수유/.test(s) && !/먹|물렸|물리|물림|빨았|빨렸|빨아/.test(s) && !/(?:왼쪽|오른쪽|양쪽|한쪽|좌우)\s*(?:만|은|는|으로|에서|부터|다|모두|각각|각|합쳐서?|합해서?|총|토탈|다\s*해서)?\s*\d+\s*(?:분(?!유)|$|\s)/.test(s)) drop('breast');
  const b = hits.find(h => h.k === 'bath');   // "엉덩이 씻겼어", "손 씻었어"는 목욕이 아님
  if (b && /씻/.test(b.m) && /엉덩이|똥꼬|손|얼굴|입|발|코|물로|닦/.test(s)) drop('bath');
  const seen = new Set();   // 같은 자리에서 두 종류로 읽히면 먼저 본 것만
  return hits.filter(h => !seen.has(h.i) && seen.add(h.i)).sort((a, b) => a.i - b.i);
}

const DIAPER_MEMO = [[/설사/, '설사'], [/묽은|묽게|물\s*같/, '묽은 변'], [/된\s*변|된똥|딱딱|단단/, '된 변'], [/토끼\s*똥/, '토끼똥'], [/녹변|녹색|초록/, '녹변'], [/황금변|황금|노란/, '황금변'], [/혈변|피가|피\s*섞|피\s*묻/, '혈변'], [/점액|끈적/, '점액'],
  [/많이|한가득|왕창|폭탄|대박|엄청/, '많이'], [/조금|찔끔|살짝/, '조금'], [/샜|새서|넘쳤|넘쳐/, '샘']];

function parseOne(kind, s, T, C) {
  const { now } = C, lim = now + 5 * MIN, fail = why => ({ fail: why });
  if (T.future) return fail(F.future);
  if (T.ask === 'ampm') return fail(F.ampm);
  if (T.ask === 'future') return fail(F.notYet);
  if (T.ask === 'many') return fail(F.one);
  if (kind === 'sleep' && /\d+\s*번\s*(?:이나\s*|씩\s*|은\s*|도\s*)?(?:깼|일어났)/.test(s)) return fail(F.wakeCount);
  if (kind !== 'growth') { if (T.dayOnly) return fail(F.dayOnly); if (T.vague) return fail(F.vague); }
  const span = dur => {   // 시작·끝 정하기
    if (T.t != null && T.t2 != null) return { start: T.t, end: T.t2 };
    if (T.until && T.t2 != null) return dur != null ? { start: T.t2 - dur * MIN, end: T.t2 } : { start: null, end: T.t2 };
    if (T.t != null) return { start: T.t, end: dur != null ? T.t + dur * MIN : null };
    return dur != null ? { start: now - dur * MIN, end: now } : { start: now, end: null };
  };
  const check = it => {
    if (it.start == null) return fail(F.start);
    if (it.start > lim || (it.end && it.end > lim)) return fail(F.notYet);
    if (it.end != null && it.end < it.start) return fail(F.endBefore);
    if (it.end != null && it.end - it.start > (it.kind === 'sleep' ? 16 : 4) * HOUR) return fail(F.durCheck);
    return it;
  };
  const mk = (o, label) => check({ type: 'log', kind, icon: ICON[kind], label, ...o });
  const point = () => ({ start: T.t ?? (T.until ? T.t2 : null) ?? now, end: null });
  const twoTimes = T.t != null && T.t2 != null && !T.marked;

  if (kind === 'feed' || kind === 'ate') {
    const hasNum = amounts(takeDur(s).rest).length > 0;
    if (kind === 'ate' && hasNum && residue(s).length >= 2) return fail(F.whatAte);
    if (hasNum) { if (C.bottle) kind = C.bottle; else if (C.bottleMixed) return fail(F.whichBottle); else if (kind === 'feed') kind = 'formula'; else return fail(F.whatAte); }
    else if (kind === 'feed' && C.feed) kind = C.feed;
    else return fail(/(?:^|[^가-힣])(?:안|못)\s*(?:먹|마셨|마시|줬|먹였)|먹지\s*(?:않|못)/.test(s) ? F.neg : kind === 'feed' ? F.whichFeed : F.whatAte);
  }
  if (kind === 'growth') {
    const NOTW = '(?!\\d|\\.\\d|\\s*(?:숟|스푼|번|개|분|시|ml|도|cm|일|월|살|회|입|그릇|명|주|년|째))', wm = s.match(new RegExp(`(?:몸무게|체중)[^\\d,]{0,8}(\\d+(?:\\.\\d+)?)${NOTW}\\s*(kg|g(?![a-z]))?(?:\\s*(\\d{2,3})\\s*g?(?![\\d.]|\\s*cm))?`)) || s.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(kg)(?:\s*(\d{2,3})\s*g?(?![\d.]|\s*cm))?/);
    const hmch = s.match(/(?:(?:^|\s)키|신장)[^\d,]{0,6}(\d+(?:\.\d+)?)(?!\d|\.\d|\s*(?:숟|스푼|번|개|분|시|ml|도|kg|g|일|월|살|회|입|그릇|명|주|년|째))/) || s.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*cm/);
    const head = /머리\s*둘레|두위/.test(s);
    let wk = wm ? +wm[1] : null, hc = hmch ? +hmch[1] : null;
    if (head) { const hd = s.match(/(?:머리\s*둘레|두위)[^\d,]{0,6}(\d+(?:\.\d+)?)/); if (hd && hc === +hd[1] && !/(?:^|\s)키|신장/.test(s)) hc = null; }
    if (wk != null) { if (wm[2] === 'g' || (!wm[2] && wk > 200)) wk = Math.round(wk) / 1000; else if (wm[3] && wm[2] === 'kg' && Number.isInteger(wk)) wk = wk + +wm[3] / 1000; }
    if (wk == null && hc == null) return fail(head ? F.head : F.growth);
    if ((wk != null && !(wk >= 0.3 && wk <= 150)) || (hc != null && !(hc >= 20 && hc <= 250))) return fail(F.growthCheck);
    const at = T.t ?? (T.dayOff != null ? now + T.dayOff * DAY : now); if (kday0(at) > kday0(now)) return fail(F.growthDay);
    if (wk != null) wk = Math.round(wk * 1000) / 1000;
    return { type: 'growth', icon: ICON.growth, kind: 'growth', start: Math.min(at, now), day: dayKey(Math.min(at, now)), w: wk, h: hc, label: [hc != null ? `키 ${hc}cm` : '', wk != null ? `몸무게 ${wk}kg` : ''].filter(Boolean).join(' · ') };
  }
  if (kind === 'temp') {
    if (/(?:^|[^가-힣])(?:안|못)\s*쟀|재지\s*(?:않|못)/.test(s)) return fail(F.neg);
    const m = s.match(TEMPVAL), m2 = s.match(/(?:체온|열|미열|고열)[^\d,]{0,8}(\d{2,3}(?:\.\d+)?)/);
    // 체온·열이라는 말 없이 숫자만 있으면, 다른 이야기(목욕물 38도, 방 온도)가 섞이지 않았을 때만 체온으로 봄
    if (!/체온|열/.test(s) && s.replace(TEMPVAL, ' ').replace(/[^가-힣]/g, '').replace(/나왔어요?|나왔다|나와요?|이에요|예요|이야|였어요?|쟀어요?|쟀더니|재니까?|재보니|재봤더니|정도|쯤|까지|올랐어요?|올라갔어요?|내렸어요?|떨어졌어요?|됐어요?|이네요?|네요?|더라|래요?|입니다|야|도/g, '').length >= 2) return fail(F.temp);
    let v = m ? +m[2] : m2 ? +m2[1] : NaN;
    if (!m && m2 && /^\d{3}$/.test(m2[1]) && v >= 340 && v <= 430) v = v / 10;   // "체온 375" → 37.5
    if (Number.isNaN(v)) return fail(F.tempNum);
    if (!(v >= 34 && v <= 43)) return fail(F.temp);
    if (twoTimes) return fail(F.one);
    return mk({ ...point(), val: Math.round(v * 10) / 10 }, `체온 ${Math.round(v * 10) / 10}℃`);
  }
  if (kind === 'diaper') {
    const keys = []; let m;
    for (const [type, src] of [['pee', PEE], ['poo', POO]]) { const rx = new RegExp(src, 'g'); while ((m = rx.exec(s))) keys.push({ type, i: m.index, e: m.index + m[0].length }); }
    keys.sort((a, b) => a.i - b.i);
    const NEGD = /(?:^|[^가-힣])(?:안|못)\s*(?:했|쌌|싸|봤|보|눴|누|함|해|하|갈)|없|않|(?:^|[^가-힣])아니|아직(?!도\s*(?:하|싸))/;
    keys.forEach((k, j) => { k.neg = NEGD.test(s.slice(k.e, keys[j + 1] ? keys[j + 1].i : undefined)); });
    const yes = t => keys.some(k => k.type === t && !k.neg), bothW = /둘\s*다|두\s*개\s*다|전부\s*다/.test(s);
    if (!keys.length && !bothW && !/갈|간(?=\s|지)|교체|바꿨|바꿔|체인지/.test(s) && s.replace(/기저귀|[^가-힣]/g, '').replace(/[을를은는이가도요]/g, '').length >= 2) return fail(F.what);
    if (keys.length ? !keys.some(k => !k.neg) : NEGD.test(s)) return fail(F.neg);
    if (/(?:^|[^\d])(?:[2-9]|\d{2,})\s*(?:번(?!째)|개|장|회)/.test(s) || twoTimes) return fail(F.one);
    const dia = bothW || (yes('pee') && yes('poo')) ? 'both' : yes('poo') ? 'poo' : 'pee';
    const memo = dia === 'pee' ? null : DIAPER_MEMO.filter(([rx]) => rx.test(s)).map(x => x[1]).join(', ') || null;
    return mk({ ...point(), dia, memo }, `기저귀 ${{ pee: '소변', poo: '대변', both: '소변+대변' }[dia]}${memo ? ` (${memo})` : ''}`);
  }
  if (kind === 'med') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:먹|줬|먹였|발랐|넣)|먹이지\s*(?:않|못)|먹지\s*(?:않|못)/.test(s)) return fail(F.neg);
    if (twoTimes) return fail(F.one);
    const names = MEDS.filter((n, i) => s.includes(n) && !MEDS.some((o, j) => j !== i && o.includes(n) && s.includes(o)));
    const am = s.match(/(\d+(?:\.\d+)?)\s*(ml|mg|방울|알|포|정|스푼|숟가락|숟갈|숟|g(?![a-z]))/);
    const det = [names.map(n => n === '비타민d' ? '비타민D' : n).join(', '), am ? `${am[1]}${am[2]}` : ''].filter(Boolean).join(' ') || null;
    return mk({ ...point(), det }, `투약${det ? ' ' + det : ''}`);
  }
  if (kind === 'breast') {
    const sideW = /왼쪽|오른쪽|양쪽|한쪽|좌우/.test(s), hasMin = /\d+\s*(?:분(?!유)|시간)/.test(s), mlm = /\d\s*ml/.test(s);
    if (!sideW && !hasMin) {
      const nums = amounts(s);
      if (mlm || nums.some(x => x.n > 60)) kind = 'pumped';
      else if (nums.length) return fail(F.breastUnit);
    } else if (mlm) return fail(F.breastUnit);
  }
  if (kind === 'breast') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:먹|물|빨)|거부|먹지\s*(?:않|못)|물지\s*(?:않|못)/.test(s) && !/\d+\s*분/.test(s)) return fail(F.neg);
    if (/먹(?:고\s*있|는\s*중|이는\s*중|이고\s*있)|수유\s*중|물리고\s*있/.test(s)) return fail(F.ongoing);
    if (twoTimes) return fail(F.one);
    let L = 0, R = 0, last = null, x = s;
    const tot = x.match(/(?:양쪽|좌우)\s*(?:다\s*)?(?:합쳐서?|합해서?|합쳐|총|다\s*해서|토탈|모두\s*합쳐서?)\s*(\d+)\s*분/) || x.match(/(?:합쳐서?|총|다\s*해서)\s*(\d+)\s*분[^,]*?(?:양쪽|좌우)/);
    const each = x.match(/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)\s*(?:다|모두|각각|각|똑같이)?\s*(\d+)\s*분\s*씩/) || x.match(/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)\s*(?:다\s*)?(?:각각|각)\s*(\d+)\s*분/);
    if (tot) { L = R = +tot[1] / 2; last = 'R'; }
    else if (each) { L = R = +each[1]; last = /오른쪽\s*왼쪽/.test(each[0]) ? 'L' : 'R'; }
    else if (/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)[^,\d]{0,8}\d+\s*분/.test(x)) { const n = +x.match(/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)[^,\d]{0,8}(\d+)\s*분/)[1];
      if (/각각|씩|따로/.test(x)) { L = R = n; last = 'R'; } else if (/합쳐|합해|(?:^|\s)총|토탈|다\s*해서/.test(x)) { L = R = n / 2; last = 'R'; } else return fail(F.bothHow); }
    else {
      const side = /(왼쪽|오른쪽)\s*(?:젖|가슴)?\s*(?:에서|으로|은|는|만|을|부터|먼저|이)?\s*(\d+)\s*(분(?!유)|시간)?(?!\s*(?:ml|g|\d|시|도|번|\.\d))/g; let m, any = false;
      while ((m = side.exec(x))) { const v = +m[2] * (m[3] === '시간' ? 60 : 1); any = true; if (m[1] === '왼쪽') { L += v; last = 'L'; } else { R += v; last = 'R'; } }
      if (!any) { const d = takeDur(x); const hasL = /왼쪽/.test(x), hasR = /오른쪽/.test(x);
        if (d.dur != null) { const only = hasL && !hasR ? 'L' : hasR && !hasL ? 'R' : null;
          if (!only) return fail(F.side);
          if (only === 'L') L = d.dur; else R = d.dur; last = only; }
        else if (hasL || hasR) last = x.lastIndexOf('왼쪽') > x.lastIndexOf('오른쪽') ? 'L' : 'R'; }
    }
    if (L > 120 || R > 120) return fail(F.breastLen);
    if (!L && !R && /\d/.test(x)) return fail(/왼쪽|오른쪽|양쪽|한쪽|좌우/.test(x) ? F.bothHow : F.breastUnit);   // 숫자를 말했는데 못 읽었으면 버리지 않고 되물음
    const tot2 = L + R, sp = span(tot2 || null);
    const label = tot2 ? `모유 ${[L ? `왼쪽 ${num(L)}분` : '', R ? `오른쪽 ${num(R)}분` : ''].filter(Boolean).join(' · ')}` : `모유수유${last ? (last === 'L' ? ' 왼쪽' : ' 오른쪽') : ''}`;
    return mk({ ...sp, L, R, last }, label);
  }
  if (kind === 'sleep') {
    {
      const s2 = s.replace(/(?:한\s*번도\s*|\d번도\s*)?(?:안|못)\s*깨고|깨지\s*(?:않|도\s*않)고/g, ' ');
      if (/(?:^|[^가-힣])(?:안|못)\s*(?:잤|자(?=\s|요|네|고|$)|잠들|재웠|재우)|잠을?\s*(?:안|못)|자지\s*(?:않|못|를)|잠\s*안\s*(?:자|와)/.test(s2)) return fail(F.neg);
      const wake = WAKE_RX.test(s2), again = s2.search(/잠들|재웠|다시\s*(?:잤|자|잠|재)|또\s*(?:잤|자|잠|재)/);
      if (wake && again >= 0 && s2.search(WAKE_RX) < again) return fail(F.one);   // "3시에 깼다가 4시에 다시 잠들었어"는 두 가지 일
      const going = /자고\s*있|자는\s*중|자는중|째\s*자|자요|자네|잔다|아직\s*자|코\s*자|새근/.test(s2);
      const fell = going || /잠들|자기\s*시작|재웠|재움|꿈나라|잠\s*시작|취침|잠에\s*(?:들|빠)|곯아|뻗었|(?:다시|또)\s*(?:잤|자(?=\s|요|$)|잠)|(?:^|[^가-힣])자(?=\s|$)/.test(s2), slept = /잤|자서|자고|자다가|낮잠|밤잠|통잠|잠/.test(s2);
      const d = takeDur(s2); if (d.many) return fail(F.one);
      if (C.sleeping === true) {   // 수면 타이머가 켜져 있으면: 깼다는 말은 타이머를 끝내고(시작 시각은 타이머가 앎), 따로 잰 수면 기록은 겹치므로 되물음
        if (wake) return { type: 'sleepEnd', kind: 'sleep', icon: ICON.sleep, start: T.since ? now : T.t != null && T.t2 != null ? T.t2 : T.until ? T.t2 : T.t ?? now, label: '수면 끝' };
        if (d.dur != null || T.t2 != null) return fail(F.timerOn);
      }
      const len = (a, b) => (b - a > 16 * HOUR ? fail(F.sleepLen) : mk({ start: a, end: b }, `수면 ${hm((b - a) / MIN)}`));
      if (T.t != null && T.t2 != null) return len(T.t, T.t2);
      if (d.dur != null && d.dur > 16 * 60) return fail(F.sleepLen);
      if (T.until && T.t2 != null) return d.dur != null ? len(T.t2 - d.dur * MIN, T.t2) : fail(F.sleepFrom);
      if (d.dur != null) {
        if ((d.ongoing || going) && !wake) return C.sleeping === true ? fail(F.timerOn) : { type: 'sleepStart', kind: 'sleep', icon: ICON.sleep, start: (T.t ?? now) - (T.t != null ? 0 : d.dur * MIN), label: '수면 타이머 시작' };
        if (wake && T.t != null) return len(T.t - d.dur * MIN, T.t);
        if (T.t != null) return len(T.t, T.t + d.dur * MIN);
        return len(now - d.dur * MIN, now);
      }
      if (wake) { if (T.since && T.t != null) return len(T.t, now); if (C.sleeping === false) return fail(F.noTimer); return { type: 'sleepEnd', kind: 'sleep', icon: ICON.sleep, start: T.t ?? now, label: '수면 끝' }; }
      if (fell || ((T.t != null || T.nowWord) && slept)) { const st = T.t ?? now; if (st > lim) return fail(F.notYet); if (C.sleeping === true) return fail(F.timerOn); return { type: 'sleepStart', kind: 'sleep', icon: ICON.sleep, start: st, label: '수면 타이머 시작' }; }
    }
    return fail(F.sleepHow);
  }
  if (kind === 'bath') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:했|씻|시켰|함|해)|목욕\s*(?:은|을|도)?\s*(?:안|못)|하지\s*(?:않|못)|건너뛰|스킵|패스/.test(s)) return fail(F.neg);
    if (/목욕\s*(?:하는\s*)?중|씻기는\s*중|하고\s*있/.test(s)) return fail(F.ongoing);
    const d = takeDur(s); if (d.dur != null && d.dur > 120) return fail(F.bathLen);
    return mk(span(d.dur), `목욕${d.dur ? ' ' + hm(d.dur) : ''}`);
  }

  // 분유 · 유축 모유 · 유축하기 · 이유식: 양과 걸린 시간
  if (kind === 'pump' && (/먹|수유|줬|주었|마셨/.test(s) || /유축\s*(?:한\s*|해\s*둔\s*|해둔\s*|해\s*놓은\s*)?(?:모유|거|것|걸|젖)/.test(s))) kind = 'pumped';
  if (twoTimes) return fail(F.one);
  if (/먹(?:고\s*있|는\s*중|이는\s*중|이고\s*있)|수유\s*중|유축\s*(?:하는\s*)?중|하고\s*있/.test(s)) return fail(F.ongoing);
  const tv = s.match(TEMPVAL); if (tv && !/체온|열/.test(s)) return fail(F.tempOrAmount(tv[2]));
  if (/\d\s*(?:온스|oz)/.test(s)) return fail(F.ml);
  if (kind !== 'solid' && TOTAL_RX.test(s)) return fail(F.total);
  const d = takeDur(s); if (d.many) return fail(F.one);
  let am = eaten(d.rest);
  if (kind === 'pump') { const sd = [...d.rest.matchAll(/(왼쪽|오른쪽)\s*(?:에서|은|는|이)?\s*(\d+(?:\.\d+)?)(?:\s*ml)?/g)];   // "유축 왼쪽 60 오른쪽 80" → 140
    if (sd.length === 2 && sd[0][1] !== sd[1][1] && amounts(d.rest).length === 2) am = { n: +sd[0][2] + +sd[1][2], unit: '', calc: `${sd[0][1]} ${sd[0][2]} + ${sd[1][1]} ${sd[1][2]}` }; }
  if (am.ask) return fail(am.ask);
  const hasEat = amounts(d.rest).some(x => ['eat', 'add', 'left'].includes(x.role));
  const vomit = /토했|토함|토를|게웠|게워|분수토/.test(s) ? '토함' : null;
  if (kind === 'solid') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:줬|먹였|해\s*줬|만들)|건너뛰|스킵|패스|굶/.test(s)) return fail(F.neg);
    const fs = [...new Set(C.foods.filter(x => hasFood(s, x)))].filter((x, _, a) => !a.some(o => o !== x && o.includes(x)));
    const react = /(?:^|[^가-힣])(?:안|못)\s*먹|거부|뱉|먹지\s*(?:않|못)|입도\s*안/.test(s) && !hasEat ? 'no' : /잘\s*먹|다\s*먹|완밥|싹싹|맛있게|클리어|좋아/.test(s) ? 'like' : /조금|반만|남겼|남김|보통|그럭저럭|몇\s*입/.test(s) ? 'ok' : '';
    if (am.n != null && am.n > 1000) return fail(F.amountCheck);
    const unit = am.unit || C.solidUnit || 'ml', cnt = s.match(/(\d+(?:\.\d+)?|반)\s*(숟가락|숟갈|숟|스푼|그릇|개|입|컵|모금|통|팩|병|봉지|봉)/);
    const memo = [cnt ? `${cnt[1]}${cnt[1] === '반' ? ' ' : ''}${cnt[2] === '숟' || cnt[2] === '숟갈' ? '숟가락' : cnt[2]}` : '', vomit || ''].filter(Boolean).join(', ') || null;
    const n = am.n != null ? Math.round(am.n) : null;
    return mk({ ...span(d.dur), foods: fs, unit, react, ml: n, memo },
      `이유식${fs.length ? ' ' + fs.join(', ') : ''}${n != null ? ` ${n}${unit}` : ''}${memo && cnt ? ` ${memo.split(',')[0]}` : ''}${am.calc ? ` (${am.calc})` : ''}${react ? { like: ' · 잘 먹음', ok: ' · 보통', no: ' · 안 먹음' }[react] : ''}`);
  }
  if (/(?:^|[^가-힣])(?:안|못)\s*(?:먹|마셨|마시|줬|먹였)|먹지\s*(?:않|못)|거부/.test(s) && !/다\s*(?:는\s*)?(?:못|안)\s*먹|못\s*다\s*먹|밖에\s*(?:안|못)/.test(s) && !hasEat) return fail(F.neg);
  if (kind === 'pump' && /(?:^|[^가-힣])(?:안|못)\s*(?:했|함|해)/.test(s)) return fail(F.neg);
  if (am.unit === 'g') return fail(F.ml);
  const max = kind === 'pump' ? 1000 : 500;
  if (am.n != null && !(am.n >= 1 && am.n <= max)) return fail(`양(${num(am.n)}ml)을 다시 확인해 주세요.`);
  if (am.n == null && !/먹|마셨|줬|주었|수유|했|함|완분|원샷|클리어|짰/.test(s) && residue(s).length >= 2) return fail(F.what);
  const name = { formula: '분유', pumped: '유축 모유', pump: '유축' }[kind], n = am.n != null ? Math.round(am.n) : null;
  const pack = n == null ? (s.match(/(\d+|반)\s*(병|통|팩)/) || [])[0] : null, memo = [pack ? pack.replace(/\s+/g, ' ') : '', vomit || ''].filter(Boolean).join(', ') || null;
  return mk({ ...span(d.dur), ml: n, memo }, `${name}${n != null ? ` ${n}ml` : pack ? ` ${pack.replace(/\s+/g, ' ')}` : ''}${am.calc ? ` (${am.calc})` : ''}${d.dur ? ` · ${hm(d.dur)}` : ''}${vomit ? ' · 토함' : ''}`);
}

/* ---------- 문장 전체 ---------- */
const Q_RX = /얼마나|얼만큼|얼마(?=\s|를|나|큼|$)|몇(?=\s|시|번|분|개|도|ml|kg|cm|$)|언제|뭐(?=\s|를|야|지|$)|뭘|무슨|어떻게|어땠|왜(?=\s)|누가|어디|(?:었|였|했|갔|왔|쌌|잤|깼|줬)(?:나요|니|냐|을까|는지|던가|습니까|나(?=\s|$))|알려\s*줘|보여\s*줘|말해\s*줘|인가요|일까|(?:돼|되)나요|할까|해도\s*(?:돼|되)/;
const UNSURE_RX = /것\s*같|거\s*같|모르겠|인가\s*봐|나\s*봐|(?:ㄴ|은|는|인)\s*듯|듯\s*(?:해|하|싶)|아마(?=\s)|혹시|긴가민가/;
const DEL_RX = /(?:^|\s)(?:취소|삭제|지워|지우|되돌려|없애|빼\s*줘)/;
const FIX_RX = /(?:^|[^가-힣])아니(?:야|다|고|요|라)?(?=\s|,|$)|아니라(?=\s)|말고(?=\s)|가\s*아니|잘못\s*말/;
const FUT_RX = /(?:먹일|먹을|줄|할|재울|잘|갈|씻길|씻을|잴|넣을|바를|맞을|갈아\s*줄|해\s*줄)\s*(?:거(?:야|예|에|임|다|고|니|라)|게|께|건데|예정|시간|차례|까|래|려고)|[가-힣]야\s*(?:해(?!\s*줘)|돼|되(?=\s|$|는|지)|지(?=\s|$)|겠|함(?=\s|$)|한다|할\s)|려고(?:\s|요|$)|예정|이따|나중에|조금\s*있다|좀\s*있다|(?:할|줄|먹일|재울|갈)게|(?:하|먹이|재우)기로/;
const SELF_RX = /^(?:나|나는|나도|난|내가|저는|저도|전|제가)\s/, CAUS_RX = /먹였|먹임|먹이|줬|재웠|재움|씻겼|시켰|갈았|갈아|물렸|쟀|발랐|넣었/;
const OTHERS_RX = /(?:^|[^가-힣])(?:아빠|엄마|내|남편|와이프|아내|나|할머니|할아버지)\s*(?:키|몸무게|체중)/;
const HABIT_RX = /(?:^|[^가-힣])(?:평소|원래|항상|매일|맨날|요즘)(?:에는|에|는|엔)?(?=\s)|[가-힣\d]마다(?=\s|$)|간격|(?:^|\s)텀(?=\s|이|으로|은|$)/;
const COND_RX = /(?:먹으|마시|자|하|주|싸|먹이|재우|씻기)면(?=\s|$)/;
const HORT_RX = /(?:^|[^가-힣])(?:먹|하|자|가|갈|씻|재우|먹이|주)자(?=\s|,|$)/;
// 산 것·만든 것·떨어진 것 이야기는 기록이 아님 (먹였다·쌌다 같은 말이나 양이 같이 있으면 기록)
const STOP_RX = /샀|사\s*왔|사왔|사\s*놨|주문|구매|결제|배송|도착했|떨어졌|다\s*썼|소독|세척|씻어\s*놨|받아\s*왔|받았|타\s*왔|처방|만들었|만들어|끓였|데웠|녹였|얼렸|해동|보관|쏟았|엎질|흘렸|챙겼|골랐|검색|알아봤|추천|광고|리뷰|후기|필요|사야/;
const EVT_RX = /먹(?:었|였|임|음)|마셨|줬(?!는데)|쌌|쌈|갈았|갈아\s*줬|눴|잤|깼|발랐|넣었|쟀|재웠|물렸|씻겼|목욕|응가했|쉬했/;
const TIME_TAIL = new RegExp(`(?:(?:그저께|그제|엊그제|어젯밤|어제|어저께|오늘|${MER}|아까|방금|지금|조금\\s*전에?|좀\\s*전에?|\\d+\\s*시간(?:\\s*\\d+\\s*분|\\s*반)?\\s*(?:쯤|정도)?\\s*전(?:에|쯤)?|\\d+\\s*분\\s*(?:쯤|정도)?\\s*전(?:에|쯤)?|\\d{1,2}\\s*시(?!간)(?:\\s*\\d{1,2}\\s*분|\\s*반)?(?:쯤|경)?(?:에)?|\\d{1,2}:\\d{2}(?:에)?)\\s*)+$`);
const WAKE_RX = /깼|깸|깨웠|깨어났|일어났|일어남|일어나서|일어나자마자|(?:^|[^가-힣])깨서|깨어나서|깨자마자|기상(?!청|예보|캐스터)|눈\s*떴/;
const MERGE = ['growth', 'breast', 'diaper', 'sleep', 'formula', 'pumped', 'pump', 'solid'];

// 말한 문장 → { items: [기록거리], fails: [이유], babyId, text, noteOffer(메모로 남길 수 있는 글) }
export function parseVoice(text, opts = {}) {
  const now = opts.now ?? Date.now(), raw = String(text || '').trim();
  const foods = [...new Set([...(opts.foods || []), ...FOODS0].map(x => String(x).toLowerCase()))].sort((a, b) => b.length - a.length);
  const out = { items: [], fails: [], babyId: null, text: raw, noteOffer: null };
  if (!raw) return out;
  const stop = why => { out.items = []; out.fails = [why]; return out; };
  let body = raw.replace(/^\s*(?:음+|어+|아+|저기|있잖아|그러니까|그니까)[\s,]+/, '');
  // "지아야 …", "우리 서준이는 …" 떼기 — 다른 아기 이름이면 그 아기로
  const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), allNames = [];
  for (const b of opts.babies || []) for (const n of [...new Set((b.names || []).filter(Boolean))]) allNames.push({ id: b.id, n });
  allNames.sort((x, y) => y.n.length - x.n.length);
  const SUF = '(?:아|야|이는|이가|이도|이한테|이에게|이랑|이|는|가|도|한테|에게|랑|하고|와|과|,)?';
  // "서준이 메모 …"처럼 메모 앞에 붙은 이름만 먼저 뗌
  for (const { id, n } of allNames) { const m = body.match(new RegExp(`^\\s*(?:우리\\s*)?${esc(n)}${SUF}\\s+(?=메모|일기)`)); if (m && !out.babyId) { out.babyId = id; body = body.slice(m[0].length); } }
  // 메모·일기: "메모 …", "… 라고 메모해 줘"
  let note = body.match(/^\s*(?:메모|일기)(?:해\s*줘|해줘|해|로|는|장에?)?(?:\s*[:：,]\s*|\s+)([\s\S]+)$/);
  if (!note) { note = body.match(/^([\s\S]+?)\s*(?:메모|일기)(?:로|에|장에)?\s*(?:해\s*줘|해줘|해\s*주세요|남겨\s*줘|적어\s*줘|써\s*줘|저장해\s*줘|기록해\s*줘|해|남겨)[\s.!]*$/);
    if (note) note[1] = note[1].replace(/\s*이?라고$/, '').replace(/([다요야어음함])고$/, '$1'); }
  if (note && note[1].trim()) { out.items.push({ type: 'log', kind: 'note', icon: ICON.note, start: now, end: null, memo: note[1].trim().slice(0, 2000), label: '메모·일기', when: '지금' }); return out; }
  const seen = new Set(out.babyId ? [out.babyId] : []);
  for (const { id, n } of allNames) {
    const rx = new RegExp(`(^|[^가-힣])(?:우리\\s*)?${esc(n)}${SUF}(?=\\s|,|$)\\s*,?\\s*`), m = body.match(rx);
    if (m) { seen.add(id); body = body.replace(rx, '$1 '); }
  }
  if (seen.size > 1) return stop(F.baby1);
  if (seen.size === 1) out.babyId = [...seen][0];
  if ((opts.babies || []).length > 1 && !out.babyId && /(?:^|[^가-힣])(?:첫째|둘째|셋째|막내|큰\s*애|작은\s*애|쌍둥이|둘\s*다\s*(?=분유|모유|수유))/.test(body)) return stop(F.babyName);
  body = body.replace(/^\s*(?:우리\s*)?(?:아기|애기|아가|애|얘)(?:가|는|도)?(?=\s|,)\s*,?\s*/, '').replace(/^\s*(?:엄마|아빠|외?할머니|외?할아버지|친할머니|친할아버지|이모님?|고모|삼촌|선생님)(?:가|이|께서)\s+/, '');
  let s = normalize(body);
  if (!s) return stop(F.what);
  s = s.replace(/(?:^|\s)(?:기록|저장|입력|추가|등록)\s*(?:해\s*줘요?|해\s*주세요|해줘|해|좀)?\s*$/, ' ').replace(/^\s*(?:기록|저장|입력|추가)\s*(?:해\s*줘|해줘|해)\s+/, ' ').replace(/\s+(?:해\s*줘|해\s*주세요|해줘)\s*$/, ' ').trim();
  if (!s) return stop(F.what);
  if (DEL_RX.test(s)) return stop(F.del);
  if (Q_RX.test(s)) return stop(F.question);
  if (UNSURE_RX.test(s)) return stop(F.unsure);
  if (FIX_RX.test(s)) return stop(F.fix);
  if ((SELF_RX.test(s) && !CAUS_RX.test(s)) || OTHERS_RX.test(s)) { out.noteOffer = raw.slice(0, 2000); return stop(F.what); }
  if (HABIT_RX.test(s)) return stop(F.habit);
  if (COND_RX.test(s)) return stop(F.unsure);
  if (HORT_RX.test(s)) return stop(F.future);
  s = s.replace(/자고\s+(일어났|일어남|깼|깸|있)/g, '자고$1').replace(/자다가\s+(깼|일어났)/g, '자다가$1');
  const C = { now, foods, bottle: opts.bottle || null, bottleMixed: !!opts.bottleMixed, feed: opts.feed || null, solidUnit: opts.solidUnit || 'ml', sleeping: opts.sleeping };   // sleeping: 수면 타이머가 켜져 있는지 (모르면 undefined)
  // 문장 나누기: "…먹고 …했어", "…, …", "그리고", "…이랑 …"
  const clauses = s.replace(/([가-힣]고)\s+(?=\S)/g, '$1\u0001').replace(/(일어나서|일어나자마자|깨어나서|깨자마자|(?:^|[^가-힣])깨서)\s+(?=\S)/g, '$1\u0001')
    .split(/\s*(?:,|그리고\s*나서|그리고|그\s*다음에|그다음에|그\s*다음|그러고\s*나서|그러고|다음에|하고\s*나서|고\s*나서|한\s*다음에?|한\s*뒤에?|한\s*후에?)\s*|이랑\s+|\u0001/).map(x => x.trim()).filter(Boolean);
  let parts = [];
  for (const c of clauses) {
    const ks = findKinds(c, foods);
    if (!ks.length) { if (parts.length) parts[parts.length - 1].text += ' ' + c; else parts.push({ text: c, kind: null }); continue; }
    const cut = k => { const m = c.slice(0, k.i).match(TIME_TAIL); return m ? k.i - m[0].length : k.i; };
    const segs = ks.map((k, i) => ({ kind: k.k, text: c.slice(i ? cut(k) : 0, ks[i + 1] ? cut(ks[i + 1]) : undefined).trim() }));
    if (parts.length && parts[parts.length - 1].kind == null) { const pre = parts.pop().text; segs[0].text = pre + ' ' + segs[0].text; }
    for (const g of segs) { const last = parts[parts.length - 1];
      if (g.kind === 'bath' && last && last.kind === 'diaper' && !/목욕|샤워/.test(g.text)) last.text += ' ' + g.text; else parts.push(g); }
  }
  parts.forEach(p => { if (p.kind == null && /먹|마셨|줬|주었/.test(p.text)) p.kind = 'ate'; });
  if (!parts.some(p => p.kind)) { if (FUT_RX.test(s)) return stop(F.future); out.fails.push(F.what); if (raw.length >= 2) out.noteOffer = raw.slice(0, 2000); return out; }
  parts = parts.filter(p => p.kind);
  parts.forEach(p => { p.T = takeTime(p.text, now); });
  parts = parts.filter(p => !(STOP_RX.test(p.text) && !EVT_RX.test(p.text) && !['growth', 'temp'].includes(p.kind) && !amounts(takeDur(p.T.rest).rest).length));
  if (!parts.length) { out.fails.push(F.what); out.noteOffer = raw.slice(0, 2000); return out; }
  // 같은 종류가 이어지면 하나로 ("왼쪽 10분 먹이고 오른쪽 15분", "쉬하고 응가", "3시에 자고 5시에 깼어")
  const timed = p => p.T.t != null || p.T.t2 != null;
  for (let i = 1; i < parts.length; i++) {
    const a = parts[i - 1], b = parts[i]; if (a.kind !== b.kind || !MERGE.includes(a.kind)) continue;
    if (a.kind === 'sleep') { if (WAKE_RX.test(a.text) || !WAKE_RX.test(b.text)) continue; }
    else if (a.kind !== 'growth' && timed(b)) continue;
    a.text += ' ' + b.text; a.T = takeTime(a.text, now); parts.splice(i, 1); i--;
  }
  // 지나가는 말로 나온 잠: "자고 일어나서 …", "7시에 일어나서 …". 깼다는 말은 타이머가 켜져 있을 때만 '수면 끝', 아니면 시간만 뒤 기록에 넘김
  parts.forEach((p, i) => {
    if (p.kind !== 'sleep' || i === parts.length - 1 || !/(?:고|서|다가|자마자|면서)$/.test(p.text.trim()) || /\d+\s*(?:시간|분)/.test(p.T.rest)) return;
    const timed = p.T.t != null || p.T.t2 != null;
    if (WAKE_RX.test(p.text)) { if (timed && /잤|자서|자고|자다가|잠들|재웠/.test(p.text)) p.conn = true;   // "3시에 자고 일어나서 …": 3시가 잠든 시각인지 깬 시각인지 모름
      else if (!C.sleeping) p.skip = true; }
    else if (!timed) p.skip = true; else p.conn = true;
  });
  // 아직 안 한 일
  for (const p of parts) if (FUT_RX.test(p.text) && !/려고\s*(?:했|하다|해서)/.test(p.text)) p.fut = true;
  // 시간 물려받기(차례대로): 앞에서 시간을 말했으면 뒤 기록은 앞 기록이 끝난 시각. 뒤에만 말했으면 앞 기록 시간은 알 수 없음 → 되물음
  let base = null, seenT = false;
  const laterTimed = i => parts.slice(i + 1).find(q => q.kind !== 'growth' && (q.T.t != null || q.T.t2 != null));
  parts.forEach((p, i) => {
    let T = p.T;
    if (p.skip) { if (T.t != null) { base = T.t; seenT = true; } else if (T.nowWord) { base = null; seenT = true; } return; }
    if (!T.has && p.kind !== 'growth') {
      if (base != null) T = { ...T, t: base, has: true };
      else if (!seenT) { const nx = laterTimed(i);
        if (nx) { if (p.kind === 'sleep' && /\d+\s*(?:시간|분)/.test(T.rest) && nx.T.t != null) T = { ...T, t2: nx.T.t, until: true, has: true }; else p.earlier = true; } }
    }
    const r = p.fut ? { fail: F.future } : p.conn ? { fail: F.sleepHow } : p.earlier ? { fail: F.earlier } : parseOne(p.kind, T.rest, T, C);
    if (p.kind !== 'growth') { if (T.t != null || T.t2 != null) { base = r.fail ? T.t ?? T.t2 : r.end ?? r.start; seenT = true; } else if (T.nowWord) { base = null; seenT = true; } }
    if (r.fail) { if (!out.fails.includes(r.fail)) out.fails.push(r.fail); return; }
    if (r.type === 'sleepEnd') C.sleeping = C.sleeping === undefined ? undefined : false; else if (r.type === 'sleepStart') C.sleeping = C.sleeping === undefined ? undefined : true;
    out.items.push({ ...r, when: r.type === 'growth' ? dayLabel(r.start, now) : whenLabel(r.start, now) });
  });
  // 잠은 한 번에 하나. 단 "깨서 … 다시 잤어"(끝 → 시작), "2시간 자고 … 다시 잤어"(기록 → 시작)는 됨
  const sl = out.items.filter(i => i.kind === 'sleep');
  if (sl.length > 2 || (sl.length === 2 && !(sl[0].type !== 'sleepStart' && sl[1].type === 'sleepStart' && sl[1].start >= (sl[0].end ?? sl[0].start)))) return stop(F.one);
  if (!out.items.length && out.fails.includes(F.what) && !out.noteOffer && raw.length >= 2) out.noteOffer = raw.slice(0, 2000);
  return out;
}
// 음성 인식이 준 여러 후보 가운데 규칙에 맞는 첫 문장 고르기
export function parseBest(alts, opts = {}) {
  const list = (Array.isArray(alts) ? alts : [alts]).map(x => String(x || '').trim()).filter(Boolean);
  let first = null;
  for (const t of list) { const r = parseVoice(t, opts); if (!first) first = r; if (r.items.length && !r.fails.length) return r; }
  return first || parseVoice('', opts);
}
// 말이 끝난 것처럼 보이는지 (글로 쓸 때 자동 기록은 이럴 때만)
export const looksDone = t => /(어|아|여|요|다|음|함|네|지|죠|줘|임|ㅁ)\s*[.!~]*\s*$/.test(String(t || '').trim());
