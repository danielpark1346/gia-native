/* 말로 기록 3: 양·종류 알아듣기 (한 가지 기록) */
import { DAY, F, HOUR, ICON, MEDS, MIN } from './words.js';
import { dayKey, hm, kday0, num, takeDur } from './when.js';
import { COND_RX, DEL_RX, FIX_RX, FUT_RX, HORT_RX, Q_RX, WAKE_RX } from './signs.js';

/* ---------- 양 읽기 ---------- */
const NUM_SRC =
  '(^|[^\\d.])(\\d+(?:\\.\\d+)?)(?:\\s*(ml|g(?![a-z])))?(?!\\d|\\.\\d|\\s*(?:번|회|개월|개|일|살|명|kg|cm|시|분|숟|스푼|그릇|입|모금|방울|알|포|병|통|팩|컵|끼|장|차례|봉|주|월|년|째|%|퍼|mg|단계|호|인분|가지|종류|조각|공기|온스|oz))';
// 숫자마다 역할: eat(먹은 양) · prep(탄·준 양) · left(남긴 양) · add(더 먹은 양)
export function amounts(s) {
  const out = [],
    rx = new RegExp(NUM_SRC, 'g');
  let m;
  while ((m = rx.exec(s))) {
    const i = m.index + m[1].length,
      before = s.slice(0, i),
      after = s.slice(m.index + m[0].length);
    const tail = after.match(/^\s*(?:을|를|은|는|이|가|만|씩|정도|쯤|가량|이나|밖에|도)*\s*/)[0],
      rest = after.slice(tail.length);
    const rest2 = rest.replace(/^(?:(?:다|잘|겨우|전부|싹|모두|쭉|꿀꺽|금방|빨리|천천히|맛있게|한\s*번에)\s+)+/, '');
    let role = '';
    if (/^(?:남겼|남김|남기|남았|남음|남아|남고|남은|버렸|버림)/.test(rest)) role = 'left';
    else if (/(?:더|또|추가로?)\s*$/.test(before) || /^(?:더|또|추가)/.test(rest)) role = 'add';
    else if (
      /^(?:탔|타서|탄|타고|타\s*줬|타\s*놨|타\s*놓|줬는데|줬더니|줬지만|주니까|중에|중(?=\s|$)|짜리|준비|만들|먹이다|주다가|먹다가|먹였는데|먹이는데|먹이려|주려|줄려|먹일려)/.test(
        rest,
      )
    )
      role = 'prep';
    else if (
      /^(?:먹|마셨|마시|줬|주었|원샷|클리어|완분|완밥|비웠|해치웠|뚝딱|흡입|수유|했|함)/.test(rest2) ||
      (/밖에/.test(tail) && /^(?:안|못)\s*(?:먹|마셨|마시)/.test(rest))
    )
      role = 'eat';
    out.push({ n: +m[2], unit: m[3] || '', i, role, each: /씩/.test(tail) });
    rx.lastIndex = m.index + m[0].length;
  }
  return out;
}
// 실제로 먹은 양: "120 타서 40 남겼어" → 80, "60 줬는데 반만" → 30, "80 먹고 40 더" → 120. 헷갈리면 { ask }
function eaten(s) {
  const nums = amounts(s),
    by = r => nums.filter(x => x.role === r),
    sum = a => a.reduce((t, x) => t + x.n, 0);
  const E = by('eat'),
    A = by('add'),
    P = by('prep'),
    L = by('left'),
    U = by('');
  const half = /반만|절반|반\s*(?:정도|쯤|밖에)?\s*(?:만\s*)?(?:먹|마셨|마시|남)|반쯤/.test(s);
  const part =
    /다\s*(?:는\s*)?(?:못|안)\s*(?:먹|마셨|마시)|못\s*다\s*먹|(?:조금|좀|약간|살짝|많이|꽤)\s*남|남겼|남김|남기고|남았|남음|먹다\s*(?:말|남)/.test(s);
  const all =
    !part && /다\s*(?:먹|마셨|마시|비웠|비움)|완분|완밥|원샷|클리어|해치웠|뚝딱|흡입|싹\s*(?:비|다)|남김\s*없이|전부\s*(?:다\s*)?먹/.test(s);
  if (nums.some(x => x.each) || /(?:^|[^\d])(?:[2-9]|\d{2,})\s*(?:번(?!째)|회|차례)/.test(s)) return { ask: F.one };
  const unit = (nums.find(x => x.unit) || {}).unit || '';
  if (nums.some(x => x.unit && x.unit !== unit)) return { ask: F.amount1 };
  if (!nums.length) return half || part ? { ask: F.actual } : { n: null, unit: '' };
  let n = null,
    calc = '';
  if (P.length === 1 && L.length === 1 && !E.length && !A.length && !U.length) {
    n = P[0].n - L[0].n;
    calc = `${P[0].n}에서 ${L[0].n} 남김`;
  } else if (E.length === 1 && (!U.length || (U.length === 1 && part && !A.length && U[0].n >= E[0].n))) {
    n = E[0].n + sum(A);
    if (A.length) calc = [E[0].n, ...A.map(x => x.n)].join('+');
  } else if (!E.length && A.length && U.length <= 1 && !P.length && !L.length) {
    n = sum(U) + sum(A);
    if (U.length || A.length > 1) calc = [...U, ...A].map(x => x.n).join('+');
  } else if (!E.length && !A.length && !L.length && P.length === 1 && U.length === 1) {
    if (U[0].n > P[0].n) return { ask: F.amount1 };
    n = U[0].n;
  } else if (!E.length && !A.length && L.length === 1 && U.length === 1 && !P.length) {
    n = U[0].n - L[0].n;
    calc = `${U[0].n}에서 ${L[0].n} 남김`;
  } else if (!E.length && !A.length && !L.length && P.length + U.length === 1) {
    const x = (P[0] || U[0]).n;
    if (half) {
      n = x / 2;
      calc = `${x}의 반`;
    } else if (part) return { ask: F.actual };
    else if (P.length && !all && !/먹|마셨|마시|수유/.test(s)) return { ask: F.prepOnly };
    else n = x;
  } else return { ask: F.amount1 };
  if (!(n > 0)) return { ask: F.amountCheck };
  return { n, unit, calc };
}

// 숫자·단위·조사·먹는 말을 뺀 나머지 글자 (군말이 남는지 볼 때)
const residue = s =>
  s
    .replace(/\d+(?:\.\d+)?\s*(?:ml|g|분|시간)?/g, ' ')
    .replace(
      /먹이려고|먹이다가|먹이다|먹다가|주려고|했는데|하다가|줬는데|줬더니|탔는데|타서|남겼어?|남김|남기고|남았어?|반만|절반|원샷|완분|클리어|중에|전부|해서/g,
      ' ',
    )
    .replace(
      /분유|유축|모유|젖병|수유|맘마|먹였|먹었|먹임|먹음|먹고|먹어|먹|마셨|줬|주었|했|함|정도|쯤|가량|동안|겨우|조금|많이|잘|다|더|또|만|밖에|으로|로|을|를|은|는|이|가|도|요|어요|어|습니다|ㅁ/g,
      ' ',
    )
    .replace(/[^가-힣a-z]/g, '');
const TOTAL_RX = /(?:^|[^가-힣])(?:총|합계|토탈)(?=\s|\d)|다\s*합쳐|전부\s*합|하루에|하루\s*동안|하루\s*종일|오늘\s*하루/;
/* ---------- 덧붙인 말 → 특이사항 ----------
   기록에 쓰인 낱말(숫자·기록 동사)이 끝난 뒤에 덧붙인 말은 그 기록의 특이사항으로. "특이사항"이라고 말하지 않아도 됨.
   "똥쌌고 변이 좀 묽어" → "변이 좀 묽어" / "왼쪽 20 오른쪽 10 가슴 좀 아프네" → "가슴 좀 아프네"
   뒷말이 기록 자체를 흔드는 말(먹은 것 같아·안 먹었어·먹일 거야·아니 100)이면 떼지 않음 → 지금처럼 되묻거나 기록하지 않음 */
const KW_WORDS =
  '분유|젖병|수유|맘마|모유|직수|쭈쭈|찌찌|유축|이유식|유아식|미음|퓨레|간식|과자|기저귀|소변|오줌|쉬야|대변|응가|똥|설사|낮잠|밤잠|통잠|수면|목욕|샤워|체온|미열|고열|몸무게|체중|신장|왼쪽|오른쪽|양쪽|한쪽|좌우|투약';
const VERB_FORMS =
  '먹[었였][가-힣]*|먹(?:임|음|고|여|이고)(?![가-힣])|마셨[가-힣]*|줬[가-힣]*|주었[가-힣]*|쌌[가-힣]*|쌈(?![가-힣])|싸고(?![가-힣])|눴[가-힣]*|봤[가-힣]*|갈았[가-힣]*|갈고(?![가-힣])|갈음(?![가-힣])|했[가-힣]*|함(?![가-힣])|하고(?![가-힣])|해서(?![가-힣])' +
  '|잤[가-힣]*|자고(?![가-힣])|자서(?![가-힣])|깼[가-힣]*|깸(?![가-힣])|깨서(?![가-힣])|일어났[가-힣]*|일어나서|재웠[가-힣]*|재움(?![가-힣])|잠들었[가-힣]*|잠듦|씻겼[가-힣]*|씻었[가-힣]*|시켰[가-힣]*|시키고(?![가-힣])|발랐[가-힣]*|넣었[가-힣]*|쟀[가-힣]*' +
  '|탔[가-힣]*|타서(?![가-힣])|남겼[가-힣]*|남김(?![가-힣])|남기고(?![가-힣])|물렸[가-힣]*|짰[가-힣]*|나왔[가-힣]*|비웠[가-힣]*|비움(?![가-힣])|해치웠[가-힣]*|뚝딱(?![가-힣])|흡입(?:했[가-힣]*|함)?(?![가-힣])|잠들고(?![가-힣])|자는\\s*중[가-힣]*';
const NUM_TOK =
  '\\d+(?:\\.\\d+)?(?:\\s*(?:ml|mg|kg|cm|g(?![a-z])|분(?!유)|시간|도|번|개(?!월)|숟가락|숟갈|숟|스푼|그릇|입|모금|방울|알|포|병|통|팩|컵|정|조각))?(?:\\s*(?:씩|쯤|정도|가량|이나|만|밖에|째))?';
const REC_WORDS = '원샷|완분|완밥|클리어|반만|절반|전부|둘\\s*다|각각|동안|부터|까지';
const ATTACH_VERB = /^(?:을|를|도|만)?(?:했|쌌|하고|해서|함|하는데|한데|였|이었|이야|임|이에요|예요|입니다|봤|눴|갈았|시켰|시키고|쌈|싸고)/;
const TAIL_STEM =
  /먹|마시|마셨|줬|쌌|싸(?=[고서요지])|눴|갈았|잤|잔다|자고|자는|자요|잠들|일어나|일어났|깼|재웠|재우|씻기|씻겼|발랐|넣었|쟀|탔|남겼|남기|물렸|짰|뱉|거부|맛있게|싹싹|비웠|비움|해치웠|뚝딱|흡입/;
const TAIL_AUX = /^(?:있|계시|계셔|중(?=\s|이|인|임|$)|째)/; // "먹고 있어", "자는 중"처럼 앞말에 붙는 말은 뒷말이 아님
const WEAK_VERB = /^(?:했|함|하고|해서|봤|나왔)/; // 어디에나 쓰는 동사. "트림은 안 했어"의 "했어"
const WEAK_CUT = /(?:^|[^가-힣])(?:했[가-힣]*|함|하고|해서|봤[가-힣]*|나왔[가-힣]*)(?![가-힣])/g;
const TAIL_BOUND = /^(?:것|거|걸|건|게|듯|줄|지|뻔|수|리|적|터|모양|편|셈|뿐)(?=\s|이|을|를|은|는|도|가|같|한|해|하|였|인|일|임|$)/;
const TAIL_DROP =
  /^(?:맞아요?|맞지요?|맞죠|그치|그쵸|그렇지|그래요?|어|음|고마워요?|고맙습니다|감사(?:합니다|해요)?|부탁(?:해요?|합니다)?|알겠어요?|오케이|ㅇㅋ|ok|됐어요?|그만|끝|이상|수고(?:했어요?)?|응|네|예|ㅇㅇ|요|이요|입니다|이에요|예요|이야|야)$/;
const TAIL_SOFT =
  /것\s*같[가-힣]*|거\s*같[가-힣]*|모르겠[가-힣]*|인가\s*봐|나\s*봐|듯(?:해|하|싶)[가-힣]*|아마도?|혹시|긴가민가|좀|조금|약간|많이|너무|엄청|진짜|되게|살짝|아주|완전|그냥|계속|잘(?=\s)|또(?=\s)/g;
let _tokRx = null,
  _tokKey = '';
export function splitTail(s, foods) {
  const key = foods.join('|');
  if (key !== _tokKey) {
    _tokKey = key;
    const many = [...MEDS, ...foods.filter(x => x.length > 1)].map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    // 1 숫자 · 2 종류 낱말(3)+붙은 말(4) · 5 (안 씀) · 6 기록 동사 · 7 그 밖의 기록 낱말
    _tokRx = new RegExp(
      `(${NUM_TOK})|((${KW_WORDS}|쉬(?=(?:만|도|를|는)?\\s*(?:했|함|하고|해|쌌|싸))|${many})([가-힣]*))|()((?:^|[^가-힣])(?:${VERB_FORMS}))|(${REC_WORDS})`,
      'g',
    );
  }
  const KWS = new RegExp(`^(?:${KW_WORDS})+`);
  let m,
    end = -1,
    clean = false,
    sEnd = -1,
    sClean = false;
  _tokRx.lastIndex = 0; // sEnd: "했어" 같은 약한 동사를 뺀, 마지막 기록 낱말의 끝
  while ((m = _tokRx.exec(s))) {
    if (!m[0]) {
      _tokRx.lastIndex++;
      continue;
    }
    end = m.index + m[0].length;
    if (m[1] || m[7]) {
      const a = /^[가-힣]+/.exec(s.slice(end));
      if (a) {
        end += a[0].length;
        _tokRx.lastIndex = end;
      }
    } // "38.5도라서", "67센티였어": 숫자에 붙여 말한 건 같은 낱말
    clean = !!(m[1] || m[6] || m[7]) || (!!m[2] && ATTACH_VERB.test((m[4] || '').replace(KWS, ''))); // 숫자·기록 동사로 끝나거나 "응가했어"처럼 종류 낱말에 동사가 붙음. "응가는 …"은 아직 이어지는 말
    if (!(m[6] && WEAK_VERB.test(m[6].replace(/^[^가-힣]+/, '')))) {
      sEnd = end;
      sClean = clean;
    }
  }
  const pick = e =>
    s
      .slice(e)
      .replace(/^[\s,]+/, '')
      .replace(/^(?:그리고는?|근데|그런데|그래서|하지만|인데|이고)\s+/, '')
      .replace(/[\s,]+$/, '');
  let cut = end,
    t = end >= 0 && clean ? pick(end) : '';
  if (!t && sEnd >= 0 && sClean && sEnd < end) {
    // "분유 120 먹었어 트림은 안 했어": 끝의 "했어"는 뒷말의 동사
    const t2 = pick(sEnd);
    if (
      t2
        .replace(WEAK_CUT, ' ')
        .replace(/(?:^|\s)(?:안|못)(?=\s|$)/g, ' ')
        .replace(TAIL_SOFT, ' ')
        .replace(/[^가-힣]/g, '').length >= 2
    ) {
      t = t2;
      cut = sEnd;
    }
  }
  if (end < 0 || !t) return { rec: s, tail: null };
  if (TAIL_DROP.test(t)) return { rec: s.slice(0, cut).trim(), tail: null };
  if (
    /\d/.test(t) ||
    TAIL_AUX.test(t) ||
    TAIL_STEM.test(t) ||
    TAIL_BOUND.test(t) ||
    Q_RX.test(t) ||
    FUT_RX.test(t) ||
    HORT_RX.test(t) ||
    COND_RX.test(t) ||
    DEL_RX.test(' ' + t) ||
    FIX_RX.test(t) ||
    /다시\s*말|잘못/.test(t)
  )
    return { rec: s, tail: null };
  if (t.replace(TAIL_SOFT, ' ').replace(/[^가-힣]/g, '').length < 2) return { rec: s, tail: null }; // "많이", "잘 모르겠어"처럼 덧붙일 내용이 없는 말
  return {
    rec: s.slice(0, cut).trim(),
    tail: t
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .replace(/([았었였했갔왔났됐썼])고$/, '$1어')
      .replace(/시키고$/, '시킴')
      .replace(/바르고$/, '바름')
      .slice(0, 2000),
  };
}

/* ---------- 종류 찾기: [종류, 정규식] — 앞에 있을수록 먼저 봄 ---------- */
const TEMPVAL = /(^|[^\d.])((?:3[4-9]|4[0-3])(?:\.\d+)?)\s*도/;
const TEMPBARE =
  /^[\s,]*(?:(?:방금|지금|막|금방)\s+)?((?:3[5-9]|4[01])\.\d)[\s,]*(?:이?야|이?에요|예요|입니다|임|이?래요?|나왔[가-힣]*|이?네요?|쟀[가-힣]*)?[\s,.]*$/; // 소수점까지 말한 숫자 하나뿐이면 체온
const PEE = '소변(?!\\s*검사)|지렸|지림|오줌|쉬야|쉬(?=\\s|를|도|만|랑|했|함|해|쌌|싸|하고|하구|$|는\\s*(?:했|쌌|하고|싸고|안|못))|소피';
const POO =
  '대변(?!\\s*검사)|응가|똥(?!강아지|배|꼬|개|파리|손|싸개|고집|폼|차|값)|설사|묽은\\s*변|된\\s*변|황금변|녹변|혈변|배변|(?:^|[^가-힣])변(?=을|\\s*봤|\\s*보|\\s*쌌|\\s*눴)';
const KIND_RX = [
  ['growth', /몸무게|체중(?!계)|(?:^|\s)키(?:는|가|도)?\s*\d|신장\s*\d|\d+(?:\.\d+)?\s*(?:kg|cm)|머리\s*둘레|두위/],
  [
    'temp',
    new RegExp(
      `체온(?!계)|체온계(?=[^,]*\\d)|(?:이마|귀|겨드랑이)[^,\\d]{0,6}(?=3[4-9]|4[0-3])|미열|고열|열나|(?:^|[^해가-힣])열(?=이|은|도|\\s*\\d|\\s*나|\\s*났|\\s*재|\\s*쟀)|${TEMPVAL.source}|${TEMPBARE.source}`,
    ),
  ],
  ['med', new RegExp(`${MEDS.join('|')}|투약|(?:^|[^가-힣])약(?=\\s|을|를|도|은|이|만|$)`)],
  ['diaper', new RegExp(`기저귀(?!\\s*(?:가방|갈이대|발진|함|쓰레기통|사이즈|크림|파우치|케이크|값))|${PEE}|${POO}`)],
  ['pump', /유축(?!기|팩|깔때기)/],
  ['formula', /분유(?!\s*(?:포트|통|값|케이스|제조기|쉐이커|광고))/],
  [
    'solid',
    /이유식|유아식|미음|퓨레|간식|떡뻥|과자|반찬|핑거\s*푸드|(?:아침|점심|저녁)밥|(?:^|[^가-힣])(?:아침|점심|저녁)(?:을|은|도)?\s*(?:먹|줬)|(?:^|[^가-힣])죽(?=\s|을|도|이|$)|밥\s*(?:을\s*)?(?:먹|줬)/,
  ],
  ['breast', /모유(?!\s*(?:저장|팩))|직수|젖(?=\s|을|이\s|도|만|먹|물|$)|쭈쭈|찌찌|왼쪽|오른쪽|양쪽|한쪽|좌우/],
  ['feed', /수유(?!등|쿠션|복|실|텀|브라|패드|시트|의자|\s*(?:간격|텀))|맘마|젖병(?!\s*(?:소독|세척|솔|꼭지|건조))/],
  [
    'sleep',
    /낮잠|밤잠|통잠|잠(?!깐|시|자리|옷|바|투정|꼬대|버릇|결|귀)|잤|재웠|재움|재우|수면(?!\s*교육)|취침|기상(?!청|예보|캐스터)|깼|깸|깨웠|깨어났|일어났|일어남|일어나서|일어나자마자|깨어나서|깨자마자|잔다|꿈나라|눈\s*떴|(?:^|[^가-힣])깨서|(?:^|[^가-힣])(?:자고|자서|자요|자네|자는|자다가|잘\s*자)|(?:지금|이제|막|방금|아직|벌써|코)\s*자(?=\s|$)/,
  ],
  ['bath', /목욕(?!물|탕|통|용품|의자|가운|타월|장난감)|씻겼|씻었|씻김|씻기|샤워/],
];
const BELLY =
  '(?!\\s*(?:가|는|도|를)?\\s*(?:터지|터질|부르|불러|불렀|부른|고프|고파|고팠|고픈|아프|아파|아팠|아픈|빵빵|볼록|땡땡|나왔|탈|앓|마사지|문질|만져|쓸어))'; // 과일 배가 아니라 몸의 배
const ONE_CHAR_FOOD = x => new RegExp(`(?:^|[^가-힣])${x}${x === '배' ? BELLY : ''}(?=\\s|을|를|도|이|가|은|는|랑|하고|과|와|만|$)`);
const hasFood = (s, x) => (x.length === 1 ? ONE_CHAR_FOOD(x).test(s) : s.includes(x));
const EATV = /먹|줬|주었|마셨|마시/;

export function findKinds(s, foods) {
  const hits = [];
  for (const [k, rx] of KIND_RX) {
    const m = s.match(rx);
    if (m) hits.push({ k, i: m.index + (/^[^가-힣a-z\d]/.test(m[0]) && m[0].length > 1 ? 1 : 0), e: m.index + m[0].length, m: m[0] });
  }
  const has = k => hits.some(h => h.k === k),
    drop = k => {
      const i = hits.findIndex(h => h.k === k);
      if (i >= 0) hits.splice(i, 1);
    };
  const feedish = () => has('formula') || has('pump') || has('breast') || has('solid') || has('feed');
  if (!has('solid') && (EATV.test(s) || /\d\s*(?:g|숟|스푼|그릇|개|입)/.test(s))) {
    const f = foods.find(x => hasFood(s, x));
    if (f && !has('formula') && !has('pump') && !has('med')) hits.push({ k: 'solid', i: Math.max(0, s.indexOf(f)), m: f });
  }
  if (has('breast') && !has('pump') && /짰|짜냈|짜놨|짜\s*뒀|짜\s*놨/.test(s)) {
    const b0 = hits.find(h => h.k === 'breast');
    b0.k = 'pump';
  } // "모유 100 짰어"
  if (has('pump')) drop('breast');
  if (has('pump') || has('formula') || has('breast')) drop('feed');
  if (/(?:컵|그릇|접시|유리|병|젖병|안경)(?:을|를)?\s*깼/.test(s) && !/잠|잤|자다/.test(s)) drop('sleep');
  if (has('solid') || has('formula') || has('pump')) {
    const b = hits.find(h => h.k === 'breast');
    if (b && !/모유|직수|젖(?!병)|왼|오른|양쪽/.test(s)) drop('breast');
  }
  const t = hits.find(h => h.k === 'temp'); // "분유 40도 먹었어"의 40도는 체온이 아닐 수 있음 → 체온 낱말 없이 먹는 말이 바로 뒤따르면 체온으로 보지 않음(그쪽에서 되물음)
  if (t && !/체온|미열|고열|열/.test(t.m) && (feedish() || has('bath'))) drop('temp');
  const br = hits.find(h => h.k === 'breast'); // "왼쪽 다리", "오른쪽으로 누워"는 수유가 아님 → 먹이는 말이나 '왼쪽 10분' 꼴일 때만
  if (
    br &&
    /쪽|좌우/.test(br.m) &&
    !/모유|직수|젖(?=\s|을|이\s|도|만|먹|물|$)|쭈쭈|찌찌|수유/.test(s) &&
    !/먹|물렸|물리|물림|빨았|빨렸|빨아/.test(s) &&
    !/(?:왼쪽|오른쪽|양쪽|한쪽|좌우)(?:\s*(?:젖|가슴))?\s*(?:만|은|는|으로|에서|부터|다|모두|각각|각|합쳐서?|합해서?|총|토탈|다\s*해서)?\s*\d+\s*(?:분(?!유)|$|\s)/.test(
      s,
    )
  )
    drop('breast');
  const b = hits.find(h => h.k === 'bath'); // "엉덩이 씻겼어", "손 씻었어"는 목욕이 아님
  if (b && /씻/.test(b.m) && /엉덩이|똥꼬|손|얼굴|입|발|코|물로|닦/.test(s)) drop('bath');
  const seen = new Set(); // 같은 자리에서 두 종류로 읽히면 먼저 본 것만
  return hits.filter(h => !seen.has(h.i) && seen.add(h.i)).sort((a, b) => a.i - b.i);
}

const DIAPER_MEMO = [
  [/설사/, '설사'],
  [/묽|물\s*같/, '묽은 변'],
  [/검은|까만|검정/, '검은 변'],
  [/거품/, '거품'],
  [/냄새/, '냄새'],
  [/된\s*변|된똥|딱딱|단단/, '된 변'],
  [/토끼\s*똥/, '토끼똥'],
  [/녹변|녹색|초록/, '녹변'],
  [/황금변|황금|노란/, '황금변'],
  [/혈변|피가|피\s*섞|피\s*묻/, '혈변'],
  [/점액|끈적/, '점액'],
  [/많이|한가득|왕창|폭탄|대박|엄청/, '많이'],
  [/조금|찔끔|살짝/, '조금'],
  [/샜|새서|넘쳤|넘쳐/, '샘'],
];

export function parseOne(kind, s, T, C) {
  const { now } = C,
    lim = now + 5 * MIN,
    fail = why => ({ fail: why });
  if (T.future) return fail(F.future);
  if (T.ask === 'ampm') return fail(F.ampm);
  if (T.ask === 'future') return fail(F.notYet);
  if (T.ask === 'many') return fail(F.one);
  if (kind === 'sleep' && /\d+\s*번\s*(?:이나\s*|씩\s*|은\s*|도\s*)?(?:깼|일어났)/.test(s)) return fail(F.wakeCount);
  if (kind !== 'growth') {
    if (T.dayOnly) return fail(F.dayOnly);
    if (T.vague) return fail(F.vague);
  }
  const span = dur => {
    // 시작·끝 정하기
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
    if (hasNum) {
      if (C.bottle) kind = C.bottle;
      else if (C.bottleMixed) return fail(F.whichBottle);
      else if (kind === 'feed') kind = 'formula';
      else return fail(F.whatAte);
    } else if (kind === 'feed' && C.feed) kind = C.feed;
    else
      return fail(/(?:^|[^가-힣])(?:안|못)\s*(?:먹|마셨|마시|줬|먹였)|먹지\s*(?:않|못)/.test(s) ? F.neg : kind === 'feed' ? F.whichFeed : F.whatAte);
  }
  if (kind === 'growth') {
    const NOTW = '(?!\\d|\\.\\d|\\s*(?:숟|스푼|번|개|분|시|ml|도|cm|일|월|살|회|입|그릇|명|주|년|째))',
      wm =
        s.match(new RegExp(`(?:몸무게|체중)[^\\d,]{0,8}(\\d+(?:\\.\\d+)?)${NOTW}\\s*(kg|g(?![a-z]))?(?:\\s*(\\d{2,3})\\s*g?(?![\\d.]|\\s*cm))?`)) ||
        s.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(kg)(?:\s*(\d{2,3})\s*g?(?![\d.]|\s*cm))?/);
    const hmch =
      s.match(/(?:(?:^|\s)키|신장)[^\d,]{0,6}(\d+(?:\.\d+)?)(?!\d|\.\d|\s*(?:숟|스푼|번|개|분|시|ml|도|kg|g|일|월|살|회|입|그릇|명|주|년|째))/) ||
      s.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*cm/);
    const head = /머리\s*둘레|두위/.test(s);
    let wk = wm ? +wm[1] : null,
      hc = hmch ? +hmch[1] : null;
    if (head) {
      const hd = s.match(/(?:머리\s*둘레|두위)[^\d,]{0,6}(\d+(?:\.\d+)?)/);
      if (hd && hc === +hd[1] && !/(?:^|\s)키|신장/.test(s)) hc = null;
    }
    if (wk != null) {
      if (wm[2] === 'g' || (!wm[2] && wk > 200)) wk = Math.round(wk) / 1000;
      else if (wm[3] && wm[2] === 'kg' && Number.isInteger(wk)) wk = wk + +wm[3] / 1000;
    }
    if (wk == null && hc == null) return fail(head ? F.head : F.growth);
    if ((wk != null && !(wk >= 0.3 && wk <= 150)) || (hc != null && !(hc >= 20 && hc <= 250))) return fail(F.growthCheck);
    const at = T.t ?? (T.dayOff != null ? now + T.dayOff * DAY : now);
    if (kday0(at) > kday0(now)) return fail(F.growthDay);
    if (wk != null) wk = Math.round(wk * 1000) / 1000;
    return {
      type: 'growth',
      icon: ICON.growth,
      kind: 'growth',
      start: Math.min(at, now),
      day: dayKey(Math.min(at, now)),
      w: wk,
      h: hc,
      label: [hc != null ? `키 ${hc}cm` : '', wk != null ? `몸무게 ${wk}kg` : ''].filter(Boolean).join(' · '),
    };
  }
  if (kind === 'temp') {
    if (/(?:^|[^가-힣])(?:안|못)\s*쟀|재지\s*(?:않|못)/.test(s)) return fail(F.neg);
    const m = s.match(TEMPVAL) || (TEMPBARE.test(s) ? [0, 0, s.match(TEMPBARE)[1]] : null),
      m2 = s.match(/(?:체온계?|열|미열|고열|이마|귀|겨드랑이)[^\d,]{0,8}(\d{2,3}(?:\.\d+)?)/);
    // 체온·열이라는 말 없이 숫자만 있으면, 다른 이야기(목욕물 38도, 방 온도)가 섞이지 않았을 때만 체온으로 봄
    if (
      !/체온|열|이마|귀|겨드랑이/.test(s) &&
      !TEMPBARE.test(s) &&
      s
        .replace(TEMPVAL, ' ')
        .replace(/[^가-힣]/g, '')
        .replace(
          /나왔어요?|나왔다|나와요?|이에요|예요|이야|였어요?|쟀어요?|쟀더니|재니까?|재보니|재봤더니|정도|쯤|까지|올랐어요?|올라갔어요?|내렸어요?|떨어졌어요?|됐어요?|이네요?|네요?|더라|래요?|입니다|야|도/g,
          '',
        ).length >= 2
    )
      return fail(F.temp);
    let v = m ? +m[2] : m2 ? +m2[1] : NaN;
    const sp = s.match(/(?:^|[^\d.])(3[4-9]|4[0-2])\s*도?\s+([0-9])(?![\d.]|\s*(?:분|시|번|ml|개|일|월|회))/);
    if (sp && v === +sp[1]) v = +`${sp[1]}.${sp[2]}`; // "37 5", "37도 5" → 37.5
    if (!m && m2 && /^\d{3}$/.test(m2[1]) && v >= 340 && v <= 430) v = v / 10; // "체온 375" → 37.5
    if (Number.isNaN(v)) return fail(F.tempNum);
    if (!(v >= 34 && v <= 43)) return fail(F.temp);
    if (twoTimes) return fail(F.one);
    return mk({ ...point(), val: Math.round(v * 10) / 10 }, `체온 ${Math.round(v * 10) / 10}℃`);
  }
  if (kind === 'diaper') {
    const keys = [];
    let m;
    for (const [type, src] of [
      ['pee', PEE],
      ['poo', POO],
    ]) {
      const rx = new RegExp(src, 'g');
      while ((m = rx.exec(s))) keys.push({ type, i: m.index, e: m.index + m[0].length });
    }
    keys.sort((a, b) => a.i - b.i);
    const NEGD = /(?:^|[^가-힣])(?:안|못)\s*(?:했|쌌|싸|봤|보|눴|누|함|해|하|갈)|없|않|(?:^|[^가-힣])아니|아직(?!도\s*(?:하|싸))/;
    keys.forEach((k, j) => {
      const seg = s.slice(k.e, keys[j + 1] ? keys[j + 1].i : undefined);
      k.neg = NEGD.test(seg) && !/^(?:를|을|도|가)?\s*(?:많이\s*)?(?:했|쌌|봤|눴|함|하고|해서|싸고|쌈)/.test(seg);
    }); // "응가했고 아직 기저귀는 안 갈았어": 응가는 한 것
    const yes = t => keys.some(k => k.type === t && !k.neg),
      bothW = /둘\s*다|두\s*개\s*다|전부\s*다/.test(s);
    if (
      !keys.length &&
      !bothW &&
      !/갈|간(?=\s|지)|교체|바꿨|바꿔|체인지|젖었|젖어|축축|묵직|빵빵|불었/.test(s) &&
      s.replace(/기저귀|[^가-힣]/g, '').replace(/[을를은는이가도요]/g, '').length >= 2
    )
      return fail(F.what);
    if (keys.length ? !keys.some(k => !k.neg) : NEGD.test(s)) return fail(F.neg);
    if (/(?:^|[^\d])(?:[2-9]|\d{2,})\s*(?:번(?!째)|개|장|회)/.test(s) || twoTimes) return fail(F.one);
    const dia = bothW || (yes('pee') && yes('poo')) ? 'both' : yes('poo') ? 'poo' : 'pee';
    const memo =
      dia === 'pee'
        ? null
        : DIAPER_MEMO.filter(([rx]) => rx.test(s))
            .map(x => x[1])
            .join(', ') || null;
    return mk({ ...point(), dia, memo }, `기저귀 ${{ pee: '소변', poo: '대변', both: '소변+대변' }[dia]}${memo ? ` (${memo})` : ''}`);
  }
  if (kind === 'med') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:먹|줬|먹였|발랐|넣)|먹이지\s*(?:않|못)|먹지\s*(?:않|못)/.test(s)) return fail(F.neg);
    if (twoTimes) return fail(F.one);
    const names = MEDS.filter((n, i) => s.includes(n) && !MEDS.some((o, j) => j !== i && o.includes(n) && s.includes(o)));
    const am = s.match(/(\d+(?:\.\d+)?)\s*(ml|mg|방울|알|포|정|스푼|숟가락|숟갈|숟|g(?![a-z]))/);
    const det = [names.map(n => (n === '비타민d' ? '비타민D' : n)).join(', '), am ? `${am[1]}${am[2]}` : ''].filter(Boolean).join(' ') || null;
    return mk({ ...point(), det }, `투약${det ? ' ' + det : ''}`);
  }
  if (kind === 'breast') {
    const sideW = /왼쪽|오른쪽|양쪽|한쪽|좌우/.test(s),
      hasMin = /\d+\s*(?:분(?!유)|시간)/.test(s),
      mlm = /\d\s*ml/.test(s);
    if (!sideW && !hasMin) {
      const nums = amounts(s);
      if (mlm || nums.some(x => x.n > 60) || (nums.length && /젖병|짜\s*놓은|짜놓은|짜\s*둔|냉동|해동|데운|데워/.test(s))) kind = 'pumped';
      else if (nums.length) return fail(F.breastUnit);
    } else if (mlm) return fail(F.breastUnit);
  }
  if (kind === 'breast') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:먹|물|빨)|거부|먹지\s*(?:않|못)|물지\s*(?:않|못)/.test(s) && !/\d+\s*분/.test(s)) return fail(F.neg);
    if (/먹(?:고\s*있|는\s*중|이는\s*중|이고\s*있)|수유\s*중|물리고\s*있/.test(s)) return fail(F.ongoing);
    if (twoTimes) return fail(F.one);
    let L = 0,
      R = 0,
      last = null,
      x = s;
    const tot =
      x.match(/(?:양쪽|좌우)\s*(?:다\s*)?(?:합쳐서?|합해서?|합쳐|총|다\s*해서|토탈|모두\s*합쳐서?)\s*(\d+)\s*분/) ||
      x.match(/(?:합쳐서?|총|다\s*해서)\s*(\d+)\s*분[^,]*?(?:양쪽|좌우)/);
    const each =
      x.match(/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)\s*(?:다|모두|각각|각|똑같이)?\s*(\d+)\s*분\s*씩/) ||
      x.match(/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)\s*(?:다\s*)?(?:각각|각)\s*(\d+)\s*분/);
    if (tot) {
      L = R = +tot[1] / 2;
      last = 'R';
    } else if (each) {
      L = R = +each[1];
      last = /오른쪽\s*왼쪽/.test(each[0]) ? 'L' : 'R';
    } else if (/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)[^,\d]{0,8}\d+\s*분/.test(x)) {
      const n = +x.match(/(?:양쪽|좌우|왼쪽\s*오른쪽|오른쪽\s*왼쪽)[^,\d]{0,8}(\d+)\s*분/)[1];
      if (/각각|씩|따로/.test(x)) {
        L = R = n;
        last = 'R';
      } else if (/합쳐|합해|(?:^|\s)총|토탈|다\s*해서/.test(x)) {
        L = R = n / 2;
        last = 'R';
      } else return fail(F.bothHow);
    } else {
      const side =
        /(왼쪽|오른쪽)\s*(?:젖|가슴)?\s*(?:에서|으로|은|는|만|을|부터|먼저|이)?\s*(\d+)\s*(분(?!유)|시간)?(?!\s*(?:ml|g|\d|시|도|번|\.\d))/g;
      let m,
        any = false;
      while ((m = side.exec(x))) {
        const v = +m[2] * (m[3] === '시간' ? 60 : 1);
        any = true;
        if (m[1] === '왼쪽') {
          L += v;
          last = 'L';
        } else {
          R += v;
          last = 'R';
        }
      }
      if (!any) {
        const d = takeDur(x);
        const hasL = /왼쪽/.test(x),
          hasR = /오른쪽/.test(x);
        if (d.dur != null) {
          const only = hasL && !hasR ? 'L' : hasR && !hasL ? 'R' : null;
          if (!only) return fail(F.side);
          if (only === 'L') L = d.dur;
          else R = d.dur;
          last = only;
        } else if (hasL || hasR) last = x.lastIndexOf('왼쪽') > x.lastIndexOf('오른쪽') ? 'L' : 'R';
      }
    }
    if (L > 120 || R > 120) return fail(F.breastLen);
    if (!L && !R && /\d/.test(x)) return fail(/왼쪽|오른쪽|양쪽|한쪽|좌우/.test(x) ? F.bothHow : F.breastUnit); // 숫자를 말했는데 못 읽었으면 버리지 않고 되물음
    const tot2 = L + R,
      sp = span(tot2 || null);
    const label = tot2
      ? `모유 ${[L ? `왼쪽 ${num(L)}분` : '', R ? `오른쪽 ${num(R)}분` : ''].filter(Boolean).join(' · ')}`
      : `모유수유${last ? (last === 'L' ? ' 왼쪽' : ' 오른쪽') : ''}`;
    return mk({ ...sp, L, R, last }, label);
  }
  if (kind === 'sleep') {
    {
      const s2 = s.replace(/(?:한\s*번도\s*|\d번도\s*)?(?:안|못)\s*깨고|깨지\s*(?:않|도\s*않)고/g, ' ');
      if (/(?:^|[^가-힣])(?:안|못)\s*(?:잤|자(?=\s|요|네|고|$)|잠들|재웠|재우)|잠을?\s*(?:안|못)|자지\s*(?:않|못|를)|잠\s*안\s*(?:자|와)/.test(s2))
        return fail(F.neg);
      const wake = WAKE_RX.test(s2),
        again = s2.search(/잠들|재웠|다시\s*(?:잤|자|잠|재)|또\s*(?:잤|자|잠|재)/);
      if (wake && again >= 0 && s2.search(WAKE_RX) < again) return fail(F.one); // "3시에 깼다가 4시에 다시 잠들었어"는 두 가지 일
      const going = /자고\s*있|자는\s*중|자는중|째\s*자|자요|자네|잔다|아직\s*자|코\s*자|새근/.test(s2);
      const fell =
          going ||
          /잠들|자기\s*시작|재웠|재움|꿈나라|잠\s*시작|취침|잠에\s*(?:들|빠)|곯아|뻗었|(?:다시|또)\s*(?:잤|자(?=\s|요|$)|잠)|(?:^|[^가-힣])자(?=\s|$)/.test(
            s2,
          ),
        slept = /잤|자서|자고|자다가|낮잠|밤잠|통잠|잠/.test(s2);
      const d = takeDur(s2);
      if (d.many) return fail(F.one);
      if (C.sleeping === true) {
        // 수면 타이머가 켜져 있으면: 깼다는 말은 타이머를 끝내고(시작 시각은 타이머가 앎), 따로 잰 수면 기록은 겹치므로 되물음
        if (wake)
          return {
            type: 'sleepEnd',
            kind: 'sleep',
            icon: ICON.sleep,
            start: T.since ? now : T.t != null && T.t2 != null ? T.t2 : T.until ? T.t2 : (T.t ?? now),
            label: '수면 끝',
          };
        if (d.dur != null || T.t2 != null) return fail(F.timerOn);
      }
      const len = (a, b) => (b - a > 16 * HOUR ? fail(F.sleepLen) : mk({ start: a, end: b }, `수면 ${hm((b - a) / MIN)}`));
      if (T.t != null && T.t2 != null) return len(T.t, T.t2);
      if (d.dur != null && d.dur > 16 * 60) return fail(F.sleepLen);
      if (T.until && T.t2 != null) return d.dur != null ? len(T.t2 - d.dur * MIN, T.t2) : fail(F.sleepFrom);
      if (d.dur != null) {
        if ((d.ongoing || going) && !wake)
          return C.sleeping === true
            ? fail(F.timerOn)
            : {
                type: 'sleepStart',
                kind: 'sleep',
                icon: ICON.sleep,
                start: (T.t ?? now) - (T.t != null ? 0 : d.dur * MIN),
                label: '수면 타이머 시작',
              };
        if (wake && T.t != null) return len(T.t - d.dur * MIN, T.t);
        if (T.t != null) return len(T.t, T.t + d.dur * MIN);
        return len(now - d.dur * MIN, now);
      }
      if (wake) {
        if (T.since && T.t != null) return len(T.t, now);
        if (C.sleeping === false) return fail(F.noTimer);
        return { type: 'sleepEnd', kind: 'sleep', icon: ICON.sleep, start: T.t ?? now, label: '수면 끝' };
      }
      if (fell || ((T.t != null || T.nowWord) && slept)) {
        const st = T.t ?? now;
        if (st > lim) return fail(F.notYet);
        if (C.sleeping === true) return fail(F.timerOn);
        return { type: 'sleepStart', kind: 'sleep', icon: ICON.sleep, start: st, label: '수면 타이머 시작' };
      }
    }
    return fail(F.sleepHow);
  }
  if (kind === 'bath') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:했|씻|시켰|함|해)|목욕\s*(?:은|을|도)?\s*(?:안|못)|하지\s*(?:않|못)|건너뛰|스킵|패스/.test(s))
      return fail(F.neg);
    if (/목욕\s*(?:하는\s*)?중|씻기는\s*중|하고\s*있/.test(s)) return fail(F.ongoing);
    const d = takeDur(s);
    if (d.dur != null && d.dur > 120) return fail(F.bathLen);
    return mk(span(d.dur), `목욕${d.dur ? ' ' + hm(d.dur) : ''}`);
  }

  // 분유 · 유축 모유 · 유축하기 · 이유식: 양과 걸린 시간
  if (kind === 'pump' && (/먹|수유|줬|주었|마셨/.test(s) || /유축\s*(?:한\s*|해\s*둔\s*|해둔\s*|해\s*놓은\s*)?(?:모유|거|것|걸|젖)/.test(s)))
    kind = 'pumped';
  if (twoTimes) return fail(F.one);
  if (/먹(?:고\s*있|는\s*중|이는\s*중|이고\s*있)|수유\s*중|유축\s*(?:하는\s*)?중|하고\s*있/.test(s)) return fail(F.ongoing);
  const tv = s.match(TEMPVAL);
  if (tv && !/체온|열/.test(s)) return fail(F.tempOrAmount(tv[2]));
  if (/\d\s*(?:온스|oz)/.test(s)) return fail(F.ml);
  if (kind !== 'solid' && TOTAL_RX.test(s)) return fail(F.total);
  const d = takeDur(s);
  if (d.many) return fail(F.one);
  let am = eaten(d.rest);
  if (kind === 'pump') {
    const sd = [...d.rest.matchAll(/(왼쪽|오른쪽)\s*(?:에서|은|는|이)?\s*(\d+(?:\.\d+)?)(?:\s*ml)?/g)]; // "유축 왼쪽 60 오른쪽 80" → 140
    if (sd.length === 2 && sd[0][1] !== sd[1][1] && amounts(d.rest).length === 2)
      am = { n: +sd[0][2] + +sd[1][2], unit: '', calc: `${sd[0][1]} ${sd[0][2]} + ${sd[1][1]} ${sd[1][2]}` };
  }
  if (am.ask === F.actual && kind === 'solid' && !amounts(d.rest).length) am = { n: null, unit: '', part: /반/.test(d.rest) ? '반쯤 먹음' : '남김' }; // 이유식은 양을 안 적어도 되니 되묻지 않고 메모로
  if (am.ask) return fail(am.ask);
  const hasEat = amounts(d.rest).some(x => ['eat', 'add', 'left'].includes(x.role));
  const vomit = /토했|토함|토를|게웠|게워|분수토/.test(s) ? '토함' : null;
  if (kind === 'solid') {
    if (/(?:^|[^가-힣])(?:안|못)\s*(?:줬|먹였|해\s*줬|만들)|건너뛰|스킵|패스|굶/.test(s)) return fail(F.neg);
    const fs = [...new Set(C.foods.filter(x => hasFood(s, x)))].filter((x, _, a) => !a.some(o => o !== x && o.includes(x)));
    const react =
      /(?:^|[^가-힣])(?:안|못)\s*먹|거부|뱉|먹지\s*(?:않|못)|입도\s*안/.test(s) && !hasEat
        ? 'no'
        : /잘\s*먹|다\s*먹|완밥|싹싹|맛있게|클리어|좋아/.test(s)
          ? 'like'
          : /조금|반만|절반|반\s*(?:정도|쯤)?\s*먹|남겼|남김|보통|그럭저럭|몇\s*입/.test(s)
            ? 'ok'
            : '';
    if (am.n != null && am.n > 1000) return fail(F.amountCheck);
    const unit = am.unit || C.solidUnit || 'ml',
      cnt = s.match(/(\d+(?:\.\d+)?|반)\s*(숟가락|숟갈|숟|스푼|그릇|개|입|컵|모금|통|팩|병|봉지|봉)/);
    const memo =
      [cnt ? `${cnt[1]}${cnt[1] === '반' ? ' ' : ''}${cnt[2] === '숟' || cnt[2] === '숟갈' ? '숟가락' : cnt[2]}` : '', am.part || '', vomit || '']
        .filter(Boolean)
        .join(', ') || null;
    const n = am.n != null ? Math.round(am.n) : null;
    return mk(
      { ...span(d.dur), foods: fs, unit, react, ml: n, memo },
      `이유식${fs.length ? ' ' + fs.join(', ') : ''}${n != null ? ` ${n}${unit}` : ''}${memo && cnt ? ` ${memo.split(',')[0]}` : ''}${am.calc ? ` (${am.calc})` : ''}${react ? { like: ' · 잘 먹음', ok: ' · 보통', no: ' · 안 먹음' }[react] : ''}`,
    );
  }
  if (
    /(?:^|[^가-힣])(?:안|못)\s*(?:먹|마셨|마시|줬|먹였)|먹지\s*(?:않|못)|거부/.test(s) &&
    !/다\s*(?:는\s*)?(?:못|안)\s*먹|못\s*다\s*먹|밖에\s*(?:안|못)/.test(s) &&
    !hasEat
  )
    return fail(F.neg);
  if (kind === 'pump' && /(?:^|[^가-힣])(?:안|못)\s*(?:했|함|해)/.test(s)) return fail(F.neg);
  if (am.unit === 'g') return fail(F.ml);
  const max = kind === 'pump' ? 1000 : 500;
  if (am.n != null && !(am.n >= 1 && am.n <= max)) return fail(`양(${num(am.n)}ml)을 다시 확인해 주세요.`);
  if (am.n == null && !/먹|마셨|줬|주었|수유|했|함|완분|원샷|클리어|짰/.test(s) && residue(s).length >= 2) return fail(F.what);
  const name = { formula: '분유', pumped: '유축 모유', pump: '유축' }[kind],
    n = am.n != null ? Math.round(am.n) : null;
  const pack = n == null ? (s.match(/(\d+|반)\s*(병|통|팩)/) || [])[0] : null,
    memo = [pack ? pack.replace(/\s+/g, ' ') : '', vomit || ''].filter(Boolean).join(', ') || null;
  return mk(
    { ...span(d.dur), ml: n, memo },
    `${name}${n != null ? ` ${n}ml` : pack ? ` ${pack.replace(/\s+/g, ' ')}` : ''}${am.calc ? ` (${am.calc})` : ''}${d.dur ? ` · ${hm(d.dur)}` : ''}${vomit ? ' · 토함' : ''}`,
  );
}
