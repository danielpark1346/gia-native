// 나모: "오늘 사진 올라왔나?"처럼 우리 앱 자료를 묻는 말을 알아듣기. 자료는 앱이 직접 찾고 AI 회사로 보내지 않음
const DAY = 864e5,
  KST = 9 * 3600e3,
  WD = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
const day0 = t => Math.floor((t + KST) / DAY) * DAY - KST; // 한국 시각 그날 0시
const at = (y, m, d) => Date.UTC(y, m, d) - KST;
// 언제를 묻는지. next: 앞날을 묻는 것(일정)
export function whenOf(text, now = Date.now(), next = false) {
  const s = String(text || '').replace(/\s+/g, ''),
    t0 = day0(now),
    k = new Date(now + KST),
    y = k.getUTCFullYear(),
    mo = k.getUTCMonth(),
    wd = (k.getUTCDay() + 6) % 7; // 월요일부터
  const w0 = t0 - wd * DAY,
    r = (from, to, label, one) => ({ from, to, label, one: !!one });
  let m;
  if ((m = /(\d{1,2})월(\d{1,2})일/.exec(s)) && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) {
    let f = at(y, m[1] - 1, +m[2]);
    if (!next && f > now) f = at(y - 1, m[1] - 1, +m[2]);
    if (next && f < t0) f = at(y + 1, m[1] - 1, +m[2]);
    return r(f, f + DAY, `${+m[1]}월 ${+m[2]}일`, 1);
  }
  if ((m = /(?:^|[^\d월])(\d{1,2})일(?!째|동안|간)/.exec(s)) && +m[1] >= 1 && +m[1] <= 31) {
    let f = at(y, mo, +m[1]);
    if (next && f < t0) f = at(y, mo + 1, +m[1]);
    if (!next && f > now) f = at(y, mo - 1, +m[1]);
    return r(f, f + DAY, `${+m[1]}일`, 1);
  }
  if (/그저께|그제|엊그제/.test(s)) return r(t0 - 2 * DAY, t0 - DAY, '그제', 1);
  if (/어제|어젯|간밤/.test(s)) return r(t0 - DAY, t0, '어제', 1);
  if (/모레/.test(s)) return r(t0 + 2 * DAY, t0 + 3 * DAY, '모레', 1);
  if (/내일/.test(s)) return r(t0 + DAY, t0 + 2 * DAY, '내일', 1);
  if (/오늘|방금|아까/.test(s)) return r(t0, t0 + DAY, '오늘', 1);
  if (/다음주/.test(s)) return r(w0 + 7 * DAY, w0 + 14 * DAY, '다음 주');
  if (/지난주|저번주/.test(s)) return r(w0 - 7 * DAY, w0, '지난주');
  if (/주말/.test(s)) return next || wd >= 5 ? r(w0 + 5 * DAY, w0 + 7 * DAY, '이번 주말') : r(w0 - 2 * DAY, w0, '지난 주말');
  if (/이번주|금주/.test(s)) return r(w0, w0 + 7 * DAY, '이번 주');
  if (/다음달/.test(s)) return r(at(y, mo + 1, 1), at(y, mo + 2, 1), '다음 달');
  if (/지난달|저번달/.test(s)) return r(at(y, mo - 1, 1), at(y, mo, 1), '지난달');
  if (/이번달|이달/.test(s)) return r(at(y, mo, 1), at(y, mo + 1, 1), '이번 달');
  if (next && (m = /(?:^|[^가-힣])?([월화수목금토일])요일/.exec(s))) {
    const f = t0 + ((WD[m[1]] - k.getUTCDay() + 7) % 7) * DAY;
    return r(f, f + DAY, `${m[1]}요일`, 1);
  }
  if (/최근|요즘|요새/.test(s)) return next ? r(t0, t0 + 14 * DAY, '앞으로 2주') : r(t0 - 6 * DAY, t0 + DAY, '최근 7일');
  return null;
}
// 폰으로 빨리 쓴 말 바로잡기: 잇니 → 있니, 햇어 → 했어, 됬나 → 됐나. 뜻이 달라질 수 있는 말(잇몸·갓난·업어줘)은 그대로 둠
const SS = {
  잇: '있',
  햇: '했',
  왓: '왔',
  갓: '갔',
  엇: '었',
  앗: '았',
  겟: '겠',
  봣: '봤',
  줫: '줬',
  됫: '됐',
  켯: '켰',
  렷: '렸',
  졋: '졌',
  셧: '셨',
  랏: '랐',
  낫: '났',
};
export const fixTypo = t =>
  String(t == null ? '' : t)
    .replace(/됬/g, '됐')
    .replace(/([잇햇왓엇앗겟봣줫됫켯렷졋셧랏])(?=어|니|냐|나(?!가|온)|는|을|음|지|던|다|습|엇|었|네)/g, m => SS[m])
    .replace(/갓(?=어|니|냐|다|지|던|나(?:요|[?？\s]|$))/g, '갔')
    .replace(/업(?=니(?:[?？\s]|$)|냐|나요|는지)/g, '없')
    .replace(/모(?=야(?:[?？\s]|$)|있어)/g, (m, i, a) => (/[가-힣]/.test(a[i - 1] || '') ? m : '뭐'))
    .replace(/스캐줄|스케쥴/g, '스케줄')
    .replace(/캘린터|켈린더|캘랜더|카렌더/g, '캘린더');
const ORDER = /올려줘|올려줄|찍어줘|넣어줘|추가해|등록해|지워|삭제|바꿔|수정해|만들어|보내줘|기록해|적어줘|남겨/;
const GENERAL = /보통|평균|정상|괜찮|이유|추천|방법|어떻게(?!돼)|해도|될까|언제부터|개월에|개월엔|좋을까/;
// 무엇을 묻는지: photo·comment·like·event·growth·visit·health·age. 아니면 null
export function findIntent(text) {
  const s = fixTypo(text).replace(/\s+/g, '');
  if (!s || s.length > 60 || ORDER.test(s) || GENERAL.test(s)) return null;
  const q =
      /[?？]|있어|있나|있니|없어|없나|몇|얼마|누가|누구|언제|뭐|무슨|무엇|알려|보여|찾아|확인|나요|까요|어때|했어|했나|했니|올라왔|올렸|왔어|왔나|왔니|이야$|(?:니|냐|나|까|는지|을지|ㄴ가)$/.test(
        s,
      ),
    short = s.length <= 9;
  if (/댓글|답글/.test(s) && (q || short)) return 'comment';
  if (/좋아요|하트/.test(s) && (q || short) && /눌|몇|누가|받|달/.test(s)) return 'like';
  if (/사진|영상|동영상|앨범|게시물|새글|올라온/.test(s) && (q || short) && !/첫사진|예쁜|잘찍/.test(s)) return 'photo';
  if (
    /(?:누가|누구|가족|할머니|할아버지|엄마|아빠|이모|고모|삼촌).{0,8}(?:들어왔|들어와|접속|다녀갔|방문했|봤어|봤나|보고갔)/.test(s) ||
    /접속(?:기록|현황)|방문기록/.test(s)
  )
    return 'visit';
  if (
    /(?:몸무게|체중|키|머리둘레).{0,8}(?:몇|얼마|어때|알려|보여|변화|[?？])|얼마나(?:컸|자랐|크)|성장기록/.test(s) &&
    !/kg|킬로|키로|cm|센치/.test(s)
  )
    return 'growth';
  if (/건강기록|병원기록|진료기록/.test(s) && (q || short)) return 'health';
  if (
    /일정|스케줄|약속|캘린더/.test(s) ||
    (/(?:병원|소아과|클리닉|치과|예약|모임|여행|촬영|돌잔치).{0,6}(?:언제|며칠|몇시|몇일)(?!부터|까지)/.test(s) && !/문|여는|열어|열|닫/.test(s)) ||
    /(?:오늘|내일|모레|이번주|다음주|주말|\d+일|요일).{0,6}(?:뭐있|뭐해|할일|무슨일)/.test(s)
  )
    return 'event';
  if (/(?:태어난지|생후|지금).{0,6}(?:며칠|몇일|몇주|몇개월|몇살)|(?:며칠|몇일|몇개월|몇살)(?:됐|이야|이지|된|지났)/.test(s)) return 'age';
  return null;
}
// AI가 엉뚱하게 "볼 수 없어요"라고 했을 때: 말에 든 낱말만 보고 앱이 직접 찾음
export const cantSee = t => String(t || '').length < 200 && /(?:조회|확인|열람|접근|찾아볼|볼)[가-힣\s]{0,6}수(?:가|는)?\s*없/.test(String(t || ''));
export function findLoose(text) {
  const s = fixTypo(text).replace(/\s+/g, '');
  for (const [k, r] of [
    ['event', /일정|캘린더|스케줄|약속|예약/],
    ['comment', /댓글|답글/],
    ['photo', /사진|영상|앨범/],
    ['growth', /몸무게|체중|키|성장/],
    ['visit', /접속|들어왔|다녀갔|방문/],
    ['health', /건강기록|병원기록/],
  ])
    if (r.test(s)) return k;
  return null;
}
// AI가 "이건 앱 자료예요"라고 돌려준 말 → 같은 뜻으로
const APP = {
  사진: 'photo',
  댓글: 'comment',
  좋아요: 'like',
  일정: 'event',
  성장: 'growth',
  접속: 'visit',
  건강기록: 'health',
  나이: 'age',
  수유: 'feed',
  잠: 'sleep',
  기저귀: 'diaper',
  접종: 'vax',
  혜택: 'gov',
  청약: 'home',
  소아과: 'hosp',
};
export const appWhat = s => APP[String(s || '').trim()] || null;
// 기록하려는 말인지: 기록할 낱말이나 숫자가 있을 때만. 아니면 그냥 하는 말("아니 내가 배고파", "오늘 너무 힘들다")이라 대화로 받음
const REC =
  /\d|분유|수유|모유|유축|맘마|젖|먹었|먹임|먹였|먹고|마셨|비웠|기저귀|응가|똥|쉬했|쉬야|오줌|소변|대변|잤|잠들|재웠|재움|낮잠|깼|일어났|체온|몸무게|머리둘레|목욕|씻겼|비타민|유산균|이유식|간식|트림|터미|왼쪽|오른쪽|기록|적어/;
const SELF = /(?:^|아니|근데|그런데|오늘|너무|진짜)(?:나는?|난|나도|내가|저는?|저도|제가)(?!눠)/;
export const isRec = t => {
  const s = fixTypo(t).replace(/\s+/g, '');
  return REC.test(s) && !(SELF.test(s) && !/\d|먹였|재웠|갈았|씻겼|분유|수유|모유|유축|기저귀|기록|적어/.test(s));
};
// 지난 어느 때의 사진인지: 작년 이맘때, 한 달 전, 여름에, 작년 크리스마스, 태어난 날, 백일 때, 50일 때, 3개월 때, 10월. birth: 'YYYY-MM-DD'
export function pastOf(text, now = Date.now(), birth = null) {
  const s = fixTypo(text).replace(/\s+/g, ''),
    t0 = day0(now),
    k = new Date(now + KST),
    y = k.getUTCFullYear(),
    mo = k.getUTCMonth(),
    dd = k.getUTCDate(),
    R = (from, to, label) => ({ from, to: Math.min(to, t0 + DAY), label, past: true });
  let m;
  const b0 = birth ? Date.parse(String(birth).slice(0, 10) + 'T00:00:00+09:00') : null,
    H = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일: 1, 이: 2, 삼: 3, 육: 6 },
    num = x => H[x] || +x;
  if (b0) {
    if (/태어난날|태어났을때|낳은날|출생|갓태어/.test(s)) return R(b0, b0 + 3 * DAY, '태어났을 때');
    if (/태어나서|태어난뒤|지금까지|처음부터|전체|전부다/.test(s)) return R(b0, t0 + DAY, '태어나서 지금까지');
    if (/신생아때|신생아시절|조리원/.test(s)) return R(b0, b0 + 28 * DAY, '신생아 때');
    if (/백일/.test(s)) return R(b0 + 94 * DAY, b0 + 105 * DAY, '백일 무렵');
    if (/(?:첫돌|돌잔치|돌때|돌무렵|돌사진)/.test(s)) return R(b0 + 355 * DAY, b0 + 376 * DAY, '돌 무렵');
    if ((m = /(?:생후)?(\d{1,3})일(?:때|무렵|쯤|경|됐을때)/.exec(s))) return R(b0 + (m[1] - 3) * DAY, b0 + (+m[1] + 2) * DAY, `${+m[1]}일 무렵`);
    if ((m = /(?:생후)?(\d{1,2}|한|두|세|네|다섯|여섯)(?:개월|달)(?:때|무렵|쯤|됐을때)/.exec(s))) {
      const n = num(m[1]),
        b = new Date(b0 + KST),
        f = at(b.getUTCFullYear(), b.getUTCMonth() + n, b.getUTCDate());
      return R(f - 7 * DAY, f + 21 * DAY, `${n}개월 무렵`);
    }
  }
  const yr = /재작년/.test(s) ? y - 2 : /작년|지난해/.test(s) ? y - 1 : (m = /(20\d{2})년/.exec(s)) ? +m[1] : null,
    yl = yr == null ? '' : yr === y - 1 ? '작년 ' : yr === y - 2 ? '재작년 ' : yr === y ? '올해 ' : yr + '년 ';
  if ((m = /(\d{1,2}|한|두|세|일|이|삼)년전/.exec(s))) {
    const n = num(m[1]),
      c = at(y - n, mo, dd);
    return /오늘/.test(s) ? R(c, c + DAY, `${n}년 전 오늘`) : R(c - 10 * DAY, c + 11 * DAY, `${n}년 전 이맘때`);
  }
  if ((m = /(\d{1,2}|한|두|세|네|다섯|여섯)(?:개월|달)전/.exec(s))) {
    const n = num(m[1]),
      c = at(y, mo - n, dd);
    return R(c - 5 * DAY, c + 6 * DAY, `${n === 1 ? '한 달' : n + '개월'} 전`);
  }
  if ((m = /(\d{1,2}|한|일|이|삼)주(?:일)?전/.exec(s))) {
    const n = num(m[1]),
      c = t0 - n * 7 * DAY;
    return R(c - 2 * DAY, c + 3 * DAY, `${n === 1 ? '일주일' : n + '주'} 전`);
  }
  if ((m = /(\d{1,3})일전/.exec(s))) {
    const c = t0 - m[1] * DAY;
    return R(c, c + DAY, `${+m[1]}일 전`);
  }
  if (/크리스마스|성탄/.test(s)) {
    const Y = yr != null ? yr : t0 >= at(y, 11, 24) ? y : y - 1;
    return R(at(Y, 11, 24), at(Y, 11, 26), yl + '크리스마스');
  }
  if ((m = /(봄|여름|가을|겨울)/.exec(s))) {
    const a = { 봄: 2, 여름: 5, 가을: 8, 겨울: 11 }[m[1]];
    let Y = yr != null ? yr : at(y, a, 1) <= now ? y : y - 1;
    if (m[1] === '겨울' && yr == null && mo < 2) Y = y - 1;
    return R(at(Y, a, 1), at(Y, a + 3, 1), (yl || (Y === y ? '올해 ' : '지난 ')) + m[1]);
  }
  if ((m = /(\d{1,2})월(\d{1,2})일/.exec(s)) && yr != null) {
    const f = at(yr, m[1] - 1, +m[2]);
    return R(f, f + DAY, `${yl}${+m[1]}월 ${+m[2]}일`);
  }
  if ((m = /(\d{1,2})월(?!\d)/.exec(s)) && +m[1] >= 1 && +m[1] <= 12) {
    const Y = yr != null ? yr : +m[1] - 1 <= mo ? y : y - 1;
    return R(at(Y, m[1] - 1, 1), at(Y, +m[1], 1), `${yl}${+m[1]}월`);
  }
  if (yr != null && yr < y && /이맘때|이때쯤|요맘때|오늘/.test(s)) {
    const c = at(yr, mo, dd);
    return /오늘/.test(s) ? R(c, c + DAY, yl + '오늘') : R(c - 14 * DAY, c + 15 * DAY, yl + '이맘때');
  }
  if (yr != null) return R(at(yr, 0, 1), at(yr + 1, 0, 1), yl.trim());
  if (/올해/.test(s)) return R(at(y, 0, 1), t0 + DAY, '올해');
  return null;
}
