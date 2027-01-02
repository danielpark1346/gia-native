/* 오늘 탭: 성장·이유식 */
// (← 00-core.js)
const DIAPER = { pee: '소변', poo: '대변', both: '소변+대변' };
// (← 00-core.js)
const STRIP = {
  breast: '#FF8FA3',
  formula: '#FFB86B',
  pumped: '#F5C84C',
  pump: '#7DBDEB',
  solid: '#F2A65A',
  diaper: '#8CCB5E',
  sleep: '#8D88F0',
  bath: '#4FC7BE',
  temp: '#EF7F7F',
  med: '#B58AEB',
  note: '#C9BBAA',
};
// (← 00-core.js)
const PARENT_ONLY_KINDS = ['diaper', 'temp', 'med']; // 기본 '엄마·아빠만' (이제 변경 가능)
// (← 00-core.js)
const FEED_ALL = ['breast', 'formula', 'pumped', 'pump'];
// (← 00-core.js)
// WHO 아동 성장 기준 50백분위(중앙값) — 성별·개월별 [키cm, 몸무게kg]. 0~24개월 매월, 이후 30·36개월
const WHO_H = {
  M: [
    49.9, 54.7, 58.4, 61.4, 63.9, 65.9, 67.6, 69.2, 70.6, 72.0, 73.3, 74.5, 75.7, 76.9, 78.0, 79.1, 80.2, 81.2, 82.3, 83.2, 84.2, 85.1, 86.0, 86.9,
    87.8,
  ],
  F: [
    49.1, 53.7, 57.1, 59.8, 62.1, 64.0, 65.7, 67.3, 68.7, 70.1, 71.5, 72.8, 74.0, 75.2, 76.4, 77.5, 78.6, 79.7, 80.7, 81.7, 82.7, 83.7, 84.6, 85.5,
    86.4,
  ],
};
// (← 00-core.js)
const WHO_W = {
  M: [3.3, 4.5, 5.6, 6.4, 7.0, 7.5, 7.9, 8.3, 8.6, 8.9, 9.2, 9.4, 9.6, 9.9, 10.1, 10.3, 10.5, 10.7, 10.9, 11.1, 11.3, 11.5, 11.8, 12.0, 12.2],
  F: [3.2, 4.2, 5.1, 5.8, 6.4, 6.9, 7.3, 7.6, 7.9, 8.2, 8.5, 8.7, 8.9, 9.2, 9.4, 9.6, 9.8, 10.0, 10.2, 10.4, 10.6, 10.9, 11.1, 11.3, 11.5],
};
// (← 00-core.js)
// 주간 생활 패턴 — 최근 7일을 24시간 타임라인 세로 막대로 비교
let pwEnd = null; // 보고 있는 주의 마지막 날
// (← 00-core.js)
/* ===== React 오늘 탭 (web-react/src/Today.jsx) ===== */
const TD = { day: false, growth: false };

function openTodayCal() {
  // 날짜별 보기 (기록 있는 날)
  S.tcMonth = (S.logDate || dkey(new Date())).slice(0, 7);
  return openReactSheet(
    'todayCal',
    { key: 'tc' + Date.now(), month: S.tcMonth, today: dkey(new Date()), sel: S.logDate, wd: WD.split('') },
    {
      load: async ym => {
        const [y, m] = ym.split('-').map(Number);
        const { data } = await byBaby(
          DB.babyLogs.selectByStartedAtGteStartedAtLt2(
            parseKey(`${y}-${pad(m)}-01`).toISOString(),
            parseKey(addMonths(`${y}-${pad(m)}-01`, 1)).toISOString(),
          ),
        );
        const byDay = {};
        (data || []).forEach(l => {
          const k = dkey(l.started_at);
          byDay[k] = (byDay[k] || 0) + 1;
        });
        return byDay;
      },
      pick: k => {
        S.logDate = k;
        loadDay();
        closeModal();
      },
    },
  );
}

function logVisKey(k) {
  return k === 'note' ? 'jia_note_vis' : PARENT_ONLY_KINDS.includes(k) ? 'jia_' + k + '_vis' : 'jia_log_vis';
} // 종류별 마지막 공개범위 기억

function renderGrowth() {
  TD.growth = true;
  return renderTodayR();
}
function whoRef(g) {
  // g: 'M' | 'F' | 기타(성별 미입력 → 남녀 평균)
  const one = G => {
    const r = {};
    WHO_H[G].forEach((h, m) => (r[m] = [h, WHO_W[G][m]]));
    Object.assign(r, WHO_LATE[G]);
    return r;
  };
  if (g === 'M' || g === 'F') return one(g);
  const a = one('M'),
    b = one('F'),
    r = {};
  Object.keys(a).forEach(k => (r[k] = [(a[k][0] + b[k][0]) / 2, (a[k][1] + b[k][1]) / 2]));
  return r;
}

function whoAt(m, i, g = S.fam.baby_gender) {
  const R = whoRef(g),
    ks = Object.keys(R)
      .map(Number)
      .sort((a, b) => a - b);
  if (m <= ks[0]) return R[ks[0]][i];
  if (m >= ks[ks.length - 1]) return R[ks[ks.length - 1]][i];
  for (let j = 0; j < ks.length - 1; j++)
    if (m >= ks[j] && m <= ks[j + 1]) {
      const t = (m - ks[j]) / (ks[j + 1] - ks[j]);
      return R[ks[j]][i] + t * (R[ks[j + 1]][i] - R[ks[j]][i]);
    }
  return R[ks[ks.length - 1]][i];
}

function openGrowthModal(g) {
  g = g || {};
  const today = S.logDate || dkey(new Date());
  return openReactSheet(
    'growthForm',
    {
      key: 'gf' + Date.now(),
      edit: !!g.id,
      date: g.measured_on ? String(g.measured_on).slice(0, 10) : today,
      h: String(g.height_cm ?? ''),
      w: String(g.weight_kg ?? ''),
    },
    {
      save: async f => {
        const num = v => {
            const n = parseFloat(v);
            return Number.isFinite(n) && n > 0 ? n : null;
          },
          w = num(f.w),
          h = num(f.h);
        if (w == null && h == null) return toast('몸무게나 키를 입력해주세요');
        if ((w != null && w > 150) || (h != null && h > 250)) return toast('숫자를 다시 확인해 주세요 (몸무게 kg, 키 cm)');
        const row = { measured_on: f.date || today, weight_kg: w, height_cm: h };
        if (!g.id && S.babyId) row.baby_id = S.babyId;
        const { error } = g.id ? await DB.babyGrowth.updateById(row, g.id) : await DB.babyGrowth.insert(row);
        if (error) return toast('저장 실패: ' + error.message);
        closeModal();
        toast('키·몸무게를 기록했어요 📏');
        loadGrowth();
      },
      del: async () => {
        if (!(await ask('이 기록을 삭제할까요?', { ok: '삭제', bad: true }))) return;
        const { error } = await DB.babyGrowth.deleteById(g.id);
        if (error) return toast('삭제 실패: ' + error.message);
        closeModal();
        toast('삭제했어요');
        loadGrowth();
      },
    },
  );
}
function openWeekPattern(endK) {
  pwEnd = endK || dkey(new Date());
  return openReactSheet(
    'weekPattern',
    { key: 'pw' + Date.now(), end: pwEnd, strip: STRIP, today: dkey(new Date()) },
    {
      shift: (e, n) => {
        const d = parseKey(e);
        d.setDate(d.getDate() + n);
        let nk = dkey(d);
        const t = dkey(new Date());
        return nk > t ? t : nk;
      },
      load: async end => {
        const e = parseKey(end),
          st = new Date(e);
        st.setDate(st.getDate() - 6);
        const days = [];
        for (let i = 0; i < 7; i++) {
          const dd = new Date(st);
          dd.setDate(dd.getDate() + i);
          days.push(dkey(dd));
        }
        const { data } = await byBaby(
          DB.babyLogs.selectByStartedAtGteStartedAtLt3(parseKey(days[0]).toISOString(), new Date(parseKey(days[6]).getTime() + 864e5).toISOString()),
        );
        const logs = devFilter(data),
          d0 = new Date(days[0] + 'T00:00:00+09:00'),
          d6 = new Date(days[6] + 'T00:00:00+09:00');
        return {
          range: `${d0.getMonth() + 1}/${d0.getDate()} ~ ${d6.getMonth() + 1}/${d6.getDate()}`,
          atToday: end >= dkey(new Date()),
          days: days.map(k => ({ k, t0: parseKey(k).getTime(), day: new Date(k + 'T00:00:00+09:00').getDate() })),
          logs: logs.map(l => {
            const en = logEnd(l);
            return { dk: dkey(l.started_at), s: new Date(l.started_at).getTime(), e: en ? en.getTime() : null, kind: l.kind, detail: l.detail };
          }),
        };
      },
    },
    true,
  );
}

/* 이유식: 먹은 재료·단위·반응은 detail 에 JSON 으로 {"f":["소고기"],"u":"ml|g","r":"like|ok|no"} (양은 amount_ml 칸에 숫자) */
const SOLID_FOODS = [
  '쌀미음',
  '소고기',
  '닭고기',
  '애호박',
  '브로콜리',
  '단호박',
  '고구마',
  '감자',
  '당근',
  '양배추',
  '시금치',
  '사과',
  '배',
  '바나나',
  '달걀노른자',
  '두부',
];
const SOLID_REACT = { like: '😋 잘 먹었어요', ok: '🙂 보통', no: '😣 안 먹었어요' };
function solidParse(l) {
  let o = null;
  try {
    o = l.detail ? JSON.parse(l.detail) : null;
  } catch (_) {
    o = null;
  }
  if (!o || typeof o !== 'object')
    o = {
      f: l.detail
        ? String(l.detail)
            .split(/[,·]\s*/)
            .filter(Boolean)
        : [],
    };
  return { f: Array.isArray(o.f) ? o.f.map(String).slice(0, 20) : [], u: o.u === 'g' ? 'g' : 'ml', r: SOLID_REACT[o.r] ? o.r : '' };
}
function solidOpen(l) {
  const p = solidParse(l),
    recent = LS.get('gia_solid_recent', []);
  const pick = [...new Set([...recent, ...SOLID_FOODS])].slice(0, 18);
  return { foods: p.f, unit: l.id ? p.u : LS.get('gia_solid_unit', 'ml'), react: p.r, pick, reacts: Object.entries(SOLID_REACT) };
}
function solidSave(row, f, st) {
  const foods = (f.foods || [])
    .map(x => String(x).trim())
    .filter(Boolean)
    .slice(0, 20);
  const unit = f.unit === 'g' ? 'g' : 'ml';
  row.detail = JSON.stringify({ f: foods, u: unit, ...(f.react ? { r: f.react } : {}) });
  row.amount_ml = f.ml ? Math.max(0, Math.round(+f.ml)) : null;
  row.ended_at = f.dur ? new Date(st.getTime() + +f.dur * 6e4).toISOString() : null;
  if (!foods.length && !row.amount_ml && !row.memo) return '무엇을 먹었는지 하나 이상 골라주세요.';
  LS.set('gia_solid_unit', unit);
  LS.set('gia_solid_recent', [...new Set([...foods, ...LS.get('gia_solid_recent', [])])].slice(0, 10));
  return null;
}
function solidDescribe(l) {
  const p = solidParse(l),
    out = [];
  if (p.f.length) out.push(p.f.join(', '));
  if (l.amount_ml) out.push(`${l.amount_ml}${p.u}`);
  if (l.ended_at) out.push(`${Math.round((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)}분`);
  if (p.r) out.push(SOLID_REACT[p.r]);
  return out;
}
// 수유 패턴 — 왼쪽·오른쪽 시간이 들어가서 엄마·아빠만. 지난주와 비교하려고 앞 7일도 같이 읽음
function openBreastPattern() {
  const t = dkey(new Date());
  return openReactSheet(
    'breastPattern',
    { key: 'bp' + Date.now(), end: t, today: t },
    {
      shift: (e, n) => {
        const nk = addDays(e, n);
        return nk > t ? t : nk;
      },
      load: async end => {
        const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6)),
          from = parseKey(days[0]).getTime(),
          to = from + 7 * 864e5;
        const { data, error } = await byBaby(
          DB.babyLogs.selectByStartedAtGteStartedAtLt3(new Date(from - 7.5 * 864e5).toISOString(), new Date(to).toISOString()),
        );
        if (error) return { err: true };
        const md = k => k.slice(5).split('-').map(Number).join('/');
        return {
          range: `${md(days[0])} ~ ${md(days[6])}`,
          atToday: end >= t,
          from,
          now: Date.now(),
          days: days.map(k => ({ k, day: +k.slice(8) })),
          logs: devFilter(data)
            .filter(l => ['breast', 'formula', 'pumped'].includes(l.kind))
            .map(l => ({
              kind: l.kind,
              s: new Date(l.started_at).getTime(),
              e: l.ended_at ? new Date(l.ended_at).getTime() : null,
              l: l.left_sec || 0,
              r: l.right_sec || 0,
              ml: l.amount_ml || 0,
            })),
        };
      },
    },
    true,
  );
}
// ----- 지금 지아는: 이맘때 이야기와 '처음' 기록. 처음은 캘린더 일정으로 남김(표시: first:아기:무엇) -----
const firstRef = k => `first:${S.babyId}:${k}`;
function firstsDone() {
  const out = {};
  GiaReact.FIRSTS.forEach(x => {
    const e = (S.events || []).find(v => v.ref === firstRef(x.k));
    if (!e) return;
    const k = evDay(e),
      n = ageDays(k);
    out[x.k] = {
      id: e.id,
      day: k,
      label: `${+k.slice(0, 4)}년 ${fmtDate(k).replace(/ \(.\)$/, '')}${n != null ? ` · 생후 ${n}일` : ''}`,
      mine: canEditEv(e),
    };
  });
  return out;
}
// 부모급여·아동수당을 신청했다고 남겼는지 (엄마 아빠가 같이 봄)
function applyGot() {
  const b = currentBaby();
  return (S.events || []).some(e => e.done && e.ref === 'apply:' + ((b && b.id) || S.babyId));
}
// 접종·검진과 신청 기한: 화면과 나모의 대답이 같은 것을 씀
function growInfo(t) {
  const short = k => fmtDate(k).replace(/ \(.*\)$/, '');
  return {
    label: short,
    applyEnd: applyGot() ? null : short(addDays(String(S.fam.baby_birth).slice(0, 10), 59)),
    vax: typeof growVax === 'function' ? growVax(t) : [],
  };
}
async function openGrowNow(tab) {
  if (!S.fam.baby_birth) return toast('태어난 날을 먼저 적어 주세요');
  await TAB.load('cal').catch(() => {});
  if (!S.events || !S.events.length) await loadEvents().catch(() => {});
  if (S.health == null && typeof loadHealth === 'function') await loadHealth();
  const t = dkey(new Date()),
    draw = () =>
      openReactSheet(
        'growNow',
        {
          key: 'gn' + Date.now(),
          name: shortName(),
          days: ageDays(t),
          age: GiaReact.ageText(ageDays(t)),
          birth: String(S.fam.baby_birth).slice(0, 10),
          today: t,
          can: isParent(),
          done: firstsDone(),
          tab,
          ...growInfo(t),
        },
        {
          live: () => nowLive(),
          did: async (k, day) => {
            const x = GiaReact.FIRSTS.find(v => v.k === k);
            if (!x || !/^\d{4}-\d\d-\d\d$/.test(day) || day > t || day < String(S.fam.baby_birth).slice(0, 10)) {
              toast('날짜를 확인해 주세요');
              return false;
            }
            const { error } = await DB.babyEvents.insert({
              title: `${shortName()} ${x.did}`.slice(0, 60),
              kind: 'anniv',
              starts_at: fromLocalInput(`${day}T09:00`).toISOString(),
              all_day: true,
              remind_min: null,
              done: true,
              ref: firstRef(k),
              vis_chon: 99,
              vis_side: null,
              memo: '',
            });
            if (error) {
              toast('저장하지 못했어요. 잠시 뒤 다시 눌러 주세요');
              return false;
            }
            await loadEvents();
            toast(`💗 ${x.did}로 남겼어요`);
            tab = 'grow';
            draw();
            renderDay();
            return true;
          },
          undo: async k => {
            const e = firstsDone()[k];
            if (!e || !(await ask('이 기록을 지울까요?', { ok: '지우기', bad: true }))) return;
            const { error } = await DB.babyEvents.deleteById(e.id);
            if (error) return toast('지우지 못했어요');
            await loadEvents();
            tab = 'grow';
            draw();
            renderDay();
          },
          photo: () => {
            closeModal();
            openNewPost();
          },
          applied: async () => {
            const b = currentBaby();
            const { error } = await DB.babyEvents.insert({
              title: '부모급여·아동수당 신청',
              kind: 'todo',
              starts_at: fromLocalInput(`${t}T09:00`).toISOString(),
              all_day: true,
              remind_min: null,
              done: true,
              ref: 'apply:' + ((b && b.id) || S.babyId),
              vis_chon: 1,
              vis_side: null,
              memo: '',
            });
            if (error) return toast('남기지 못했어요. 잠시 뒤 다시 눌러 주세요');
            await loadEvents();
            toast('신청한 것으로 남겼어요');
            tab = null;
            draw();
          },
          vaxDone: async (key, top) => {
            const err = await aiVaxDone(key).catch(() => '인터넷 연결을 확인해 주세요');
            if (err) return toast('남기지 못했어요: ' + err);
            toast('캘린더에 완료로 남겼어요');
            tab = top ? null : 'vax';
            draw();
          },
          cal: () => {
            closeModal();
            setTab('cal');
          },
        },
        true,
      );
  draw();
}
