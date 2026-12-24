/* 우리 가족 이모티콘 만들기: 화면과 본체가 같이 쓰는 것 (표현 목록·중복 확인·안내 글) */
export const MAX_PHRASES = 28,
  MAX_LEN = 14;
export const STYLES = [
  ['cute', '🐻', '귀여운 캐릭터'],
  ['hand', '🖍️', '손그림'],
  ['3d', '🧸', '3D 캐릭터'],
  ['real', '📷', '실사'],
];
// 고른 스타일에 따라 캐릭터 후보 4개가 어떻게 나오는지
export function styleTip(sel, styles) {
  const nm = k => (STYLES.find(s => s[0] === k) || [])[2];
  if (!sel.length) return `고르지 않으면 ${styles.length}가지 스타일을 섞어서 캐릭터 4개를 보여드려요.`;
  if (sel.length === 1) return `캐릭터 4개가 모두 ${nm(sel[0])} 스타일로 나와요.`;
  const n = sel.map((_, i) => [0, 1, 2, 3].filter(k => k % sel.length === i).length); // 서버(sticker-ai)가 네 칸에 나누는 방법과 같음
  return `${sel.map((k, i) => `${nm(k)} ${n[i]}개`).join(', ')}가 나와요. 그중 하나를 고르면 돼요.`;
}
export const SUGGEST = {
  adult: ['사랑해', '밥 먹었니?', '보고 싶어', '고마워', '화이팅!', '잘 자', '조심히 와', '전화 줘', '수고했어', '아이고'],
  child: ['할머니 사랑해', '아빠 언제 와?', '맘마 주세요', '보고 싶어요', '까꿍!', '안아 줘', '놀자!', '졸려요', '고마워요', '뽀뽀 쪽'],
};
// 띄어쓰기·문장부호만 다르면 같은 표현
export const phraseKey = s =>
  String(s || '')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
// 표현 넣기 → { list, err }. 쉼표·줄바꿈으로 여러 개를 한 번에 넣을 수 있음
export function addPhrases(list, input) {
  const out = [...list];
  let err = '';
  for (const raw of String(input || '').split(/[,\n]/)) {
    const t = raw.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (t.length > MAX_LEN) {
      err = `한 표현은 ${MAX_LEN}글자까지 넣을 수 있어요.`;
      continue;
    }
    const k = phraseKey(t);
    if (!k) {
      err = '글자가 들어간 표현을 적어 주세요.';
      continue;
    }
    if (out.some(x => phraseKey(x) === k)) {
      err = `'${t}'은(는) 이미 있어요.`;
      continue;
    }
    if (out.length >= MAX_PHRASES) {
      err = `표현은 ${MAX_PHRASES}개까지 넣을 수 있어요.`;
      break;
    }
    out.push(t);
  }
  return { list: out, err };
}
const MSG = {
  more: '다시 보기는 한 번만 할 수 있어요. 나온 캐릭터 중에서 골라 주세요.',
  job: '만들던 이모티콘을 찾지 못했어요. 창을 닫았다 다시 열어 주세요.',
  pay: '결제가 확인되지 않았어요. 창을 닫았다 다시 열어 주세요.',
  nokey: '그림 AI가 아직 연결되지 않았어요.',
  off: '지금은 이모티콘을 만들 수 없어요.',
  paid: '준비 중인 기능이에요.',
  member: '가족만 만들 수 있어요.',
  child: '아이 사진으로 만들기는 준비 중이에요.',
  child_real: '아이는 캐릭터 스타일로만 만들 수 있어요.',
  daily: '오늘 만들 수 있는 횟수를 다 썼어요. 내일 다시 만들어 주세요.',
  busy: '지금 만드는 사람이 많아요. 내일 다시 해 주세요.',
  regen: '이 묶음에서 다시 그릴 수 있는 횟수를 다 썼어요.',
  tries: '여러 번 해도 그려지지 않았어요. 다른 표현으로 만들어 주세요.',
  photos: '사진을 3장에서 5장 골라 주세요.',
  consent: '사진 사용 동의가 필요해요.',
  blocked: '이 사진이나 표현으로는 그릴 수 없어요. 다른 것으로 해 주세요.',
  draw: '그림을 그리지 못했어요. 다시 해 주세요.',
};
export const stickerErr = c => MSG[c] || '잠시 문제가 있었어요. 다시 해 주세요.';

/* 2×2 한 장에서 스티커 4개 나누기. alpha: 투명도 배열(n×n). 붙어 있는 덩어리마다 가운데가 들어 있는 칸의 것으로 봄 → 칸을 조금 넘은 팔·소품도 안 잘림.
   돌려줌: 칸마다 { box:[x0,y0,x1,y1] } 또는 null(비었거나, 옆 칸과 붙어 있어 나눌 수 없음). own: 픽셀이 어느 칸 것인지(-1 없음) */
export function splitSheet(alpha, n) {
  const own = new Int8Array(n * n).fill(-1),
    seen = new Uint8Array(n * n),
    q = new Int32Array(n * n),
    H = n / 2;
  const out = [0, 1, 2, 3].map(() => ({ box: [n, n, 0, 0], area: 0, main: 0, bad: false }));
  for (let s = 0; s < n * n; s++) {
    if (seen[s] || alpha[s] < 24) continue;
    let h = 0,
      t = 0,
      sx = 0,
      sy = 0,
      x0 = n,
      y0 = n,
      x1 = 0,
      y1 = 0;
    q[t++] = s;
    seen[s] = 1;
    const quad = [0, 0, 0, 0];
    while (h < t) {
      const p = q[h++],
        x = p % n,
        y = (p / n) | 0;
      sx += x;
      sy += y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      quad[(y >= H ? 2 : 0) + (x >= H ? 1 : 0)]++;
      for (const m of [x > 0 ? p - 1 : -1, x < n - 1 ? p + 1 : -1, y > 0 ? p - n : -1, y < n - 1 ? p + n : -1])
        if (m >= 0 && !seen[m] && alpha[m] >= 24) {
          seen[m] = 1;
          q[t++] = m;
        }
    }
    if (t < n * n * 0.00004) continue; // 티끌
    const k = (sy / t >= H ? 2 : 0) + (sx / t >= H ? 1 : 0),
      o = out[k];
    for (let i = 0; i < t; i++) own[q[i]] = k;
    if (t > n * n * 0.01)
      quad.forEach((c, z) => {
        if (z !== k && c > t * 0.2) {
          o.bad = true;
          out[z].bad = true;
        }
      }); // 두 칸에 크게 걸친 덩어리 = 스티커끼리 붙음
    o.area += t;
    o.main = Math.max(o.main, t);
    o.box = [Math.min(o.box[0], x0), Math.min(o.box[1], y0), Math.max(o.box[2], x1), Math.max(o.box[3], y1)];
  }
  return { own, cells: out.map(o => (o.bad || o.main < n * n * 0.02 ? null : { box: o.box })) };
}

// 묶음을 내가 정한 순서로. 순서에 없는 것: 새로 생긴 가족 묶음은 맨 앞, 기본 묶음은 맨 뒤
export function orderPacks(packs, order) {
  const at = new Map((order || []).map((id, i) => [String(id), i])),
    rank = p => (at.has(p.id) ? at.get(p.id) : p.id === 'base' ? 1e9 : -1);
  return packs
    .map((p, i) => [rank(p), i, p])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(x => x[2]);
}
