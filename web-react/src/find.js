// 나모: "오늘 사진 올라왔나?"처럼 우리 앱 자료를 묻는 말을 알아듣기. 자료는 앱이 직접 찾고 AI 회사로 보내지 않음
const DAY = 864e5, KST = 9 * 3600e3, WD = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
const day0 = t => Math.floor((t + KST) / DAY) * DAY - KST;   // 한국 시각 그날 0시
const at = (y, m, d) => Date.UTC(y, m, d) - KST;
// 언제를 묻는지. next: 앞날을 묻는 것(일정)
export function whenOf(text, now = Date.now(), next = false) {
  const s = String(text || '').replace(/\s+/g, ''), t0 = day0(now), k = new Date(now + KST), y = k.getUTCFullYear(), mo = k.getUTCMonth(), wd = (k.getUTCDay() + 6) % 7;   // 월요일부터
  const w0 = t0 - wd * DAY, r = (from, to, label, one) => ({ from, to, label, one: !!one });
  let m;
  if ((m = /(\d{1,2})월(\d{1,2})일/.exec(s)) && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) { let f = at(y, m[1] - 1, +m[2]); if (!next && f > now) f = at(y - 1, m[1] - 1, +m[2]); if (next && f < t0) f = at(y + 1, m[1] - 1, +m[2]); return r(f, f + DAY, `${+m[1]}월 ${+m[2]}일`, 1); }
  if ((m = /(?:^|[^\d월])(\d{1,2})일(?!째|동안|간)/.exec(s)) && +m[1] >= 1 && +m[1] <= 31) { let f = at(y, mo, +m[1]); if (next && f < t0) f = at(y, mo + 1, +m[1]); if (!next && f > now) f = at(y, mo - 1, +m[1]); return r(f, f + DAY, `${+m[1]}일`, 1); }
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
  if (next && (m = /(?:^|[^가-힣])?([월화수목금토일])요일/.exec(s))) { const f = t0 + ((WD[m[1]] - k.getUTCDay() + 7) % 7) * DAY; return r(f, f + DAY, `${m[1]}요일`, 1); }
  if (/최근|요즘|요새/.test(s)) return next ? r(t0, t0 + 14 * DAY, '앞으로 2주') : r(t0 - 6 * DAY, t0 + DAY, '최근 7일');
  return null;
}
const ORDER = /올려줘|올려줄|찍어줘|넣어줘|추가해|등록해|지워|삭제|바꿔|수정해|만들어|보내줘|기록해|적어줘|남겨/;
const GENERAL = /보통|평균|정상|괜찮|이유|추천|방법|어떻게(?!돼)|해도|될까|언제부터|개월에|개월엔|좋을까/;
// 무엇을 묻는지: photo·comment·like·event·growth·visit·health·age. 아니면 null
export function findIntent(text) {
  const s = String(text || '').replace(/\s+/g, ''); if (!s || s.length > 60 || ORDER.test(s) || GENERAL.test(s)) return null;
  const q = /[?？]|있어|있나|있니|없어|없나|몇|얼마|누가|누구|언제|뭐|무슨|무엇|알려|보여|찾아|확인|나요|까요|어때|했어|했나|했니|올라왔|올렸|왔어|왔나|왔니|이야$/.test(s), short = s.length <= 9;
  if (/댓글|답글/.test(s) && (q || short)) return 'comment';
  if (/좋아요|하트/.test(s) && (q || short) && /눌|몇|누가|받|달/.test(s)) return 'like';
  if (/사진|영상|동영상|앨범|게시물|새글|올라온/.test(s) && (q || short) && !/첫사진|예쁜|잘찍/.test(s)) return 'photo';
  if (/(?:누가|누구|가족|할머니|할아버지|엄마|아빠|이모|고모|삼촌).{0,8}(?:들어왔|들어와|접속|다녀갔|방문했|봤어|봤나|보고갔)/.test(s) || /접속(?:기록|현황)|방문기록/.test(s)) return 'visit';
  if (/(?:몸무게|체중|키|머리둘레).{0,8}(?:몇|얼마|어때|알려|보여|변화|[?？])|얼마나(?:컸|자랐|크)|성장기록/.test(s) && !/kg|킬로|키로|cm|센치/.test(s)) return 'growth';
  if (/건강기록|병원기록|진료기록/.test(s) && (q || short)) return 'health';
  if (/일정|스케줄|스케쥴|약속|캘린더/.test(s) && (q || short) || /(?:오늘|내일|모레|이번주|다음주|주말|\d+일|요일).{0,6}(?:뭐있|뭐해|할일|무슨일)/.test(s)) return 'event';
  if (/(?:태어난지|생후|지금).{0,6}(?:며칠|몇일|몇주|몇개월|몇살)|(?:며칠|몇일|몇개월|몇살)(?:됐|이야|이지|된|지났)/.test(s)) return 'age';
  return null;
}
// AI가 "이건 앱 자료예요"라고 돌려준 말 → 같은 뜻으로
const APP = { 사진: 'photo', 댓글: 'comment', 좋아요: 'like', 일정: 'event', 성장: 'growth', 접속: 'visit', 건강기록: 'health', 나이: 'age', 수유: 'feed', 잠: 'sleep', 기저귀: 'diaper', 접종: 'vax', 혜택: 'gov', 청약: 'home', 소아과: 'hosp' };
export const appWhat = s => APP[String(s || '').trim()] || null;
