/* 오늘·수유 탭: 타이머·수유 통계 */

function shiftFwWeek(delta) {
  const d = parseKey(fwEnd);
  d.setDate(d.getDate() + delta);
  let nk = dkey(d);
  const today = dkey(new Date());
  if (nk > today) nk = today;
  fwEnd = nk;
  loadFwWeek();
}
// 타이머는 시작할 때의 아기·스페이스에 묶어 둠 (쌍둥이·여러 스페이스에서 다른 아기로 저장되지 않게)
function timerBaby(t) {
  return t.baby && S.babies.some(b => b.id === t.baby) ? t.baby : S.babyId || null;
}
// 친척의 타이머: 내 스페이스에 남기거나(home) 남기지 않음(none). 끝냈으면 true
async function timerAway(to, rows, what) {
  if (to === 'none') {
    toast(`${what} · 기록은 남기지 않았어요`, 3500);
    return true;
  }
  const b = homeBaby();
  let error;
  try {
    ({ error } = await DB.rpc.logHome({ p_baby: b.id, p_rows: rows }));
  } catch (e) {
    error = e;
  }
  if (error) {
    toast('저장하지 못했어요. 다시 눌러 주세요.');
    return false;
  }
  toast(`${what} · ${babyNm(b)}에게 기록했어요`, 3500);
  return true;
}
function timerElsewhere(t) {
  if (t.fam && t.fam !== ACTIVE_FAM) {
    toast('이 타이머는 다른 스페이스에서 시작했어요. 그 스페이스로 가서 저장하거나 취소해 주세요', 4500);
    return true;
  }
  return false;
}
// wakeAt: 수유 타이머를 눌러서 깬 것으로 볼 때의 시각
async function sleepBtnFn(wakeAt) {
  if (sleepBtnFn.busy) return;
  if (!SL.start) {
    SL = { start: Date.now(), baby: S.babyId || null, fam: ACTIVE_FAM };
    LS.set('jia_sleep', SL);
    if (Lullaby.current && Lullaby.isMelody(Lullaby.current)) Lullaby.stop(); // 멜로디 자장가는 잠들면 서서히 끄기(백색소음류는 유지)
    renderTimers();
    if (isParent()) sleepRowStart(SL);
    return;
  }
  if (timerElsewhere(SL)) return;
  const wake = typeof wakeAt === 'number',
    end = wake ? wakeAt : Date.now(),
    mins = (end - SL.start) / 6e4;
  const long =
    mins > 16 * 60 ? await ask(`수면 타이머가 ${hm(mins)} 동안 켜져 있었어요\n그대로 기록할까요?`, { ok: '기록하기', no: '기록 없이 끄기' }) : true;
  if (long === null) return; // 그냥 닫으면 타이머는 계속
  if (!long) {
    const row = SL.row;
    SL = { start: null };
    LS.set('jia_sleep', SL);
    renderTimers();
    if (row) {
      try {
        await DB.babyLogs.deleteById(row);
      } catch (_) {}
      logsChanged();
    } // 서버에 남겨 둔 '자는 중'도 지움
    return;
  }
  const to = timerTo(true);
  if (to !== 'here') {
    sleepBtnFn.busy = true;
    try {
      if (
        await timerAway(
          to,
          [{ kind: 'sleep', started_at: new Date(SL.start).toISOString(), ended_at: new Date(end).toISOString() }],
          `수면 ${hm(mins)}`,
        )
      ) {
        SL = { start: null };
        LS.set('jia_sleep', SL);
        renderTimers();
      }
    } finally {
      sleepBtnFn.busy = false;
    }
    return;
  }
  sleepBtnFn.busy = true;
  let error,
    gone = false;
  try {
    if (SL.row) {
      const r = await DB.babyLogs.endSleep(SL.row, { ended_at: new Date(end).toISOString() });
      error = r.error;
      gone = !error && !(r.data || []).length;
    } // 재울 때 남긴 기록에 깬 시각만 채움
    else
      ({ error } = await DB.babyLogs.insert({
        max_chon: LS.get('jia_log_vis', 99),
        kind: 'sleep',
        started_at: new Date(SL.start).toISOString(),
        ended_at: new Date(end).toISOString(),
        baby_id: timerBaby(SL),
      }));
  } catch (e) {
    error = e;
  } finally {
    sleepBtnFn.busy = false;
  }
  if (error) return toast('저장 실패: ' + error.message);
  if (gone) {
    SL = { start: null };
    LS.set('jia_sleep', SL);
    renderTimers();
    logsChanged();
    return toast(wake ? wakeSay(mins) : '다른 곳에서 이미 깬 걸로 기록했어요', wake ? 3500 : undefined);
  }
  toast(wake ? wakeSay(mins) : `수면 ${hm(mins)} 기록 완료 😴`, wake ? 3500 : undefined);
  SL = { start: null };
  LS.set('jia_sleep', SL);
  renderTimers();
  logsChanged();
}

const wakeSay = mins => `수유를 시작해서 깬 걸로 했어요 · 수면 ${hm(mins)} 기록 😴`;
// 자는 중에 수유 타이머를 누르면 깬 것으로 보고 수면을 끝냄 (서버에서도 같은 일을 함: private.wake_on_feed)
function wakeByFeed(at) {
  if (!SL.start || at <= SL.start || (SL.baby && SL.baby !== S.babyId) || (SL.fam && SL.fam !== ACTIVE_FAM)) return;
  sleepBtnFn(at);
}

/* 젖병 (수유 타이머에 통합 — 젖병 버튼으로 먹은 시간 카운트, 종류·ml은 시작 시 선택) */
function renderBottleUI() {
  FT.bot = true;
  return renderFeedR();
}
function openBottleModal() {
  let kind = BT.botKind || 'formula',
    ml = BT.botMl || 60;
  const running = BT.botOn;
  return openReactSheet(
    'bottle',
    { key: 'bm' + Date.now(), kind, ml, running },
    {
      go: (k2, m2) => {
        BT.botKind = k2;
        BT.botMl = m2;
        BT.botOn = true;
        btSave();
        closeModal();
        if (!running && BT.side !== 'B') tapSide('B');
        else {
          renderBottleUI();
          renderTimers();
        }
      },
    },
  );
}
function petPoke() {
  const box = $('#pet'),
    st = petState();
  const lines =
    st === 'hungry'
      ? ['응애~ 맘마!!', '쓰다듬어도 배고파요 😭']
      : st === 'sleeping'
        ? ['쉿… 자고 있어요 🤫', '음냐음냐…']
        : ['까꿍! 👶', '헤헤 간지러워요', `${nameOf(S.me.user_id)} 좋아요 💕`, '안아주세요~', '꺄르르~'];
  box.querySelector('.bubble').textContent = lines[Math.floor(Math.random() * lines.length)];
  const c = box.querySelector('.pet-char');
  c.classList.remove('poke');
  void c.offsetWidth;
  c.classList.add('poke');
  const fx = box.querySelector('.fx');
  for (let i = 0; i < 4; i++) {
    const h = document.createElement('i');
    h.className = 'pop';
    h.textContent = st === 'sleeping' ? 'z' : '♥';
    h.style.left = 35 + Math.random() * 30 + '%';
    h.style.animationDelay = i * 0.12 + 's';
    fx.appendChild(h);
    setTimeout(() => h.remove(), 1600);
  }
  navigator.vibrate?.(12);
}

// 지아의 하루 기록 알림 → 오늘 탭 열고 해당 기록으로
function goToLog(id) {
  setTab('today');
  S.logDate = dkey(new Date());
  TD.hl = { id, n: (TD.hl ? TD.hl.n : 0) + 1 };
  loadDay();
  return;
}

/* 화면 계산 today → src/models/today.js (처음 쓸 때 한 번 만듦) */
var _TODAY_M = null; // var: 시작 직후 다른 파일에서 먼저 불려도 되게
function TODAY_M() {
  return (
    _TODAY_M ||
    (_TODAY_M = GiaReact.models.createToday({
      get S() {
        return S;
      },
      get isParent() {
        return isParent;
      },
      get kindsM() {
        return kindsM;
      },
      get TD() {
        return TD;
      },
      get isGod() {
        return isGod;
      },
      get ageDays() {
        return ageDays;
      },
      get fmtDate() {
        return fmtDate;
      },
      get ageLabel() {
        return ageLabel;
      },
      get dkey() {
        return dkey;
      },
      get FEED() {
        return FEED;
      },
      get hm() {
        return hm;
      },
      get parseKey() {
        return parseKey;
      },
      get KINDS() {
        return KINDS;
      },
      get fmtTime() {
        return fmtTime;
      },
      get STRIP() {
        return STRIP;
      },
      get logEnd() {
        return logEnd;
      },
      get describe() {
        return describe;
      },
      get isMyUid() {
        return isMyUid;
      },
      get nameOf() {
        return nameOf;
      },
      get cmtBadge() {
        return cmtBadge;
      },
      get shortName() {
        return shortName;
      },
      get whoAt() {
        return whoAt;
      },
    }))
  );
}
function todayModel(...a) {
  return TODAY_M().todayModel(...a);
}
// (← 00-core.js)
const TODAY_ACT = {
  prev: () => {
    S.logDate = addDays(S.logDate, -1);
    loadDay();
  },
  next: () => {
    S.logDate = addDays(S.logDate, 1);
    loadDay();
  },
  today: () => {
    S.logDate = dkey(new Date());
    loadDay();
  },
  cal: () => openTodayCal(),
  pattern: () => openWeekPattern(),
  bfPattern: () => openBreastPattern(),
  growNow: () => openGrowNow(),
  growthLog: () => openGrowthHistory(),
  growthTap: () => {
    const day = S.logDate,
      g = (S.growth || []).find(x => String(x.measured_on).slice(0, 10) === day);
    isParent() || isGod() ? openGrowthModal(g || { measured_on: day }) : openGrowthHistory();
  },
  voice: () => openVoiceLog(),
  shortcut: async k => {
    if (k === 'breast' && S.logDate === dkey(new Date())) {
      const t = await ask('모유수유를 어떻게 기록할까요?', { ok: '타이머로', no: '직접 입력' });
      if (t === null) return;
      if (t) return setTab('feed');
    }
    logModal({ kind: k });
  },
  tlTap: id => {
    if (!isParent()) return;
    const lg = S.logs.find(l => l.id === id);
    if (lg?.kind === 'note' && !isMyUid(lg.created_by) && !isGod()) return toast(`메모·일기는 쓴 사람(${nameOf(lg.created_by)})만 고칠 수 있어요`);
    logModal(lg);
  },
};
// (← 00-core.js)
const FEED_ACT = {
  side: s => {
    if (s === 'B') {
      if (BT.side === 'B' || BT.botOn) tapSide('B');
      else openBottleModal();
    } else tapSide(s);
  },
  start: () => feedStartFn(),
  reset: () => feedResetFn(),
  save: () => feedSaveFn(),
  manual: () => openFeedPicker(),
  bottle: () => openBottleModal(),
  homeNext: () => {
    const l = homeBabies(),
      at = l.findIndex(b => b === homeBaby());
    if (l.length > 1) {
      LS.set('gia_home_baby', l[(at + 1) % l.length].id);
      renderFeedR();
    }
  },
  sleep: () => sleepBtnFn(),
  sleepManual: () => logModal({ kind: 'sleep' }),
  lullaby: id => {
    if (Lullaby.current !== id) GiaReact.radio.stop();
    Lullaby.toggle(id);
    renderLullaby();
  },
  radio: () => openRadio(),
  week: d => shiftFwWeek(d),
  alarm: () => openFeedAlarm(),
};
// (← 02-ui.js)
// 기록 추가: 종류 고르기
function openLogPicker() {
  return openReactSheet(
    'logPicker',
    { key: 'lp', kinds: kindsM() },
    {
      pick: k => {
        closeModal();
        setTimeout(() => logModal({ kind: k }), 60);
      },
    },
  );
}
// (← 02-ui.js)
// 수유 기록: 모유는 타이머로, 나머지는 바로 입력
function openFeedPicker() {
  return openReactSheet(
    'feedPicker',
    { key: 'fp' },
    {
      pick: f => {
        closeModal();
        if (f === 'timer') {
          setTab('feed');
          mainScroll({ sel: '#sideL', block: 'center' });
          toast('왼쪽/오른쪽을 눌러 시작하세요');
          return;
        }
        S.logDate = dkey(new Date());
        setTimeout(() => logModal({ kind: f }), 60);
      },
    },
  );
}
// (← 02-ui.js)
function renderDay() {
  TD.day = true;
  TD.growth = true;
  return renderTodayR();
}
// (← 02-ui.js)
// 수유 탭 메인 = 일주일 정리표 (인라인). 수유 기록이 바뀌면 현재 보는 주를 다시 불러옴
function renderFeedList() {
  if (!fwEnd) fwEnd = dkey(new Date());
  loadFwWeek();
}
// (← 02-ui.js)
function renderFeedR() {
  GiaReact.live(document.getElementById('feedSlot'), 'feedTab', { topic: 'feedTab', get: feedTabModel, isOn: () => S.tab === 'feed' }, FEED_ACT);
}
// (← 05-feed.js)
function feedStartFn() {
  btHome();
  if (!BT.start) {
    BT.start = Date.now();
    BT.baby = S.babyId || null;
    BT.fam = ACTIVE_FAM;
    BT.lastAt = Date.now();
    btSave();
    renderTimers();
    renderBottleUI();
  }
}
// (← 05-feed.js)
async function feedResetFn() {
  if (BT.start && !(await ask('진행 중인 수유를 취소할까요?', { ok: '수유 취소', no: '계속하기', bad: true }))) return;
  BT = T0();
  btSave();
  renderTimers();
  renderBottleUI();
}
// (← 05-feed.js)
async function feedSaveFn() {
  btHome();
  if (feedSaveFn.busy || timerElsewhere(BT)) return;
  commitSide();
  const total = BT.L + BT.R + BT.B;
  if (
    total > 2 * 3600 &&
    !(await ask(
      `수유 시간이 ${hm(total / 60)}(으)로 기록돼요.\n타이머 끄는 걸 잊으신 건 아닌가요?\n저장하지 않고 '직접 입력'으로 고쳐 넣을 수도 있어요.`,
      { ok: '그대로 저장' },
    ))
  ) {
    renderTimers();
    renderBottleUI();
    return;
  }
  const hasBreast = BT.L + BT.R >= 5,
    hasBottle = BT.botOn || BT.B >= 5;
  if (!hasBreast && !hasBottle) {
    BT = T0();
    btSave();
    renderTimers();
    renderBottleUI();
    if (canFeed()) openFeedPicker();
    return;
  }
  const started_at = new Date(BT.start).toISOString(),
    ended_at = new Date().toISOString(),
    vis = 99; // 수유는 가족 모두 공개(상세만 비공개)
  const rows = [];
  if (hasBreast)
    rows.push({ max_chon: vis, kind: 'breast', started_at, ended_at, left_sec: Math.round(BT.L), right_sec: Math.round(BT.R), detail: BT.last });
  if (hasBottle) {
    const botEnd = BT.B > 0 ? new Date(BT.start + Math.round(BT.B) * 1000).toISOString() : ended_at;
    rows.push({ max_chon: vis, kind: BT.botKind || 'formula', amount_ml: BT.botMl || null, started_at, ended_at: botEnd });
  }
  const parts = [];
  if (hasBreast) parts.push(`모유 ${hm((BT.L + BT.R) / 60)}`);
  if (hasBottle) parts.push(`${KINDS[BT.botKind || 'formula'].name}${BT.botMl ? ' ' + BT.botMl + 'ml' : ''}`);
  const to = timerTo(false);
  if (to !== 'here') {
    feedSaveFn.busy = true;
    try {
      if (await timerAway(to, rows, `수유 ${parts.join(' + ')}`)) {
        BT = T0();
        btSave();
      }
      renderTimers();
      renderBottleUI();
    } finally {
      feedSaveFn.busy = false;
    }
    return;
  }
  const bid = timerBaby(BT);
  if (bid) rows.forEach(r => (r.baby_id = bid));
  feedSaveFn.busy = true;
  let error;
  try {
    ({ error } = await DB.babyLogs.insert(rows));
  } catch (e) {
    error = e;
  } finally {
    feedSaveFn.busy = false;
  }
  if (error) return toast('저장 실패: ' + error.message);
  toast(`수유 완료 · ${parts.join(' + ')} 🍼`);
  if (!bid || bid === S.babyId) S.logDate = dkey(started_at); // '하루' 화면이 방금 남긴 기록이 있는 날을 보여 주게
  BT = T0();
  btSave();
  renderTimers();
  renderBottleUI();
  logsChanged();
}
// (← 05-feed.js)
function feedTabModel(...a) {
  const m = FEED_M().feedTabModel(...a);
  try {
    if (S.me) {
      m.canTimer = canTimer();
      m.to = timerTo(false);
      m.sleepTo = timerTo(true);
      const b = m.to === 'home' || m.sleepTo === 'home' ? homeBaby() : null;
      m.home = b ? { name: babyNm(b), many: homeBabies().length > 1 } : null;
    }
  } catch (_) {}
  try {
    const b = currentBaby();
    if (S.me && b && (isParent() || isGod())) m.alarm = { on: feedAlarmOn(), t: hm(intervalMin()) };
  } catch (_) {}
  return m;
}
// 수유 탭에서 바로 수유 알림 간격 바꾸기 — 아기 프로필(update_baby)과 같은 칸에 저장
function openFeedAlarm() {
  const b = currentBaby();
  if (!b) return;
  const cur = b.feed_alarm === false ? '0' : String(b.feed_interval_min || intervalMin());
  const opts = feedIntervals();
  if (!opts.some(o => o.v === cur)) opts.push({ v: cur, t: hm(+cur) });
  return openReactSheet(
    'feedAlarm',
    { key: 'fa' + Date.now(), name: shortName(), cur, opts },
    {
      pick: async v => {
        const { error } = await DB.rpc.updateBaby({ p_id: b.id, p_feed_interval_min: v });
        if (error) return toast(error.message.includes('forbidden') ? '엄마·아빠만 바꿀 수 있어요' : error.message);
        closeModal();
        await loadBabies();
        renderFeedStatus();
        renderFeedR();
        scheduleNotify();
        toast(v ? `수유 알림: ${hm(v)}마다` : '수유 알림을 껐어요');
      },
    },
  );
}
// (← 06-story.js)
function openGrowthHistory() {
  const list = S.growth || [],
    canRec = isParent() || isGod();
  const birth = S.fam.baby_birth;
  return openReactSheet(
    'growthHistory',
    {
      key: 'gh' + Date.now(),
      canRec,
      chart: growthChartModel(list, birth),
      rows: list.map(g => {
        const d = String(g.measured_on).slice(0, 10);
        const age = birth ? Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(String(birth).slice(0, 10) + 'T00:00:00Z')) / 864e5) : null;
        return {
          id: g.id,
          date: fmtDate(d),
          age: age != null && age >= 0 ? age : null,
          v: `${g.height_cm != null ? `📏 ${g.height_cm}cm` : ''}${g.weight_kg != null && g.height_cm != null ? ' · ' : ''}${g.weight_kg != null ? `⚖️ ${g.weight_kg}kg` : ''}`,
        };
      }),
    },
    {
      add: () => {
        closeModal();
        openGrowthModal();
      },
      edit: id => {
        const g = (S.growth || []).find(x => x.id === id);
        closeModal();
        openGrowthModal(g);
      },
    },
    true,
  );
}
// (← 04f-daydata.js)
// (← 08-today.js)
function growthChartModel(...a) {
  return TODAY_M().growthChartModel(...a);
}
// (← 03-boot.js)
function describe(l) {
  // 상세 내용 (수유 상세는 부모만)
  const parts = [];
  const feedDetail = isParent() || isGod();
  if (l.kind === 'breast' && feedDetail) {
    const L = Math.round((l.left_sec || 0) / 60),
      R = Math.round((l.right_sec || 0) / 60);
    if (L + R > 0 || l.left_sec != null || l.right_sec != null) {
      parts.push(`왼쪽 ${L}분, 오른쪽 ${R}분`);
      parts.push(`총 ${L + R}분`);
    }
  }
  if (['formula', 'pumped', 'pump'].includes(l.kind)) {
    const e = logEnd(l);
    if (feedDetail && e && l.kind !== 'pump') parts.push(`총 ${hm((e - new Date(l.started_at)) / 6e4)}`);
    if (l.amount_ml) parts.push(`총 ${l.amount_ml}ml`); // ml은 가족 모두 공개
  }
  if (['sleep', 'bath'].includes(l.kind))
    parts.push(
      l.ended_at
        ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)} (${hm((new Date(l.ended_at) - new Date(l.started_at)) / 6e4)})`
        : l.kind === 'sleep'
          ? '자는 중 💤'
          : '',
    );
  if (l.kind === 'pump' && feedDetail) parts.push(l.ended_at ? `${fmtTime(l.started_at)} ~ ${fmtTime(l.ended_at)}` : '');
  if (l.kind === 'diaper') parts.push(DIAPER[l.detail] || '');
  if (l.kind === 'temp' && l.value) parts.push(`${l.value}℃`);
  if (l.kind === 'med' && l.detail) parts.push(l.detail);
  if (l.kind === 'solid') parts.push(...solidDescribe(l));
  return parts.filter(Boolean).join(' · ');
}
// (← 04-family.js)
function kindsM() {
  return Object.entries(KINDS).map(([k, v]) => ({ k, icon: v.icon, name: v.name, short: v.name.replace('·일기', '') }));
}
// (← 04-family.js)
function tapSide(s) {
  btHome();
  if (!BT.side && BT.start && Date.now() - (BT.lastAt || BT.start) > 3 * 3600e3) BT = T0(); // 오래 멈춰있던 타이머면 새 수유로 시작
  if (BT.side === s) commitSide();
  else {
    commitSide();
    BT.side = s;
    BT.sideAt = Date.now();
    if (s !== 'B') BT.last = s;
    BT.lastAt = Date.now();
    if (!BT.start) {
      BT.start = Date.now();
      BT.baby = S.babyId || null;
      BT.fam = ACTIVE_FAM;
    }
  }
  if (s === 'B') BT.botOn = true;
  btSave();
  renderTimers();
  renderBottleUI();
  if (BT.side) wakeByFeed(BT.sideAt);
}
// (← 04f-daydata.js)
// (← 08-today.js)
async function loadFwWeek() {
  const myEnd = fwEnd; // 빠른 연속 이동 시 오래된 응답이 덮어쓰지 않도록
  const end = parseKey(fwEnd),
    start = new Date(end);
  start.setDate(start.getDate() - 6);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dd = new Date(start);
    dd.setDate(dd.getDate() + i);
    days.push(dkey(dd));
  }
  const startISO = parseKey(days[0]).toISOString(),
    endISO = new Date(parseKey(days[6]).getTime() + 864e5).toISOString();
  const { data } = await byBaby(DB.babyLogs.selectByKindInStartedAtGteStartedAtLt(FEED, startISO, endISO));
  if (fwEnd !== myEnd) return; // 그새 다른 주로 이동했으면 무시
  const feeds = devFilter(data);
  FW = { days, feeds };
  return renderFeedR();
}
// (← 04-family.js)
function commitSide() {
  if (BT.side) {
    BT[BT.side] += (Date.now() - BT.sideAt) / 1000;
    BT.lastAt = Date.now();
    BT.side = null;
    BT.sideAt = null;
  }
}
// (← 04f-daydata.js)
// (← 08-today.js)
function logEnd(l) {
  // 끝난 시각(없으면 추정)
  if (l.ended_at) return new Date(l.ended_at);
  if (l.kind === 'breast') {
    const sec = (l.left_sec || 0) + (l.right_sec || 0);
    return sec ? new Date(new Date(l.started_at).getTime() + sec * 1000) : null;
  }
  return null;
}
