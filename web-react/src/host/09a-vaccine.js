/* 캘린더: 접종·일정 셈·건강 기록 */
// (← 00-core.js)
/* =========================================================
 *  지아 캘린더: 일정·기념일·권장 예방접종 + 알림
 * ========================================================= */
const EVK = {
  vaccine: { i: '💉', n: '예방접종', c: '#FF8FA3' },
  hospital: { i: '🏥', n: '병원', c: '#7DBDEB' },
  checkup: { i: '🩺', n: '건강검진', c: '#8CCB5E' },
  anniv: { i: '🎉', n: '기념일', c: '#F5C84C' },
  family: { i: '👨‍👩‍👧', n: '가족', c: '#B58AEB' },
  etc: { i: '📌', n: '기타', c: '#C9BBAA' },
  todo: { i: '📋', n: '할 일', c: '#9AA7B0' },
};
// (← 00-core.js)
// 질병관리청 2026 표준예방접종일정 + 국민건강보험공단 영유아 건강검진(8회)·구강검진(4회) 기준 — 참고용
// m/d = 권장 시작(개월/일), to/dto = 권장 기간 끝(개월/일), info = 이 시기 꼭 알아둘 것
const VAX = [
  {
    key: 'nbs',
    kw: ['대사'],
    d: 2,
    dto: 7,
    t: '선천성 대사이상 검사',
    kind: 'checkup',
    note: '생후 48시간~7일',
    info: '발뒤꿈치 채혈로 갑상선기능저하증 등 선천성 질환을 조기 발견해요. 보통 출생 병원에서 해요.',
  },
  {
    key: 'hearing',
    kw: ['청각'],
    d: 0,
    dto: 30,
    t: '신생아 청각선별검사',
    kind: 'checkup',
    note: '생후 1개월 이내',
    info: '재검이 나오면 생후 3개월 안에 확진검사를 받아야 해요.',
  },
  { key: 'hepb1', m: 0, dto: 7, t: 'B형간염 1차', note: '출생 직후', info: '엄마가 B형간염 보유자면 출생 12시간 안에 면역글로불린과 함께 맞아요.' },
  {
    key: 'bcg',
    kw: ['bcg', '결핵'],
    d: 21,
    dto: 28,
    t: '결핵(BCG)',
    note: '생후 4주 이내',
    info: '피내용 BCG는 무료예요. 접종 부위가 곪았다 아무는 건 정상 반응이에요.',
  },
  {
    key: 'chk1',
    d: 14,
    dto: 35,
    t: '영유아 건강검진 1차',
    kind: 'checkup',
    note: '생후 14~35일',
    info: '키·몸무게·머리둘레 측정과 수유·수면·안전사고 예방 상담을 해요. 기간이 짧아 놓치기 쉬워요.',
  },
  { key: 'hepb2', m: 1, to: 2, t: 'B형간염 2차', note: '생후 1개월' },
  {
    key: 'm2',
    m: 2,
    to: 3,
    t: 'DTaP·폴리오·Hib·폐렴구균·로타 1차',
    note: '생후 2개월',
    info: '6가 혼합백신(DTaP-IPV-Hib-HepB)을 쓰면 주사 횟수가 줄어요. 로타는 먹는 백신이에요.',
  },
  { key: 'm4', m: 4, to: 5, t: 'DTaP·폴리오·Hib·폐렴구균·로타 2차', note: '생후 4개월' },
  {
    key: 'chk2',
    m: 4,
    to: 6,
    t: '영유아 건강검진 2차',
    kind: 'checkup',
    note: '생후 4~6개월',
    info: '신체계측과 시각·청각 문진, 이유식 준비 상담을 해요.',
  },
  { key: 'm6', m: 6, to: 7, t: 'DTaP·Hib·폐렴구균·B형간염 3차', note: '생후 6개월', info: '5가 로타백신을 쓰는 경우 로타 3차도 이때 맞아요.' },
  { key: 'ipv3', m: 6, to: 18, t: '폴리오 3차', note: '생후 6~18개월' },
  { key: 'flu', m: 6, to: 12, t: '인플루엔자', note: '6개월부터 매년 가을', info: '처음 맞는 해에는 4주 간격으로 2회 맞아요. 만 14세까지 무료예요.' },
  {
    key: 'chk3',
    m: 9,
    to: 12,
    t: '영유아 건강검진 3차',
    kind: 'checkup',
    note: '생후 9~12개월',
    info: '이번부터 발달선별검사(K-DST)가 들어가요. 문진표를 미리 작성해 가세요.',
  },
  { key: 'm12', m: 12, to: 15, t: 'MMR·수두 1차, Hib·폐렴구균 4차', note: '생후 12~15개월' },
  {
    key: 'm12b',
    m: 12,
    to: 23,
    t: 'A형간염 1차·일본뇌염 1차',
    note: '생후 12~23개월',
    info: '일본뇌염 사백신은 1·2차를 7~30일 간격으로, 생백신은 1회 맞아요.',
  },
  { key: 'm15', m: 15, to: 18, t: 'DTaP 4차', note: '생후 15~18개월' },
  {
    key: 'chk4',
    m: 18,
    to: 24,
    t: '영유아 건강검진 4차',
    kind: 'checkup',
    note: '생후 18~24개월',
    info: '발달선별검사와 대소변 가리기·전자미디어 노출 상담을 해요.',
  },
  {
    key: 'oral1',
    m: 18,
    to: 29,
    t: '영유아 구강검진 1차',
    kind: 'checkup',
    note: '생후 18~29개월',
    info: '건강검진과 따로 받아요. 치과에서 받을 수 있어요.',
  },
  { key: 'hepa2', m: 18, to: 35, t: 'A형간염 2차', note: '1차 후 6~12개월' },
  { key: 'je2', m: 24, to: 35, t: '일본뇌염 추가접종', note: '이전 접종 12개월 후', info: '사백신은 3차, 생백신은 2차예요.' },
  { key: 'chk5', m: 30, to: 36, t: '영유아 건강검진 5차', kind: 'checkup', note: '생후 30~36개월' },
  { key: 'oral2', m: 30, to: 41, t: '영유아 구강검진 2차', kind: 'checkup', note: '생후 30~41개월' },
  { key: 'chk6', m: 42, to: 48, t: '영유아 건강검진 6차', kind: 'checkup', note: '생후 42~48개월', info: '귓속말 청각검사와 시력검사가 추가돼요.' },
  { key: 'oral3', m: 42, to: 53, t: '영유아 구강검진 3차', kind: 'checkup', note: '생후 42~53개월' },
  { key: 'y4', m: 48, to: 72, t: 'DTaP 5차·폴리오 4차·MMR 2차', note: '만 4~6세', info: '초등학교 입학 전에 접종 기록을 확인해요.' },
  { key: 'chk7', m: 54, to: 60, t: '영유아 건강검진 7차', kind: 'checkup', note: '생후 54~60개월' },
  { key: 'oral4', m: 54, to: 65, t: '영유아 구강검진 4차', kind: 'checkup', note: '생후 54~65개월' },
  {
    key: 'chk8',
    m: 66,
    to: 71,
    t: '영유아 건강검진 8차',
    kind: 'checkup',
    note: '생후 66~71개월',
    info: '마지막 검진이에요. 예방접종 기록도 함께 확인해요.',
  },
  { key: 'je6', m: 72, to: 83, t: '일본뇌염 사백신 4차', note: '만 6세' },
  { key: 'y11', m: 132, to: 155, t: 'Tdap 6차', note: '만 11~12세' },
  { key: 'y12', m: 144, to: 155, t: 'HPV·일본뇌염 사백신 5차', note: '만 12세' },
];
// 나모: 접종·검진을 '받았어요' → 오늘 날짜로 완료된 일정을 캘린더에 남김. 안 되면 까닭(글)을 돌려줌
async function aiVaxDone(key) {
  const v = VAX.find(x => x.key === key);
  if (!v) return '일정을 찾지 못했어요';
  if (!S.events || !S.events.length) {
    try {
      await loadEvents();
    } catch (_) {}
  }
  const had = (S.events || []).find(e => e.ref === key);
  const r = had
    ? await DB.babyEvents.updateById({ done: true }, had.id)
    : await DB.babyEvents.insert({
        title: v.t,
        kind: v.kind || 'vaccine',
        starts_at: fromLocalInput(`${dkey(new Date())}T09:00`).toISOString(),
        all_day: true,
        remind_min: null,
        done: true,
        ref: v.key,
        vis_chon: 99,
        vis_side: null,
        memo: '나모에서 완료로 남김',
      });
  if (r.error) return r.error.message;
  try {
    await loadEvents();
  } catch (_) {}
  return null;
}
function aiEvIcon(k) {
  return (EVK[k] || EVK.etc).i;
}
function aiVaxAdd(key) {
  const v = VAX.find(x => x.key === key);
  if (v) openEventForm({ vx: v });
}
// 나모(AI)에게 알려 줄 접종·검진 상황: 지난 두 달 ~ 앞으로 석 달. 이름과 날짜, 완료 표시만
async function aiVaxPlan() {
  if (!S.fam.baby_birth) return '';
  if (!S.events || !S.events.length) {
    try {
      await loadEvents();
    } catch (_) {}
  }
  const today = dkey(new Date()),
    a = addDays(today, -62),
    b = addDays(today, 95),
    out = [];
  VAX.forEach(v => {
    const e = vaxEvent(v),
      k = e ? dkey(e.starts_at) : vaxDate(v);
    if (k < a || k > b) return;
    out.push([
      k,
      `${v.t}: ${e && e.done ? `완료 표시됨(${k})` : e ? (k < today ? `일정 ${k}, 날짜가 지났는데 완료 표시가 없음` : `${k} 일정으로 넣어 둠`) : `${k} 예정(앱이 계산해 캘린더에 보임, 예약은 아님)`}`,
    ]);
  });
  return out
    .sort((x, y) => (x[0] < y[0] ? -1 : 1))
    .slice(0, 9)
    .map(x => '- ' + x[1])
    .join('\n');
}
// 나모: 앞으로 두 달 안의 예방접종·검진 (캘린더에 넣은 일정 + 표준 일정). [{ t, when }] 가까운 순서
async function aiVaxNext() {
  if (!S.events || !S.events.length) {
    try {
      await loadEvents();
    } catch (_) {}
  }
  const today = dkey(new Date()),
    until = addDays(today, 62),
    out = [];
  (S.events || [])
    .filter(e => (e.kind === 'vaccine' || e.kind === 'checkup') && !e.done && dkey(e.starts_at) >= today && dkey(e.starts_at) <= until)
    .forEach(e => out.push({ k: dkey(e.starts_at), t: e.title }));
  if (S.fam.baby_birth) VAX.filter(v => !vaxEvent(v) && vaxDate(v) >= today && vaxDate(v) <= until).forEach(v => out.push({ k: vaxDate(v), t: v.t }));
  return out
    .sort((a, b) => (a.k < b.k ? -1 : 1))
    .map(x => {
      const n = Math.round((parseKey(x.k) - parseKey(today)) / 864e5);
      return { t: x.t, when: `${fmtDate(x.k)} · ${n === 0 ? '오늘' : n + '일 뒤'}` };
    });
}

// (← 00-core.js)
/* ===== 건강기록 ===== */
const HRK = {
  vaccine: { i: '💉', n: '예방접종' },
  checkup: { i: '🩺', n: '영유아 검진' },
  hospital: { i: '🏥', n: '병원 진료' },
  test: { i: '🧪', n: '검사 결과' },
  etc: { i: '📄', n: '기타' },
};
// (← 00-core.js)
/* ===== React 캘린더 탭 (web-react/src/Calendar.jsx) ===== */
let CAL_HL = null,
  _calRev = 0;
// (← 00-core.js)
const REMINDS = [
  [null, '알림 없음'],
  [0, '일정 시각'],
  [30, '30분 전'],
  [60, '1시간 전'],
  [120, '2시간 전'],
  [1440, '하루 전'],
  [2880, '이틀 전'],
  [10080, '일주일 전'],
];

function canEditEv(ev) {
  return isParent() || isMyUid(ev.created_by);
}

function milestones() {
  const b = S.fam.baby_birth;
  if (!b) return S.fam.due_date ? [{ k: String(S.fam.due_date).slice(0, 10), t: '출산 예정일', i: '🤰', big: true }] : [];
  const out = [50, 100, 200, 300, 500, 1000].map(n => ({ k: addDays(b, n), t: `생후 ${n}일`, i: '🎉', big: true }));
  for (let m = 1; m <= 24; m++)
    out.push({
      k: addMonths(b, m),
      t: m % 12 === 0 ? (m === 12 ? '첫돌' : `${m / 12}번째 생일`) : `${m}개월`,
      i: m % 12 === 0 ? '🎂' : '🌙',
      big: m % 12 === 0,
    });
  return out;
}

function vaxDate(v) {
  return v.m != null ? addMonths(S.fam.baby_birth, v.m) : addDays(S.fam.baby_birth, v.d);
}

function vaxEvent(v) {
  return (
    S.events.find(e => e.ref === v.key) ||
    S.events.find(e => {
      if (e.ref || !['vaccine', 'checkup', 'hospital'].includes(e.kind)) return false;
      const t = (e.title || '').replace(/\s/g, '').toLowerCase();
      return t === v.t.replace(/\s/g, '').toLowerCase() || (v.kw || []).some(k => t.includes(k));
    })
  );
}

function vaxEnd(v) {
  return v.to != null ? addMonths(S.fam.baby_birth, v.to) : v.dto != null ? addDays(S.fam.baby_birth, v.dto) : addMonths(vaxDate(v), 1);
}

function itemsOn(k) {
  const ev = S.events.filter(e => evDay(e) === k && e.kind !== 'todo').map(e => ({ type: 'ev', e }));
  const ms = milestones()
    .filter(m => m.k === k)
    .map(m => ({ type: 'ms', m }));
  const vx = S.fam.baby_birth ? VAX.filter(v => !vaxEvent(v) && vaxDate(v) === k).map(v => ({ type: 'vx', v })) : [];
  return [...ms, ...ev, ...vx];
}
async function loadHealth() {
  try {
    const { data } = await DB.healthRecords.select();
    S.health = Array.isArray(data) ? data : [];
  } catch (_) {
    S.health = [];
  }
  if (S.calView === 'health') renderHealth();
}
function renderHealth() {
  return renderCalTab();
}
async function openHealthFiles(files) {
  files = Array.isArray(files) ? files : [];
  if (!files.length) return toast('첨부된 서류가 없어요');
  const imgs = files.filter(f => f.type === 'image'),
    pdfs = files.filter(f => f.type === 'pdf');
  if (imgs.length) {
    const items = [];
    for (const f of imgs) {
      const u = await signPhoto(f.path);
      if (u) items.push({ src: u, name: f.name || 'gia', video: false });
    }
    if (items.length) openViewer(items);
  }
  for (const f of pdfs) {
    const u = await signPhoto(f.path);
    if (!u) continue;
    try {
      if (isNative() && Cap.Plugins && Cap.Plugins.Browser) await Cap.Plugins.Browser.open({ url: u });
      else window.open(u, '_blank');
    } catch (_) {
      window.open(u, '_blank');
    }
  }
}
async function openHealthDetail(o) {
  const files = o.files || [];
  return openReactSheet(
    'healthDetail',
    { key: 'hd' + Date.now(), icon: o.icon, title: o.title, sub: o.sub || '', memo: o.memo || '', files, canEdit: !!o.canEdit },
    {
      add: () => {
        closeModal();
        o.onAdd && o.onAdd();
      },
      ...HD_ACT,
    },
  );
}
function openHealthAdd(opt = {}) {
  const r = opt.rec || {},
    ev = opt.event;
  const kind0 = r.kind || (ev ? (['vaccine', 'checkup', 'hospital'].includes(ev.kind) ? ev.kind : 'etc') : 'vaccine');
  const title0 = r.title || (ev ? ev.title : '');
  const date0 = r.record_date || (ev ? evDay(ev) : S.calSel || dkey(new Date()));
  const existing = (Array.isArray(r.files) ? r.files : []).slice();
  return openReactSheet(
    'healthAdd',
    {
      key: 'ha' + Date.now(),
      editing: !!r.id,
      title: title0,
      kind: kind0,
      date: date0,
      files: existing,
      memo: r.memo || '',
      kinds: Object.entries(HRK).map(([k, v]) => ({ k, i: v.i, n: v.n })),
      vis: { max: r.max_chon ?? 99, side: r.vis_side || null },
      visEnv: VIS_ENV,
    },
    {
      toast: t => toast(t),
      save: async (f, step) => {
        try {
          if (!f.date || !okDate(parseKey(f.date))) {
            toast('날짜를 골라주세요');
            return false;
          }
          const up = await uploadHealthFiles(f.pend, (i, n) => step(i, n));
          step(0);
          const row = {
            title: f.title,
            kind: f.kind,
            record_date: f.date,
            files: [...f.existing, ...up],
            memo: f.memo,
            max_chon: f.vis_chon ?? 99,
            vis_side: f.vis_side || null,
            baby_id: S.babyId || null,
          };
          if (ev) row.event_id = ev.id;
          if (r.id) {
            const { error } = await DB.healthRecords.updateById(row, r.id);
            if (error) throw error;
          } else {
            row.family_id = ACTIVE_FAM || S.me.family_id;
            const { error } = await DB.healthRecords.insert(row);
            if (error) throw error;
          }
          closeModal();
          toast('건강기록을 저장했어요');
          await loadHealth();
          return true;
        } catch (err) {
          toast('저장 실패: ' + (err.message || err));
          return false;
        }
      },
    },
  );
}
// 받은 것: 완료로 표시했거나, 날짜가 지난 일정이거나(캘린더 화면과 같은 기준), 건강기록에 적은 것
// 아직 안 받은 접종·검진: 지금 기간이거나 한 달 반 안에 시작하는 것
function vaxGot(v, t) {
  const e = vaxEvent(v);
  if (e && (e.done || evDay(e) < t)) return true;
  const flat = x => (x || '').replace(/\s/g, '').toLowerCase();
  return (S.health || []).some(r => {
    if (!['vaccine', 'checkup', 'test'].includes(r.kind)) return false;
    const x = flat(r.title);
    return x === flat(v.t) || (v.kw || []).some(k => x.includes(k));
  });
}
function growVax(t) {
  const far = addDays(t, 45);
  return VAX.filter(v => !vaxGot(v, t) && vaxDate(v) <= far && vaxEnd(v) >= t)
    .map(v => {
      const e = vaxEvent(v);
      return {
        key: v.key,
        t: v.t,
        info: v.info || '',
        k: vaxDate(v),
        end: vaxEnd(v),
        ev: !!e,
        when: e ? `${fmtDate(evDay(e))}에 일정이 있어요` : `${fmtDate(vaxDate(v))} ~ ${fmtDate(vaxEnd(v))} 사이에 받아요`,
      };
    })
    .sort((a, b) => (a.k < b.k ? -1 : 1))
    .slice(0, 8);
}
