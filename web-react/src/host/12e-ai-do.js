/* 나모 일정·기록·설정 실행 */
// ----- 이어지는 대화: 바로 앞에서 무슨 얘기를 했는지 (30분 안, 마지막 답) -----
function aiCtx() {
  for (let i = AI.msgs.length - 1, n = 0; i >= 0 && n < 3; i--) {
    const m = AI.msgs[i];
    if (m.role !== 'ai') continue;
    n++;
    if (Date.now() - m.at > 30 * 6e4) return null;
    if (m.data && m.data.ctx) return m.data.ctx;
    if (m.data && m.data.ev && m.data.evAsk) return null;
  }
  return null;
}
const aiPend = () => {
  const l = AI.msgs.filter(m => m.role === 'ai').slice(-1)[0];
  return l && l.data && l.data.ev && l.data.evAsk && Date.now() - l.at < 30 * 6e4 ? l : null;
};
async function aiFollow(text) {
  const p = aiPend(),
    c0 = aiCtx();
  if (p || (c0 && c0.k === 'ev')) await TAB.load('cal');
  if (p) {
    const c = GiaReact.patchEvent(p.data.ev, text); // 일정을 넣을지 묻는 중에 한 말
    if (c) {
      aiEvClose(p, c.yes || c.no ? null : 'moved');
      if (c.no) {
        aiEvClose(p, 'no');
        return { body: '알겠어요. 넣지 않았어요.' };
      }
      if (c.yes) {
        if (!p.data.ev.need) return aiEvSave(p);
        p.data = { ...p.data, evAsk: true };
        return aiEvCard(p.data.ev);
      }
      return aiEvCard({ ...p.data.ev, ...c });
    }
  }
  const ctx = aiCtx();
  if (!ctx) return null;
  if (ctx.k === 'ev' && ctx.id && /바꿔|바꾸|변경|옮겨|미뤄|당겨|수정|말고|아니/.test(text)) {
    const e = await aiEvGet(ctx.id),
      c = e && GiaReact.patchEvent(aiEvOf(e), text);
    if (c && !c.yes && !c.no) return aiEvCard({ ...aiEvOf(e), op: 'move', ...c });
  }
  if (ctx.k === 'ev' && ctx.id && /^(?:그거|그\s*일정|방금\s*(?:거|일정)|아까\s*(?:거|일정))?\s*(?:지워|삭제|취소)/.test(text)) {
    const e = await aiEvGet(ctx.id);
    if (e) return aiEvCard({ ...aiEvOf(e), op: 'del' });
  }
  const hosp = ctx.k === 'hosp',
    rg = hosp ? await aiRegions() : null,
    f = GiaReact.followUp(text, ctx, { regions: rg, mine: AI.prefs && AI.prefs.sido });
  if (!f) return null;
  if (hosp) {
    if (f.region && f.region.many) return { body: `${f.region.many.slice(0, 5).join(', ')} 중에 어디예요?`, data: { ctx } };
    AI.doing = AI_DOING.hosp;
    aiDraw();
    if (f.more) return { body: '찾은 곳은 위 카드의 "더 보기"에 모두 있어요. 다른 동네를 말해 주시면 거기도 찾아볼게요.', data: { ctx } };
    return aiAsk('hosp', { region: f.region || ctx.region, day: f.region ? ctx.day : f.day || (f.when ? dkey(new Date(f.when.from)) : ctx.day) });
  }
  if (f.more) return null;
  if (ctx.k === 'find') return aiFind(ctx.what, text, { when: f.when, day: f.day });
  if (ctx.k === 'stat' && f.when && ['feed', 'sleep', 'diaper'].includes(ctx.what)) return aiAsk(ctx.what, { when: f.when });
  return null;
}
// ----- 말로 캘린더에 넣기: 알아들은 것을 카드로 보여주고, 한 번 확인받고 저장 -----
const aiEvOf = e => ({
  id: e.id,
  title: e.title,
  day: evDay(e),
  time: e.all_day ? null : toLocalInput(e.starts_at).slice(11, 16),
  allDay: !!e.all_day,
  kind: e.kind,
  old: `${fmtDate(evDay(e))}${e.all_day ? '' : ' ' + fmtTime(e.starts_at)}`,
});
async function aiEvGet(id) {
  if (!evById(id)) await loadEvents();
  return evById(id) || null;
}
const aiEvWhen = e => {
  const d = Math.round((parseKey(e.day) - parseKey(dkey(new Date()))) / 864e5),
    near = d === 0 ? '오늘, ' : d === 1 ? '내일, ' : d === 2 ? '모레, ' : '';
  return `${near}${fmtDate(e.day)} ${e.allDay || !e.time ? '종일' : fmtTime(fromLocalInput(`${e.day}T${e.time}`).toISOString())}`;
};
// 알림을 언제 보낼지: 보통 1시간 전(종일은 전날 오전 9시). 그때가 이미 지났으면 그 시각(종일은 당일 오전 9시)에
const aiEvRemind = e => {
  if (e.me) return 0;
  const m = e.allDay || !e.time ? 1440 : 60,
    at = fromLocalInput(`${e.day}T${e.time || '09:00'}`).getTime();
  return at - m * 6e4 < Date.now() ? 0 : m;
};
function aiEvCard(e) {
  const x = {
      op: e.op || 'add',
      id: e.id || null,
      title: e.title || '',
      day: e.day || null,
      time: e.time || null,
      allDay: !e.time,
      kind: e.kind || 'etc',
      old: e.old || null,
      ...(e.me ? { me: true } : {}),
    },
    D = (b, more) => ({ kind: 'stat', body: b, data: { intro: true, ev: { ...x, ...(more || {}) }, evAsk: true } });
  if (x.op === 'add' && !x.title) return { ...D('무슨 일정이에요? "소아과"처럼 말해 주세요.', { need: 'title' }), kind: 'text' };
  if (!x.day) return { ...D(`${x.title ? `"${x.title}" ` : ''}언제로 넣을까요? "금요일 3시"처럼 말해 주세요.`, { need: 'day' }), kind: 'text' };
  if (x.op === 'add' && x.day < dkey(new Date()))
    return { ...D('지난 날짜예요. 날짜를 다시 말해 주세요.', { need: 'day', day: null }), kind: 'text' };
  const r = D(
    x.op === 'del'
      ? `${x.title} 일정을 지울까요?`
      : x.op === 'move'
        ? `${x.title} 일정을 바꿀까요?`
        : x.me
          ? `${x.title}, 알려드릴까요?`
          : `${x.title} 일정을 넣을까요?`,
  );
  r.data.title = `📅 ${r.body}`;
  r.data.kpis = [aiKpi(`${aiEvIcon(x.kind)} ${x.title}`, aiEvWhen(x), x.op === 'move' && x.old ? `원래 ${x.old}` : '', null)];
  r.data.note = x.me
    ? '그 시각쯤(5분 안팎) 나에게만 알려드려요. 엄마·아빠 캘린더에 보여요.'
    : x.op === 'add'
      ? `가족 모두에게 보이고, ${remindLabel(aiEvRemind(x), x.allDay)}에 알려드려요.`
      : '';
  return r;
}
function aiEvClose(m, how) {
  m.data = { ...m.data, evAsk: false, ...(how ? { evDone: how } : {}) };
  if (typeof m.id === 'number')
    DB.rpc.aiMark({ p_id: m.id, p_patch: { evAsk: false, ...(how ? { evDone: how } : {}) } }).then(
      () => {},
      () => {},
    );
}
async function aiEvSave(m) {
  const e = m.data.ev,
    at = e.day ? fromLocalInput(`${e.day}T${e.time || '09:00'}`) : null,
    fail = { body: '캘린더에 저장하지 못했어요. 잠시 뒤에 다시 말해 주세요.' };
  AI.doing = '캘린더에 적는 중';
  aiDraw();
  if (e.op !== 'add') {
    const old = await aiEvGet(e.id);
    if (!old) return { body: '그 일정을 찾지 못했어요. 이미 지워졌을 수 있어요.' };
    if (!canEditEv(old)) return { body: '이 일정은 만든 사람만 바꿀 수 있어요.' };
    if (e.op === 'del') {
      const { error } = await DB.babyEvents.deleteById(e.id);
      if (error) return fail;
      aiEvClose(m, 'yes');
      loadEvents();
      return { body: `${e.title} 일정을 지웠어요.`, data: { intro: true } };
    }
    const { error } = await DB.babyEvents.updateById({ title: e.title, starts_at: at.toISOString(), all_day: !!e.allDay }, e.id);
    if (error) return fail;
    aiEvClose(m, 'yes');
    loadEvents();
    const back = { title: old.title, starts_at: old.starts_at, all_day: old.all_day };
    return {
      kind: 'rec',
      body: `${e.title} 일정을 바꿨어요`,
      data: { intro: true, icon: '📅', sub: aiEvWhen(e), ctx: { k: 'ev', id: e.id } },
      undo: async () => {
        const r = await DB.babyEvents.updateById(back, e.id);
        if (r.error) throw r.error;
        loadEvents();
      },
    };
  }
  const id = uuid4(),
    row = {
      id,
      title: e.title,
      kind: e.kind || 'etc',
      starts_at: at.toISOString(),
      all_day: !!e.allDay,
      remind_min: aiEvRemind(e),
      notify_scope: e.me ? 'me' : 'all',
      notify_chon: null,
      notify_phones: [],
      vis_chon: e.me ? 0 : 99,
      vis_side: null,
      memo: '',
    };
  const { error } = await DB.babyEvents.insert(row);
  if (error) return fail;
  aiEvClose(m, 'yes');
  loadEvents();
  return {
    kind: 'rec',
    body: e.me ? `${e.title}, 때맞춰 알려드릴게요` : `${e.title} 일정을 넣었어요`,
    data: { intro: true, icon: '📅', sub: aiEvWhen(e), ctx: { k: 'ev', id } },
    undo: async () => {
      const r = await DB.babyEvents.deleteById(id);
      if (r.error) throw r.error;
      loadEvents();
    },
  };
}
async function aiEvPick(id, how) {
  // 카드의 단추: 넣기 · 고치기 · 취소
  const m = AI.msgs.find(x => x.id === id);
  if (!m || !m.data || !m.data.evAsk || AI.busy) return;
  const e = m.data.ev;
  await TAB.load('cal');
  if (how === 'no') {
    aiEvClose(m, 'no');
    return aiDraw();
  }
  if (how === 'edit') {
    aiEvClose(m, 'form');
    aiDraw();
    if (e.op === 'add')
      return openEventFormR({
        e: { title: e.title },
        editing: false,
        day: e.day,
        time: e.time || '10:00',
        allDay: !e.time,
        kind: e.kind,
        rmin: e.time ? 60 : 1440,
      });
    const old = await aiEvGet(e.id);
    return old && openEventForm({ ev: old });
  }
  AI.busy = true;
  aiDraw(true);
  let r;
  try {
    r = await aiEvSave(m);
  } catch (_) {
    r = { body: '캘린더에 저장하지 못했어요. 잠시 뒤에 다시 말해 주세요.' };
  }
  AI.busy = false;
  AI.doing = '';
  const out = aiAdd({ role: 'ai', ...r });
  aiDraw(true);
  aiStore([out]);
}
async function aiEvent(text, given) {
  const p = given || GiaReact.parseEvent(text);
  if (!p) return null;
  await TAB.load('cal');
  if (p.op === 'add') return aiEvCard(p);
  await loadEvents();
  const t0 = dkey(new Date()),
    nz = x => String(x || '').replace(/\s+/g, ''),
    all = (S.events || []).filter(e => e.kind !== 'todo' && evDay(e) >= t0 && !e.done).sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1)); // 바꾸거나 지울 일정 찾기
  const ctx = aiCtx();
  let hit = p.title ? all.filter(e => nz(e.title).includes(nz(p.title)) || nz(p.title).includes(nz(e.title))) : [];
  if (!p.title && ctx && ctx.k === 'ev') hit = all.filter(e => e.id === ctx.id);
  const same = p.day ? (hit.length ? hit : p.title ? [] : all).filter(e => evDay(e) === p.day) : [];
  if (same.length) hit = same;
  if (!hit.length) return { body: `${p.title ? `"${p.title}" ` : ''}일정을 캘린더에서 찾지 못했어요. 일정 이름을 다시 말해 주세요.` };
  const exact = hit.filter(e => nz(e.title) === nz(p.title));
  if (exact.length) hit = exact;
  if (hit.length > 1 && p.op === 'del')
    return {
      kind: 'stat',
      body: '어느 일정을 지울까요?',
      data: {
        intro: true,
        title: '📅 어느 일정을 지울까요?',
        asks: hit.slice(0, 4).map(e => ({ k: 'e:del:' + e.id, t: `${e.title} · ${aiEvOf(e).old}` })),
      },
    };
  const e = aiEvOf(hit[0]);
  if (p.op === 'del') return aiEvCard({ ...e, op: 'del' });
  const day = p.day && !same.length ? p.day : e.day;
  if (!p.time && day === e.day)
    return {
      kind: 'text',
      body: `${e.title} 일정(${e.old})을 언제로 바꿀까요?`,
      data: { intro: true, ev: { ...e, op: 'move', need: 'day' }, evAsk: true },
    };
  return aiEvCard({ ...e, op: 'move', day, ...(p.time ? { time: p.time } : {}) });
}
// 말을 이해하는 차례: ① 급한 말 ② 앞말에 이어진 짧은 말 ③ 문장 전체가 뻔한 물음·기록·일정이면 앱이 바로 ④ 그 밖에는 모두 AI가 문장 전체를 읽고 할 일을 정함(aiBrain)
// AI를 쓸 수 없을 때(동의 안 함·횟수를 다 씀·인터넷 끊김)만 예전처럼 낱말로 짐작함(aiGuess)
async function aiAnswer(raw) {
  const text = GiaReact.fixTypo(raw),
    Bn = GiaReact.brain; // "일정잇니"도 "일정 있니"로 읽음
  if (AI_CRISIS.test(text)) return { body: AI_CRISIS_TEXT };
  if (AI_URGENT.test(text)) return { body: AI_URGENT_TEXT };
  const fu = await aiFollow(text);
  if (fu) return fu;
  const gr = S.fam.baby_birth && GiaReact.growAsk(text);
  if (gr) {
    const a = await aiGrow(gr);
    if (a) return a;
  }
  const names = [aiBaby().name, S.fam.baby_name, S.fam.baby_first, ...Object.values(S.members || {}).map(m => m && m.nickname)].filter(Boolean),
    f = GiaReact.findIntent(text);
  if (f && Bn.covered(f, text, names)) return aiTag(await aiFind(f, text), f);
  const q = f ? null : aiIntent(text);
  if (q && Bn.covered(q, text, names))
    return aiTag(await aiAsk(q, q === 'hosp' ? { day: (GiaReact.dayOf(text) || {}).day } : { when: GiaReact.whenOf(text) }), q);
  if (aiBaby().born && GiaReact.isRec(text) && Bn.oneRecord(text) && Bn.plainRecord(text, names)) {
    const r = voiceParse(text);
    if (r.items.length && !r.fails.length && r.src === 'rule') return aiRecAsk(r, text) || aiRecord(text);
  }
  {
    const y = Bn.calAsk(text);
    if (y) return aiAsk('cal', { year: y });
  }
  if (Bn.bookAsk(text)) return aiAsk('book', { text });
  const p = GiaReact.parseEvent(text);
  if (Bn.oneEvent(p, text)) {
    const ev = await aiEvent(text, p);
    if (ev) return ev;
  }
  return (await aiBrain(text)) || aiGuess(text);
}
// '뒤집기 언제 해?'(보통 언제) · '언제 뒤집었지?'(우리 아기 기록): 앱에 적어 둔 공식 자료와 '처음' 기록으로 바로 대답
async function aiGrow(g) {
  const data = { intro: true, go: 'grow', goText: '이맘때 이야기 더 보기' };
  if (g.k === 'see') return { body: GiaReact.SEE_TEXT + ' (출처: 미국소아과학회, CDC)', data };
  if (g.k === 'feed') return { body: GiaReact.FEED_TEXT + ' (출처: 미국소아과학회)', data: { ...data, play: 'feed' } };
  if (g.k === 'now') {
    try {
      await Promise.all([TAB.load('today'), TAB.load('cal')]);
      if (!S.events || !S.events.length) await loadEvents();
      if (S.health == null) await loadHealth();
      const t = dkey(new Date()),
        i = growInfo(t),
        s = GiaReact.namoSay({ days: ageDays(t), today: t, done: firstsDone(), ...i }, i.label);
      if (!s) return null;
      const lx = await nowLive(),
        lv = lx && GiaReact.liveNow(lx, Date.now());
      const body = [
        lv && `⏱️ ${lv.say}${lv.today ? '\n' + lv.today : ''}`,
        s.now && `🌱 ${s.now}`,
        s.soon && `👶 곧 만나요 (${s.soon.when})\n${s.soon.rows.join('\n')}`,
        s.must && `📌 꼭 챙겨 주세요: ${s.must.s}`,
        s.today && `💡 ${s.today}`,
      ];
      return { body: body.filter(Boolean).join('\n\n'), data: { ...data, go: 'now', goText: '지금 알아둘 것 모두 보기' } };
    } catch (_) {
      return null;
    }
  }
  const x = GiaReact.FIRSTS.find(f => f.k === g.k);
  let had = null;
  try {
    await Promise.all([TAB.load('today'), TAB.load('cal')]);
    if (!S.events || !S.events.length) await loadEvents();
    had = firstsDone()[g.k];
  } catch (_) {}
  if (had) return { body: `${x.did}은 ${had.label.replace(/ · (.*)$/, ' ($1)')}이에요. 💗`, data };
  if (g.past) return { body: `아직 ‘${x.did}’을 남긴 기록이 없어요. 아래에서 날짜를 남길 수 있어요.`, data };
  return { body: `${GiaReact.monthText(x.m)}이면 많은 아기가 ${x.t.replace(/ \(.*\)$/, '')}. 아기마다 속도는 달라요. (출처: CDC)`, data };
}
const aiTag = (r, k) => (r && r.data && !r.data.ctx && !r.data.card && r.kind !== 'text' ? { ...r, data: { ...r.data, card: k } } : r); // 다음 대화에서 '무엇을 보여 줬는지' 알 수 있게
function aiRecAsk(r, text) {
  if (!r.confirm) return null;
  const whens = [...new Set(r.items.map(it => it.when))];
  return {
    kind: 'rec',
    body: `${r.items.map(it => `${it.icon} ${it.label}`).join(', ')}${whens.length === 1 ? ' · ' + whens[0] : ''} — 기록할까요?`,
    data: { ask: true, why: r.why || '', text },
  };
}
// ----- 두뇌: AI가 문장 전체를 읽고 '할 말'과 '할 일'을 정하면, 할 일은 앱이 함. 가족 자료의 내용은 AI에게 보내지 않음 -----
async function aiBrain(text) {
  AI.why = null;
  if (!AI.consent) {
    try {
      const r = await DB.rpc.aiConsent();
      if (r.data) AI.consent = r.data;
    } catch (_) {}
  }
  if (!AI.consent || !AI.consent.chat) return null;
  AI.doing = '곰곰이 생각하는 중';
  aiDraw();
  // 접종·검진 얘기를 하던 중이면, 캘린더에 보이는 예정일과 완료 표시를 함께 알려 줌(자료 읽기에 동의한 사람만. 서버가 한 번 더 확인)
  let vx = '';
  const near = [text, ...AI.msgs.slice(-7).map(m => `${m.body || ''} ${(m.data && m.data.title) || ''}`)].join(' ');
  if (AI.consent.data && aiBaby().born && /접종|검진|주사|백신|예방|BCG|RSV|간염|캘린더/i.test(near))
    try {
      await TAB.load('cal');
      vx = await aiVaxPlan();
    } catch (_) {}
  let d = null;
  try {
    const r = await DB.rpc.giaAi({ text, baby: aiBaby().id, v: 2, src: 1, ...(vx ? { vx } : {}) });
    d = r.error ? null : r.data;
  } catch (_) {}
  if (!d || d.off) {
    AI.why = d || { off: 'error' };
    if (d && d.off === 'consent') AI.consent = { ...AI.consent, chat: false };
    return null;
  }
  const out = [],
    say = String(d.text || '')
      .trim()
      .slice(0, 1000),
    acts = Array.isArray(d.acts) ? d.acts : [];
  const from = (Array.isArray(d.src) ? d.src : [])
    .filter(x => x && /^https?:\/\//.test(x.u || ''))
    .slice(0, 3)
    .map(x => ({ t: String(x.t || '').slice(0, 30), u: String(x.u).slice(0, 600) }));
  if (say)
    out.push({
      body: say,
      ...(d.fixed
        ? {}
        : {
            data: {
              ai: true,
              ...(from.length ? { from } : {}),
              ...(AI_HEALTH.test(text + say) ||
              /접종|백신|검진|소아과/.test(text + say) ||
              /아기|애기|신생아|수유|분유|모유|젖|먹여|먹이|재우|재워|이유식|트림|딸꾹|목욕|개월|기저귀|울어/.test(text)
                ? {}
                : { chat: true }),
            },
          }),
    });
  for (const a of acts) {
    let r = null;
    try {
      r = await aiDo(a, acts.length === 1 ? text : '', text);
    } catch (e) {
      console.warn('ai act', e);
      r = { body: '잠깐 문제가 생겨서 하지 못한 것이 있어요. 다시 말해 주세요.' };
    }
    if (r) out.push(...[].concat(r));
  }
  return out.length ? out : null;
}
async function aiDo(a, solo, all) {
  const s = k => String(a[k] || '').trim(),
    when = s('when'),
    Bn = GiaReact.brain,
    iso = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null),
    hm = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
  const rg0 =
    iso(s('from')) && iso(s('to')) && s('from') <= s('to')
      ? { from: parseKey(s('from')).getTime(), to: parseKey(s('to')).getTime() + 864e5, label: when || '그때', past: true }
      : null;
  if (a.do === 'ask_data') {
    // 내용을 읽고 생각해야 하는 물음인데, 아직 내용 읽기에 동의하지 않음
    const k = { 일정: 'f:event', 키몸무게: 'f:growth', 사진수: 'f:photo' }[a.what] || 'week',
      r = k === 'week' ? await aiAsk('week') : await aiFind(k.slice(2), solo || '');
    return [
      {
        body: '일정과 기록 내용은 제가 읽지 않도록 되어 있어서, 견줘 보는 대신 자료를 가져왔어요. 나모 설정(ⓘ)에서 "일정·기록 읽고 답하기"를 켜면 읽고 답해 드려요.',
        data: { intro: true },
      },
      r,
    ];
  }
  if (a.do === 'make_album' && a.kind === '달력') return aiAsk('cal', { year: +a.year || Bn.calAsk(all + ' 달력 만들어') });
  if (a.do === 'make_album') return aiAsk('book', { text: when || solo, range: rg0 });
  if (a.do === 'show') {
    const k = Bn.SHOWS[a.what];
    if (!k) return null;
    if (k === 'digest') return { digest: true };
    if (k === 'hosp') {
      const rg = s('region') ? GiaReact.regionOf(s('region'), await aiRegions(), AI.prefs && AI.prefs.sido, true) : null,
        day = when && !/지금|오늘|현재/.test(when) ? (GiaReact.dayOf(when) || {}).day : null;
      AI.doing = AI_DOING.hosp;
      aiDraw();
      if (s('region') && !rg) return { body: '어느 구(시·군)인지 알려주시면 찾아볼게요. 예: "송파구"', data: { ctx: { k: 'hosp' } } };
      if (rg && rg.many) return { body: `${rg.many.slice(0, 5).join(', ')} 중에 어디예요?`, data: { ctx: { k: 'hosp' } } };
      return aiAsk('hosp', { region: rg, day });
    }
    if (k.startsWith('f:'))
      return aiTag(
        await aiFind(
          k.slice(2),
          `${when || solo} ${s('who')}`,
          /photo|taken/.test(k) ? { who: s('who').replace(/\s+/g, ''), range: GiaReact.whenOf(when || solo) ? null : rg0 } : {},
        ),
        k.slice(2),
      );
    AI.doing = AI_DOING[k] || '';
    aiDraw();
    return aiTag(await aiAsk(k, { when: GiaReact.whenOf(when || solo) }), k);
  }
  if (a.do === 'record') {
    if (GiaReact.voice.isFeel(all)) return null; // 마음을 말한 것은 AI가 기록하자고 해도 기록하지 않음
    if (!aiBaby().born) return { body: '아기가 태어나면 기록을 남길 수 있어요.' };
    {
      const p = [...AI.msgs].reverse().find(x => x.role === 'ai'),
        l = Array.isArray(a.sentences) ? a.sentences : [],
        r1 = l.length === 1 && voiceParse(String(l[0])),
        it = r1 && r1.items[0]; // "아니 90이야": 방금 남긴 기록을 되돌리고 고친 값으로 다시 남김
      if (
        it &&
        !r1.fails.length &&
        p &&
        p.kind === 'rec' &&
        p.data &&
        !p.data.ask &&
        !p.data.undone &&
        p.data.icon === it.icon &&
        AI.undo[p.id] &&
        /^\s*(?:아니|아냐|아 참|잘못|정정|틀렸)|말고|(?:으로|로)\s*(?:고쳐|바꿔|수정)/.test(all)
      )
        await aiUndo(p.id);
    }
    const out = [];
    for (const x of (Array.isArray(a.sentences) ? a.sentences : [])
      .map(x => String(x || '').trim())
      .filter(Boolean)
      .slice(0, 5)) {
      const r = voiceParse(x),
        kept = GiaReact.voice.numbersKept(all, [x]);
      if (r.items.length && !r.fails.length && !kept) {
        r.confirm = true;
        r.why = r.why || '제가 알아들은 것이 맞는지 봐 주세요.';
      }
      out.push(
        r.fails.length || !r.items.length
          ? { body: r.fails[0] || '무엇을 기록할지 조금만 더 자세히 말해 주세요.' }
          : aiRecAsk(r, x) || (await aiRecord(x)),
      );
    }
    return out;
  }
  if (a.do === 'calendar_add') {
    await TAB.load('cal');
    const af = Bn.afterOf(when),
      m = af || GiaReact.momentOf(when),
      e = {
        op: 'add',
        title: s('title').slice(0, 60),
        day: m.day || (when ? iso(s('date')) : null),
        time: m.time || (/\d|시|정오|자정/.test(when) || GiaReact.momentOf(all).time ? hm(s('time')) : null),
        kind: GiaReact.evKind(s('title')),
      };
    if (e.time && !e.day) e.day = dkey(new Date(Date.now() + (fromLocalInput(`${dkey(new Date())}T${e.time}`) <= new Date() ? 864e5 : 0)));
    if (a.reminder === true) {
      e.me = true;
      if (!e.time && e.day) {
        if (e.day > dkey(new Date())) e.time = '09:00';
        else return { body: '몇 시에 알려드릴까요?', data: { intro: true, ev: { ...e, need: 'time' }, evAsk: true } };
      }
    }
    return aiEvCard(e);
  }
  if (a.do === 'calendar_change') {
    await TAB.load('cal');
    const p = aiPend(),
      m = GiaReact.momentOf(when),
      del = a.op === '지우기',
      at = {
        ...(m.day || iso(s('date')) ? { day: m.day || iso(s('date')) } : {}),
        ...(m.time || hm(s('time')) ? { time: m.time || hm(s('time')) } : {}),
      };
    const nz = x => String(x || '').replace(/\s+/g, ''),
      pt = p && nz(p.data.ev.title),
      tt = nz(s('title'));
    if (p && p.data.ev.op === 'add' && (!tt || pt.includes(tt) || tt.includes(pt))) {
      aiEvClose(p, del ? 'no' : 'moved');
      return del ? { body: '알겠어요. 넣지 않았어요.' } : aiEvCard({ ...p.data.ev, ...at });
    }
    return aiEvent(all, { op: del ? 'del' : 'move', title: s('title'), day: at.day || null, time: at.time || null });
  }
  if (a.do === 'open') {
    const t = { 앨범: 'album', 캘린더: 'cal', 기록: 'today', 수유: 'feed' }[a.screen];
    setTimeout(() => (t ? setTab(t) : aiSettings()), 900);
    return {
      body: `${a.screen === '나모설정' ? '설정을' : a.screen === '앨범' ? '앨범을' : a.screen === '캘린더' ? '캘린더를' : a.screen + ' 화면을'} 열게요.`,
      data: { intro: true, card: 'open' },
    };
  }
  return null;
}
// AI가 답하지 못할 때(횟수를 다 씀·꺼 둠·인터넷 끊김) 마음을 말한 것에는 이렇게라도 답함
const AI_GLAD = /좋[아다네았]|행복|뿌듯|재[밌미]|신기|귀[여엽]|예[쁘뻐]|사랑|고[마맙]|다행/,
  AI_BODY = /(?:젖|가슴|유두|허리|손목|어깨|무릎|엉덩이|회음|수술\s*자리|몸).{0,12}(?:아[프파픈팠]|쓰[라려]|찢어|부었|붓|뭉)|젖몸살|유선염/;
function aiHeart(text) {
  if (!GiaReact.voice.isFeel(text)) return null;
  if (AI_BODY.test(text))
    return {
      body: '에고, 많이 아프시겠어요. 참고 버티는 게 당연한 건 아니에요.\n가슴이 빨갛게 붓거나 열이 나면, 또는 며칠째 아프면 산부인과에 꼭 가 보세요.',
    };
  if (AI_HEALTH.test(text)) return null;
  const l = AI_GLAD.test(text)
    ? [
        '그 마음이 저한테까지 전해져요. 오늘 하루에 이런 순간이 있어서 참 좋네요.',
        '듣기만 해도 웃음이 나요. 이런 순간은 사진으로 한 장 남겨 두셔도 좋겠어요.',
      ]
    : [
        '정말 힘드셨겠어요. 밤낮없이 하고 계시니 지치는 게 당연해요.\n지금 아기가 괜찮으면 5분이라도 누워 계세요. 다른 건 조금 미뤄도 돼요.',
        '에고, 고생 많으셨어요. 힘들다고 느끼는 건 못해서가 아니라 그만큼 애쓰고 있어서예요.\n오늘은 가족에게 한 번만 맡기고 쉬어 보세요.',
      ];
  return { body: l[text.length % l.length] };
}
async function aiGuess(text) {
  const heart = aiHeart(text);
  if (heart) return heart;
  const ev = await aiEvent(text);
  if (ev) return ev; // 일정 넣기·바꾸기·지우기
  const f = GiaReact.findIntent(text);
  if (f) return aiFind(f, text); // 우리 앱 자료를 묻는 말
  const q = aiIntent(text);
  if (q === 'hosp') {
    const rg = GiaReact.regionOf(text, await aiRegions(), AI.prefs && AI.prefs.sido, true),
      d = GiaReact.dayOf(text);
    if (rg && rg.many) return { body: `${rg.many.slice(0, 5).join(', ')} 중에 어디예요?`, data: { ctx: { k: 'hosp' } } };
    return aiAsk('hosp', { region: rg, day: d && d.day });
  }
  if (q) return aiAsk(q, { when: GiaReact.whenOf(text) });
  if (aiQuestion(text) || !aiBaby().born || !GiaReact.isRec(text) || !GiaReact.brain.oneRecord(text)) return aiFree(text); // 질문과 그냥 하는 말은 기록으로 읽지 않고 바로 대화로
  let r = await voiceParse(text);
  const ok = x => x && x.items && x.items.length && !(x.fails && x.fails.length);
  if (!ok(r) && r && r.aiOk) {
    try {
      if (await voiceFinal(text)) r = await voiceParse(text);
    } catch (_) {}
  } // 규칙이 못 읽은 말: '말로 기록'과 같은 2단계
  if (ok(r)) {
    const label = r.items.map(it => `${it.icon} ${it.label}`).join(', '),
      whens = [...new Set(r.items.map(it => it.when))];
    if (r.confirm)
      return {
        kind: 'rec',
        body: `${label}${whens.length === 1 ? ' · ' + whens[0] : ''} — 기록할까요?`,
        data: { ask: true, why: r.why || '', text },
      };
    return aiRecord(text);
  }
  const fail = r && r.fails && r.fails[0],
    code = fail ? GiaReact.voice.failCode(fail) : 'what';
  if (fail && code !== 'what' && !AI_HEALTH.test(text)) return { body: fail }; // 기록하려던 말인데 빠진 것이 있음 → 되물음
  return aiFree(text);
}
// AI에게 물어보지 못했을 때의 안내. 동의하지 않았으면 먼저 물어봄
const AI_HEALTH_TEXT =
  '아기 건강에 대한 진단이나 약 용량은 제가 알려드릴 수 없어요. 걱정되면 소아과에 문의하시고, 숨쉬기 힘들어하거나 축 처지는 등 급한 상황이면 바로 119에 전화하세요. 생후 3개월이 안 된 아기가 38도 이상이면 바로 진료를 받아야 해요.';
const aiOffNote = text => ({
  kind: 'stat',
  body: '나모 이용 동의가 꺼져 있어요',
  data: {
    title: '💬 자유로운 대화는 꺼져 있어요',
    note:
      (AI_HEALTH.test(text) ? AI_HEALTH_TEXT + '\n\n' : '') +
      '기록하기와 사진·일정 찾기는 그대로 할 수 있어요. 무엇이든 물어보고 싶으시면 나모 설정에서 켜 주세요.',
    go: 'aiset',
    goText: '설정에서 켜기',
  },
});
async function aiFree(text) {
  if (!AI.consent) {
    try {
      const r = await DB.rpc.aiConsent();
      if (r.data) AI.consent = r.data;
    } catch (_) {}
  }
  if (!AI.consent) return { body: AI_HEALTH.test(text) ? AI_HEALTH_TEXT : '인터넷 연결을 확인하고 다시 물어봐 주세요.' };
  if (!AI.consent.chat) return aiOffNote(text);
  const d = AI.why; // aiBrain 이 답하지 못한 까닭
  if (AI_HEALTH.test(text)) return { body: AI_HEALTH_TEXT };
  const why = d && d.off;
  return {
    body:
      why === 'daily'
        ? `오늘은 자유 질문을 ${d.max || 30}번 모두 썼어요. 내일 다시 물어봐 주세요. 기록과 아래 버튼은 계속 쓸 수 있어요.`
        : why === 'busy' || why === 'off' || why === 'nokey'
          ? '지금은 자유 질문을 잠시 쉬고 있어요. 기록과 아래 버튼은 계속 쓸 수 있어요.'
          : why === 'refusal'
            ? '이 질문에는 답하기 어려워요. 다른 말로 물어봐 주세요.'
            : why === 'short'
              ? '조금만 더 자세히 말해 주세요.'
              : '답을 받아오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.',
  };
}
async function aiDataSet(on) {
  // [선택] 일정·기록 내용을 읽고 답하기
  try {
    const { data, error } = await DB.rpc.aiConsentData({ p_on: !!on });
    if (error || !data) {
      toast('저장하지 못했어요');
      return null;
    }
    AI.consent = data;
    return data;
  } catch (_) {
    toast('저장하지 못했어요');
    return null;
  }
}
async function aiPhotosSet(on) {
  // [선택] 앨범에 넣을 예쁜 사진을 AI가 고르기
  try {
    const { data, error } = await DB.rpc.aiConsentPhotos({ p_on: !!on });
    if (error || !data) {
      toast('저장하지 못했어요');
      return null;
    }
    AI.consent = data;
    return data;
  } catch (_) {
    toast('저장하지 못했어요');
    return null;
  }
}
async function aiConsentSet(on) {
  // 켜기/끄기 (설정과 방에서 같이 씀)
  try {
    const { data, error } = await DB.rpc.aiConsent({ p_on: !!on });
    if (error || !data) {
      toast('저장하지 못했어요');
      return null;
    }
    AI.consent = data;
    return data;
  } catch (_) {
    toast('저장하지 못했어요');
    return null;
  }
}
async function aiConsentPick(id, yes) {
  const m = AI.msgs.find(x => x.id === id);
  if (!m || !m.data || !m.data.consent || AI.busy || aiConsentPick.busy) return;
  aiConsentPick.busy = true;
  const r = m.data.cpic ? await aiPhotosSet(yes) : m.data.cdata ? await aiDataSet(yes) : await aiConsentSet(yes);
  aiConsentPick.busy = false;
  if (!r) return;
  const text = m.data.text,
    patch = { consent: false, picked: yes ? 'y' : 'n' };
  m.data = { ...m.data, ...patch };
  if (typeof id === 'number')
    DB.rpc.aiMark({ p_id: id, p_patch: patch }).then(
      () => {},
      () => {},
    );
  if (m.data.cpic) {
    AI.busy = true;
    aiDraw(true);
    let x;
    try {
      x = await aiMakeBook(m.data.span);
    } catch (e) {
      console.warn('book', e);
      x = { body: '앨범을 만들다가 멈췄어요. 다시 한 번 말해 주세요.' };
    }
    return aiPut(x);
  }
  if (!yes) return aiDraw();
  AI.busy = true;
  aiDraw(true);
  let reply;
  try {
    reply = (m.data.cdata ? await aiBrain(GiaReact.fixTypo(text)) : null) || (await aiAnswer(text));
  } catch (_) {
    reply = { body: '답을 받아오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
  }
  await aiPut(reply);
}
async function aiRecord(text) {
  AI.doing = '기록하는 중';
  aiDraw();
  const r = await voiceSave(text, { card: true });
  if (typeof r === 'string') return { body: r };
  if (!r || !r.ok) return { body: '기록하지 못했어요. 다시 말해 주세요.' };
  return { kind: 'rec', body: `${r.label} 기록했어요`, data: { icon: r.icon, sub: r.sub }, undo: r.undo };
}
function aiVoiceDone(text, r) {
  // 마이크(말로 기록 창)로 남긴 것도 방에 카드로
  const mine = aiAdd({ role: 'me', body: String(text || '').slice(0, 300) });
  const out = aiAdd({ role: 'ai', kind: 'rec', body: `${r.label} 기록했어요`, data: { icon: r.icon, sub: r.sub }, undo: r.undo });
  aiDraw(true);
  aiStore([mine, out]);
}
async function aiUndo(id) {
  const fn = AI.undo[id],
    m = AI.msgs.find(x => x.id === id);
  if (!fn || !m || aiUndo.busy) return;
  aiUndo.busy = true;
  try {
    await fn();
    delete AI.undo[id];
    m.data = { ...(m.data || {}), undone: true };
    if (typeof id === 'number')
      DB.rpc.aiMark({ p_id: id, p_patch: { undone: true } }).then(
        () => {},
        () => {},
      );
  } catch (e) {
    toast('되돌리지 못했어요: ' + ((e && e.message) || e));
  }
  aiUndo.busy = false;
  aiDraw();
}
async function aiConfirm(id, yes) {
  const m = AI.msgs.find(x => x.id === id);
  if (!m || !m.data || !m.data.ask || AI.busy) return;
  const text = m.data.text;
  m.data = { ...m.data, ask: false, ...(yes ? {} : { cancel: true }) };
  if (typeof id === 'number')
    DB.rpc.aiMark({ p_id: id, p_patch: { ask: false, ...(yes ? {} : { cancel: true }) } }).then(
      () => {},
      () => {},
    );
  if (!yes) return aiDraw();
  m.body = m.body.replace(/ — 기록할까요\?$/, '');
  m.data.sub = '확인하고 기록해요';
  AI.busy = true;
  aiDraw(true);
  let reply;
  try {
    reply = await aiRecord(text);
  } catch (e) {
    reply = { body: '기록하지 못했어요. 다시 말해 주세요.' };
  }
  AI.busy = false;
  AI.msgs = AI.msgs.filter(x => x !== m); // 물어본 카드는 결과 카드로 바뀜
  if (typeof id === 'number')
    DB.rpc.aiMark({ p_id: id, p_patch: { ask: false, cancel: false, done: true } }).then(
      () => {},
      () => {},
    );
  const out = aiAdd({ role: 'ai', ...reply });
  aiDraw(true);
  aiStore([out]);
}
// 접종·검진 '받았어요': 캘린더에 완료로 남기고, 그 카드에도 표시
async function aiVaxMark(id, key) {
  const m = AI.msgs.find(x => x.id === id);
  if (!m || aiVaxMark.busy) return;
  aiVaxMark.busy = true;
  try {
    const err = await aiVaxDone(key);
    if (err) {
      toast('남기지 못했어요: ' + err);
      return;
    }
    const done = [...new Set([...((m.data && m.data.vaxDone) || []), key])];
    m.data = { ...(m.data || {}), vaxDone: done };
    if (typeof id === 'number')
      DB.rpc.aiMark({ p_id: id, p_patch: { vaxDone: done } }).then(
        () => {},
        () => {},
      );
    toast('캘린더에 완료로 남겼어요');
    aiDraw();
  } catch (e) {
    toast('남기지 못했어요');
  } finally {
    aiVaxMark.busy = false;
  }
}
async function aiDueOff() {
  if (!(await ask('신청 기한 알림을 끌까요?\n나모 설정에서 다시 켤 수 있어요.', { ok: '알림 끄기', no: '그대로 두기' }))) return;
  const p = await aiPrefsSave({ due: false });
  if (p) toast('신청 기한 알림을 껐어요');
  aiDraw();
}
