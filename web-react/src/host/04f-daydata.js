// (← 08-today.js)
/* 오늘(아기의 하루)·수유 탭 */
function devFilter(rows) {
  return S.dev ? (rows || []).filter(r => devVis(r.max_chon, r.vis_side)) : rows || [];
}
// (← 08-today.js)
/* =========================================================
 *  오늘의 지아 (육아 기록)
 * ========================================================= */
// 앱을 켜 둔 채 자정이 지나면 '오늘'도 따라 넘어감(안 그러면 새벽에 남긴 기록이 어제 화면에 없어 날아간 것처럼 보임).
// 지난 날짜를 일부러 보고 있을 때는 그대로 둠
const DAY = { now: S.logDate, got: null, t: null, n: 0 };
function dayRoll() {
  const t = dkey(new Date());
  if (DAY.now === t) return false;
  const moved = S.logDate === DAY.now;
  DAY.now = t;
  if (moved) S.logDate = t;
  return moved;
}
// 나모가 말하는 '지금': 최근 이틀 기록 + 지금 도는 재우기·수유 타이머
async function nowLive() {
  if (!S.fam.baby_birth || !S.babyId) return null;
  const baby = S.babyId,
    now = Date.now(),
    { data, error } = await byBaby(
      DB.babyLogs.selectByStartedAtGteStartedAtLt3(new Date(now - 48 * 36e5).toISOString(), new Date(now + 6e4).toISOString()),
    );
  if (error || S.babyId !== baby) return null;
  const ms = t => (t ? +new Date(t) : null),
    l = devFilter(data),
    open = l.filter(r => r.kind === 'sleep' && !r.ended_at).pop();
  return {
    name: shortName(),
    days: ageDays(dkey(new Date())),
    rows: l.map(r => ({ k: r.kind, s: ms(r.started_at), e: ms(r.ended_at), l: r.left_sec || 0, r: r.right_sec || 0, ml: +r.amount_ml || 0 })),
    sleep: open ? ms(open.started_at) : SL.start && (!SL.baby || SL.baby === baby) ? SL.start : null,
    feeding: BT.start && (!BT.baby || BT.baby === baby) ? BT.start : null,
    gap: intervalMin(),
    done: typeof firstsDone === 'function' ? firstsDone() : {},
    day0: +parseKey(dkey(new Date())),
  };
}
async function loadDay() {
  dayRoll();
  const day = S.logDate,
    s = parseKey(day),
    e = parseKey(addDays(day, 1));
  const { data, error } = await byBaby(DB.babyLogs.selectByStartedAtGteStartedAtLt(s.toISOString(), e.toISOString()));
  if (S.logDate !== day) return; // 날짜를 빠르게 넘기면 늦게 온 예전 날짜 결과가 덮어쓰지 않게
  const who = S.babyId + ' ' + day;
  clearTimeout(DAY.t);
  if (error) {
    // 못 받았을 뿐 기록이 없는 것이 아님 → 보던 기록은 그대로 두고 잠시 뒤 다시 받음
    if (DAY.n++ < 4) DAY.t = setTimeout(loadDay, 3000 * DAY.n);
    if (DAY.got === who) return;
  } else DAY.n = 0;
  DAY.got = error ? null : who;
  S.logs = devFilter(data);
  renderDay();
  sleepSync();
  btPull();
}
// 수면 타이머를 서버와 맞춤: 끝 시각이 빈 수면 기록이 있으면 '자는 중'(위젯·다른 폰에서 재운 것 포함), 없어졌으면 타이머도 끔
async function sleepSync() {
  if (S.me && !isParent()) {
    if (SL.row) {
      SL = { start: null };
      LS.set('jia_sleep', SL);
    }
    return;
  } // 재우기를 같이 보는 것도 엄마·아빠만. 다른 사람 타이머는 자기 휴대폰에서만
  if ((sleepSync.busy && Date.now() - sleepSync.busy < 9000) || !S.me || !S.babyId || (SL.start && SL.fam && SL.fam !== ACTIVE_FAM)) return;
  if (SL.start && SL.baby && SL.baby !== S.babyId) return; // 다른 아기 타이머가 돌고 있으면 그대로
  sleepSync.busy = Date.now();
  try {
    const was = JSON.stringify(SL),
      baby = S.babyId;
    const { data, error } = await btWait(byBaby(DB.babyLogs.openSleep(new Date(Date.now() - 864e5).toISOString())));
    if (error || !Array.isArray(data)) return;
    if (JSON.stringify(SL) !== was || S.babyId !== baby) return; // 받아오는 사이에 타이머를 눌렀으면 그쪽이 맞음
    const row = data[0];
    if (row && SL.row !== row.id && !sleepSync.hold) SL = { start: new Date(row.started_at).getTime(), baby: S.babyId, fam: ACTIVE_FAM, row: row.id };
    else if (!row && SL.row && !sleepSync.hold) SL = { start: null };
    else if (!row && SL.start && !SL.row && !sleepSync.hold && Date.now() - SL.start > 6e4 && Date.now() - SL.start < 864e5) sleepRowStart(SL); // 연결이 끊겨 못 남긴 '자는 중'을 이제 남김
    if (JSON.stringify(SL) !== was) {
      LS.set('jia_sleep', SL);
      try {
        renderTimers();
        renderFeedStatus();
      } catch (_) {}
    }
  } catch (_) {
  } finally {
    sleepSync.busy = 0;
  }
}
// 재우기 시작을 서버에도 남김(끝 시각은 비워 둠). 안 되면(연결 끊김) 이 폰에서만 타이머가 돎
async function sleepRowStart(sl) {
  const id = crypto.randomUUID();
  sleepSync.hold = true;
  try {
    const { error } = await DB.babyLogs.insert({
      id,
      kind: 'sleep',
      max_chon: LS.get('jia_log_vis', 99),
      started_at: new Date(sl.start).toISOString(),
      ...(sl.baby ? { baby_id: sl.baby } : {}),
    });
    if (!error && SL.start === sl.start) {
      SL = { ...SL, row: id };
      LS.set('jia_sleep', SL);
      return id;
    }
  } catch (_) {
  } finally {
    sleepSync.hold = false;
  }
  return null;
}
// ===== 수유 타이머를 서버와 맞춤: 위젯에서 켠 타이머가 앱에 보이고, 엄마·아빠 폰끼리도 같은 타이머가 돎. '가족'(할머니 등)은 자기 타이머만 돎 =====
// 규칙: 이 폰에서 바꾼 것은 곧바로 올림. 그 사이 다른 곳에서 먼저 바뀌었으면 서버 것이 맞음(받아서 그대로 씀)
function btState() {
  const { baby, fam, ...s } = BT;
  return s;
}
function btOwn() {
  // 예전에는 가족도 엄마·아빠 타이머를 같이 돌렸음 → 받아 둔 그 타이머를 한 번만 지움
  if (!S.me || isGod() || S.dev || VFAM || isParent() || LS.get('gia_bt_own', false)) return;
  LS.set('gia_bt_own', true);
  if (BTS.at || BT.start) {
    BT = T0();
    LS.set('jia_bf', BT);
    BTS = { at: 0, dirty: false, baby: S.babyId };
    LS.set('jia_bf_sv', BTS);
    try {
      renderTimers();
      renderBottleUI();
    } catch (_) {}
  }
}
// 타이머는 스페이스·아기마다 따로: 다른 곳에서 켜 둔 것이 있으면 잠깐 치워 두고(그곳에 가면 다시 나옴) 지금 아기의 것을 씀
function btHome() {
  if (!S.babyId || !ACTIVE_FAM || VFAM) return;
  const cur = ACTIVE_FAM + ':' + S.babyId,
    own = BT.start ? (BT.fam || ACTIVE_FAM) + ':' + (BT.baby || S.babyId) : cur;
  if (own !== cur) {
    const o = LS.get('jia_bf_x', {});
    o[own] = { BT, BTS };
    LS.set('jia_bf_x', o);
    BT = T0();
    BTS = { at: 0, dirty: false, baby: S.babyId };
    LS.set('jia_bf', BT);
    LS.set('jia_bf_sv', BTS);
  }
  if (!BT.start) {
    const o = LS.get('jia_bf_x', {}),
      x = o[cur];
    if (x) {
      delete o[cur];
      LS.set('jia_bf_x', o);
      if (x.BT && x.BT.start && (x.BT.side || Date.now() - (x.BT.lastAt || x.BT.start) < 3 * 3600e3)) {
        BT = x.BT;
        BTS = x.BTS || BTS;
        LS.set('jia_bf', BT);
        LS.set('jia_bf_sv', BTS);
      }
    }
  }
}
// 같이 도는 것은 엄마·아빠끼리만. '가족'은 자기 휴대폰·위젯끼리만(서버가 사람마다 나눠 둠). 친척은 이 휴대폰에서만
function btCan() {
  btOwn();
  btHome();
  const ok = !!(S.me && S.babyId && !(S.dev && S.dev.chon !== 0) && !VFAM && (isParent() || (myChonEff() ?? 99) <= 1));
  if (ok && BTS.baby !== S.babyId) {
    BTS = { at: 0, dirty: false, baby: S.babyId };
    LS.set('jia_bf_sv', BTS);
  } // 아기마다 따로 맞춤
  return ok;
}
// 휴대폰이 앱을 재우면 요청이 답 없이 끝날 수 있음 → 8초가 지나면 포기해야 다음 것을 받을 수 있음
const btWait = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
function btSave() {
  LS.set('jia_bf', BT);
  btCan();
  BTS = { ...BTS, dirty: true };
  LS.set('jia_bf_sv', BTS);
  clearTimeout(btSave.t);
  btSave.t = setTimeout(btPush, 350);
}
function btAdopt(d) {
  // 서버 것을 이 폰 타이머로
  const st = d && d.state,
    on = !!(st && st.start);
  BTS = { at: (d && d.at) || 0, dirty: false, baby: S.babyId };
  LS.set('jia_bf_sv', BTS);
  const was = JSON.stringify(btState());
  if (on) BT = { ...T0(), ...st, botMl: st.botMl ?? (st.botOn ? null : 60), baby: S.babyId, fam: ACTIVE_FAM };
  else if (BT.start) BT = T0();
  if (JSON.stringify(btState()) === was) return;
  LS.set('jia_bf', BT);
  try {
    renderTimers();
    renderBottleUI();
  } catch (_) {}
}
async function btPush() {
  if (btPush.busy && Date.now() - btPush.busy < 9000) {
    btPush.again = true;
    return;
  }
  if (!btCan() || !BTS.dirty) return;
  const run = (btPush.busy = Date.now());
  try {
    const snap = JSON.stringify(btState());
    const { data, error } = await btWait(DB.rpc.feedTimerSet({ p_baby: S.babyId, p_state: BT.start ? btState() : {}, p_base: BTS.at || 0 }));
    if (error || !data) return;
    if (JSON.stringify(btState()) !== snap) {
      if (data.ok) {
        BTS = { ...BTS, at: data.at };
        LS.set('jia_bf_sv', BTS);
      }
      btPush.again = true;
      return;
    } // 올리는 사이에 또 눌렀음 → 한 번 더
    if (data.ok) {
      BTS = { at: data.at, dirty: false, baby: S.babyId };
      LS.set('jia_bf_sv', BTS);
      try {
        wgRefresh();
      } catch (_) {}
    } else btAdopt(data); // 이 폰의 위젯도 바로 맞춤
  } catch (_) {
  } finally {
    if (btPush.busy === run) btPush.busy = 0;
    if (btPush.again) {
      btPush.again = false;
      setTimeout(btPush, 50);
    }
  }
}
async function btPull() {
  if (btPull.busy && Date.now() - btPull.busy < 9000) {
    btPull.again = true;
    return;
  } // 받는 중에 또 바뀌었으면 끝나고 한 번 더(버리면 멈춘 숫자로 굳음)
  if (!btCan()) return;
  if (BTS.dirty || (BT.start && !BTS.at)) {
    if (!BTS.dirty) {
      BTS = { ...BTS, dirty: true };
      LS.set('jia_bf_sv', BTS);
    }
    return btPush();
  } // 못 올린 것이 있으면 그것부터
  const run = (btPull.busy = Date.now());
  try {
    const snap = JSON.stringify(btState()),
      baby = S.babyId;
    const { data, error } = await btWait(DB.rpc.feedTimerGet({ p_baby: baby }));
    if (error || !data) return;
    if (JSON.stringify(btState()) !== snap || S.babyId !== baby || BTS.dirty) return; // 받아오는 사이에 눌렀으면 그쪽이 맞음
    if ((data.at || 0) >= (BTS.at || 0)) btAdopt(data); // 같은 시각이라도 이 폰 것과 다르면 서버 것으로
  } catch (_) {
  } finally {
    if (btPull.busy === run) btPull.busy = 0;
    if (btPull.again) {
      btPull.again = false;
      setTimeout(btPull, 60);
    }
  }
}
// 수유·하루 탭을 보는 동안은 신호를 놓쳐도 10초 안에 맞춰짐
function btWatch() {
  if (document.hidden || !['feed', 'today'].includes(S.tab)) return;
  btPull();
}
// (← 08-today.js)
async function loadGrowth() {
  const { data } = await byBaby(DB.babyGrowth.select());
  S.growth = data || [];
  renderGrowth();
}
// (← 08-today.js)
function tempBand(t) {
  if (t >= 80) return { i: '🌋', t: '활활 타올라요', c: '#FF3D3D' };
  if (t >= 65) return { i: '🔥', t: '뜨거워요', c: '#FF5A2E' };
  if (t >= 50) return { i: '💗', t: '후끈해요', c: '#FF5FA2' };
  if (t >= 40) return { i: '🙂', t: '따뜻해요', c: '#FF9F40' };
  if (t >= 33) return { i: '😊', t: '포근해요', c: '#30C39E' }; // 기본 36.5°
  if (t >= 20) return { i: '🌤️', t: '미지근해요', c: '#F2C14E' };
  if (t >= 1) return { i: '❄️', t: '쌀쌀해요', c: '#5AA9FF' };
  return { i: '🧊', t: '차가워요', c: '#7FB5FF' };
}
// (← 08-today.js)
// 자는 중: 이 아기의 수면 타이머(엄마·아빠는 서버 기록과 늘 맞춰짐). 다른 가족은 오늘 기록에 끝나지 않은 잠이 있을 때만. 지난 날짜를 보고 있을 때의 기록은 세지 않음
function sleepingNow() {
  if (SL.start && (!SL.baby || SL.baby === S.babyId)) return true;
  if (isParent() || S.logDate !== dkey(new Date())) return false;
  return (S.logs || []).some(
    l => l.kind === 'sleep' && !l.ended_at && Date.now() - new Date(l.started_at) < 864e5 && Date.now() - new Date(l.started_at) > -3e5,
  );
}
function petState() {
  if (BT.side) return 'eating';
  if (sleepingNow()) return 'sleeping';
  const last = lastFeed();
  if (!last) return 'none';
  const r = (Date.now() - new Date(last.started_at)) / 6e4 / intervalMin();
  return r < 0.35 ? 'full' : r < 0.8 ? 'ok' : r < 1 ? 'peckish' : 'hungry';
}
// (← 09-calendar.js)
/* 캘린더 (일정·할 일·건강 기록) */
function toLocalInput(t) {
  const d = _k(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
// (← 09-calendar.js)
// 비어 있거나 말이 안 되는 날짜(예: 20262년)인지 — 저장 전에 확인
const okDate = d => {
  const y = d && +d ? d.getFullYear() : 0;
  return y >= 1950 && y <= 2100;
};
function fromLocalInput(v) {
  return new Date((String(v).length <= 16 ? v + ':00' : v) + '+09:00');
} // datetime-local(사용자가 KST로 입력) → 시각
// (← 09-calendar.js)
async function loadEvents() {
  const { data } = await DB.babyEvents.select();
  S.events = devFilterEvents(data);
  renderCalTab();
}
// (← 09-calendar.js)
function devFilterEvents(rows) {
  return !S.dev || isGod()
    ? rows || []
    : (rows || []).filter(e => (e.vis_chon ?? 99) >= 0 && S.dev.chon <= (e.vis_chon ?? 99) && devSideOK(e.vis_side));
}
