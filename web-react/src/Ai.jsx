import { useLayoutEffect, useEffect, useState } from 'react';
import { useActions } from './actions.js';
import { chatBottom } from './chatShared.jsx';

// 지아 AI(육아 비서) 방. 일반 대화방과 다르게 AI의 말은 말풍선 없이 글과 카드로 보여줌.
// 무엇을 보여줄지(숫자·글)는 앱(host/12-ai.js)이 계산해서 넘기고, 여기서는 그리기만 함.

/* ----- 캐릭터 얼굴 (앱의 아기 얼굴 그대로) ----- */
export function AiFace({ src, size, boy }) {
  return <span className={'ai-ring' + (boy ? ' boy' : '')} style={size ? { width: size, height: size } : undefined}><img src={src} alt="" /></span>;
}

const Kpis = ({ rows }) => rows && rows.length ? <div className="ai-kpi">{rows.map((k, i) => <div key={i}><small>{k.l}</small><b>{k.v}</b>{k.d ? <i className={k.up ? 'up' : k.up === false ? 'down' : ''}>{k.d}</i> : null}</div>)}</div> : null;

/* ----- 혜택 목록: 이름 · 어디서 주는지 · 자세히(정부 안내 페이지) ----- */
const GRP = ['우리 동네', '시·도', '전국', '공식 안내'];
function GovRows({ rows }) {
  if (!rows || !rows.length) return null;
  let last = null;
  return <div className="ai-gov">{rows.map((r, i) => { const hd = r.h != null ? r.h : GRP[r.g] || '', head = hd && hd !== last; last = hd; return (
    <div key={i}>{head ? <small className="ai-gh">{hd}</small> : null}
      {r.u ? <a className="ai-gr" href={r.u} target="_blank" rel="noopener"><span><b>{r.t}</b><small>{r.s}</small></span><i>›</i></a> : <div className="ai-gr"><span><b>{r.t}</b><small>{r.s}</small></span></div>}</div>); })}</div>;
}

/* ----- 사는 곳(시·도 → 시·군·구)과 태어난 해 고르기 ----- */
export function GovForm({ p, load, onSave, onSkip, busy }) {
  const [reg, setReg] = useState(null), [sido, setSido] = useState(p.sido || ''), [sgg, setSgg] = useState(p.sgg || ''), [year, setYear] = useState(p.birth_year ? String(p.birth_year) : '');
  const [wed, setWed] = useState(p.married === true ? 'y' : p.married === false ? 'n' : ''), [wedYear, setWedYear] = useState(p.married_year ? String(p.married_year) : ''), [spouse, setSpouse] = useState(p.spouse_year ? String(p.spouse_year) : '');
  useEffect(() => { let on = true; Promise.resolve(load()).then(r => { if (on) setReg(r || { sido: [], sgg: [] }); }); return () => { on = false; }; }, []);
  if (!reg) return <p className="ai-note">지역 목록을 불러오는 중…</p>;
  if (!reg.sido.length) return <p className="ai-note">지역 목록을 아직 준비하고 있어요. 준비되면 여기서 고를 수 있어요.</p>;
  const sggs = reg.sgg.filter(x => !sido || x.sido === sido || !x.sido), now = new Date().getFullYear(), years = [], wyears = []; for (let y = now - 16; y >= now - 60; y--) years.push(y); for (let y = now; y >= now - 40; y--) wyears.push(y);
  return (
    <div className="ai-form">
      <label><span>시·도</span><select id="govSido" value={sido} onChange={e => { setSido(e.target.value); setSgg(''); }}><option value="">고르기</option>{reg.sido.map(x => <option key={x} value={x}>{x}</option>)}</select></label>
      <label><span>시·군·구</span><select id="govSgg" value={sgg} disabled={!sido} onChange={e => setSgg(e.target.value)}><option value="">고르기</option>{sggs.map(x => <option key={x.org} value={x.org}>{x.sido && x.org.startsWith(x.sido) ? x.org.slice(x.sido.length).trim() || x.org : x.org}</option>)}</select></label>
      <label><span>내 태어난 해 <i>(선택)</i></span><select id="govYear" value={year} onChange={e => setYear(e.target.value)}><option value="">알리지 않음</option>{years.map(y => <option key={y} value={y}>{y}년</option>)}</select></label>
      <label><span>배우자 태어난 해 <i>(선택)</i></span><select id="govSpouse" value={spouse} onChange={e => setSpouse(e.target.value)}><option value="">알리지 않음</option>{years.map(y => <option key={y} value={y}>{y}년</option>)}</select></label>
      <label><span>혼인신고 <i>(선택)</i></span><select id="govWed" value={wed} onChange={e => setWed(e.target.value)}><option value="">알리지 않음</option><option value="y">했어요</option><option value="n">아직 안 했어요</option></select></label>
      {wed === 'y' ? <label><span>혼인신고한 해</span><select id="govWedYear" value={wedYear} onChange={e => setWedYear(e.target.value)}><option value="">알리지 않음</option>{wyears.map(y => <option key={y} value={y}>{y}년</option>)}</select></label> : null}
      <div className="ai-btns">
        <button type="button" className="ai-btn on" id="govSave" disabled={busy} onClick={() => onSave({ sido: sido || null, sgg: sgg || null, birth_year: year ? +year : null, spouse_year: spouse ? +spouse : null, married: wed === 'y' ? true : wed === 'n' ? false : null, married_year: wed === 'y' && wedYear ? +wedYear : null })}>저장하고 혜택 보기</button>
        {onSkip ? <button type="button" className="ai-btn" id="govSkip" disabled={busy} onClick={() => onSkip()}>나중에</button> : null}
      </div>
    </div>);
}

/* ----- AI가 보낸 것 하나 ----- */
function AiCard({ it }) {
  const act = useActions();
  const d = it.data || {};
  if (it.kind === 'brief') return (
    <>
      <div className="ai-say">{it.hello}{it.sub ? <><br /><em>{it.sub}</em></> : null}</div>
      {(it.cards || []).map((c, i) => (
        <div className="ai-card" key={i}>
          <b className="ai-ct">{c.title}</b>
          {c.note ? <p className="ai-note">{c.note}</p> : <Kpis rows={c.kpis} />}
        </div>))}
      {it.vax ? <div className="ai-card" id="aiVax"><b className="ai-ct">💉 접종·검진</b>
        {it.vax.map(v => <div key={v.key} className="ai-vx"><span><b>{v.t}</b><small>{v.when}</small></span>
          {v.done ? <i className="ai-vd">완료로 남겼어요</i> : <span className="ai-btns" style={{ marginTop: 6 }}>
            <button type="button" className="ai-btn on" data-vx={v.key} onClick={() => act.vaxDone(it.id, v.key)}>받았어요</button>
            <button type="button" className="ai-btn" data-vxadd={v.key} onClick={() => act.vaxAdd(v.key)}>캘린더에 넣기</button></span>}</div>)}
        <p className="ai-note">표준 일정으로 계산했어요. 실제 날짜는 병원과 상의해 주세요.</p></div> : null}
      {it.gov ? <div className="ai-card"><b className="ai-ct">🎁 새로 올라온 혜택</b><GovRows rows={it.gov} /><p className="ai-note">대상인지는 각 안내에서 확인해 주세요.</p></div> : null}
      {it.home ? <div className="ai-card" id="aiHome"><b className="ai-ct">🏢 새로 올라온 청약 공고</b><GovRows rows={it.home} /><p className="ai-note">자격과 일정은 공고문에서 꼭 확인해 주세요.</p></div> : null}
      {it.due ? <button type="button" className="ai-chip due" data-ai="due" onClick={() => act.ask('due')}>📌 {it.due}</button> : null}
    </>);
  if (it.kind === 'due') return (
    <div className="ai-card">
      <b className="ai-ct">📌 {it.title}</b>
      <p className="ai-note">{it.body}</p>
      <div className="ai-btns">
        <a className="ai-btn on" href={it.link} target="_blank" rel="noopener">복지로에서 확인</a>
        {it.canOff ? <button type="button" className="ai-btn" data-ai="dueoff" onClick={() => act.dueOff()}>이미 신청했어요</button> : null}
      </div>
    </div>);
  if (it.kind === 'rec') {
    if (d.ask) return (
      <div className="ai-card">
        <b className="ai-ct">{it.body}</b>
        {d.why ? <p className="ai-note">{d.why}</p> : null}
        <div className="ai-btns">
          <button type="button" className="ai-btn on" data-ai="yes" onClick={() => act.confirm(it.id, true)}>기록하기</button>
          <button type="button" className="ai-btn" data-ai="no" onClick={() => act.confirm(it.id, false)}>취소</button>
        </div>
      </div>);
    return (
      <div className={'ai-card ai-rec' + (d.undone || d.cancel ? ' off' : '')}>
        <span className="ai-ri">{d.cancel ? '✕' : d.undone ? '↩' : '✓'}</span>
        <span className="ai-rt"><b>{d.undone ? '되돌렸어요' : d.cancel ? '기록하지 않았어요' : it.body}</b>{it.sub && !d.undone && !d.cancel ? <small>{it.sub}</small> : null}</span>
        {it.canUndo ? <button type="button" className="ai-undo" data-ai="undo" onClick={() => act.undo(it.id)}>되돌리기</button> : null}
      </div>);
  }
  if (it.kind === 'stat') return (
    <div className="ai-card">
      <b className="ai-ct">{d.title || it.body}</b>
      <Kpis rows={d.kpis} />
      <GovRows rows={it.rows || d.rows} />
      {d.note && !d.picked ? <p className="ai-note" style={{ whiteSpace: 'pre-line' }}>{d.note}</p> : null}
      {d.picked ? <p className="ai-note">{d.picked === 'y' ? '동의했어요. 지아 AI 설정에서 언제든 끌 수 있어요.' : '보내지 않았어요. 마음이 바뀌면 다시 물어봐 주세요.'}</p> : null}
      {d.consent ? <div className="ai-btns"><button type="button" className="ai-btn on" data-ai="cy" onClick={() => act.consent(it.id, true)}>동의하고 물어보기</button><button type="button" className="ai-btn" data-ai="cn" onClick={() => act.consent(it.id, false)}>괜찮아요</button></div> : null}
      {d.go || d.link || d.asks ? <div className="ai-btns">{(d.asks || []).map(a => <button key={a.k} type="button" className="ai-btn" data-ask={a.k} onClick={() => act.chip(a)}>{a.t}</button>)}{d.go ? <button type="button" className="ai-btn" data-ai="go" onClick={() => act.go(d.go)}>{d.goText || '자세히 보기'}</button> : null}
        {d.link && /^https:\/\//.test(d.link.u) ? <a className="ai-btn" href={d.link.u} target="_blank" rel="noopener">{d.link.t}</a> : null}</div> : null}
    </div>);
  return <div className="ai-say" style={{ whiteSpace: 'pre-line' }}>{it.body}{d.ai ? <small className="ai-by">AI가 쓴 답이라 틀릴 수 있어요. 건강 문제는 의사와 상의해 주세요.</small> : null}</div>;
}

export function AiRoom({ model }) {
  const act = useActions();
  useLayoutEffect(() => { chatBottom(); }, [model.rev]);
  if (model.loading) return <div className="empty" style={{ padding: '50px 10px' }}><p className="muted">불러오는 중…</p></div>;
  return (
    <div className={'ai-room' + (model.boy ? ' boy' : '')} id="aiRoom">
      <div className="ai-hello">
        <AiFace src={model.av} size={72} boy={model.boy} />
        <p><b>{model.hello}</b><br />{model.intro}</p>
      </div>
      {model.items.map(it => it.sep ? <div key={it.key} className="dsep">{it.sep}</div>
        : it.role === 'me' ? <div key={it.key} className="ai-me"><span>{it.body}</span></div>
          : <div key={it.key} className="ai-turn" data-aid={it.id}><AiCard it={it} /></div>)}
      {model.govAsk ? (   /* 먼저 물어보기: 사는 곳·태어난 해 → 맞는 혜택을 찾아 줌 */
        <div className="ai-turn" id="govAsk"><div className="ai-say">{model.govAsk.say}</div>
          <div className="ai-card"><b className="ai-ct">🎁 우리 집에 맞는 혜택을 찾아드릴게요</b>
            <p className="ai-note">사는 곳, 부부가 태어난 해, 혼인신고 여부를 알려주시면 해당할 수 있는 정부·지자체 혜택(출산·육아, 신혼·부부)을 골라 보여드리고, 새로 생기면 알려드려요. 아는 것만 골라도 돼요. 이 정보는 혜택을 고르는 데만 쓰고, 설정에서 언제든 바꾸거나 지울 수 있어요.</p>
            <GovForm p={model.govAsk.prefs} load={act.regions} busy={model.busy} onSave={v => act.govSave(v)} onSkip={() => act.govSkip()} /></div></div>) : null}
      {model.busy ? <div className="ai-say muted" id="aiBusy">확인하고 있어요…</div> : null}
      <div className="ai-chips" id="aiChips">{model.chips.map(c => <button key={c.k} type="button" className="ai-chip" data-ai={c.k} disabled={model.busy} onClick={() => act.chip(c)}>{c.t}</button>)}</div>
    </div>
  );
}

/* ----- ⓘ 설정: 먼저 말 걸기 · 아침 브리핑 시각 · 신청 기한 알림 · 밤에는 조용히 ----- */
const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
export function AiSettings({ m }) {
  const act = useActions();
  const [p, setP] = useState(m.prefs), [busy, setBusy] = useState(false), [edit, setEdit] = useState(!!m.edit), [chat, setChat] = useState(!!m.chat);
  const set = async patch => { const was = p; setP({ ...p, ...patch }); setBusy(true); const r = await act.save(patch); setBusy(false); setP(r || was); };
  const Row = ({ k, ic, t, d, off }) => (
    <label className="nrow" key={k} style={off ? { opacity: .5 } : undefined}><span className="nic">{ic}</span><span className="ntx"><b>{t}</b><small>{d}</small></span>
      <input type="checkbox" className="sw" data-k={k} checked={!!p[k]} disabled={busy || !!off} onChange={e => set({ [k]: e.target.checked })} /></label>);
  return (
    <>
      <div className="sheet-h"><h3>지아 AI 설정</h3><button data-close="" onClick={() => act.close()}>✕</button></div>
      <div className="ai-set-top"><AiFace src={m.av} size={72} boy={m.boy} /><b>지아 AI</b><small>{m.name}의 기록을 바탕으로 답해요. 진단이나 약 용량은 알려드리지 않아요.</small></div>
      <div className="nlist">
        {Row({ k: 'talk', ic: '🔔', t: '먼저 말 걸기', d: '끄면 휴대폰이 울리지 않아요. 방에는 그대로 쌓여요.' })}
        {Row({ k: 'brief', ic: '☀️', t: '아침 브리핑', d: '밤사이 기록을 정리해서 알려드려요.' })}
        <label className="nrow" style={p.brief ? undefined : { opacity: .5 }}><span className="nic">⏰</span><span className="ntx"><b>브리핑 시각</b><small>하루에 한 번 보내요.</small></span>
          <input type="time" id="aiTime" className="ai-time" step="600" value={hhmm(p.brief_min)} disabled={busy || !p.brief}
            onChange={e => { const [h, mi] = String(e.target.value || '').split(':').map(Number); if (h >= 0 && mi >= 0) set({ brief_min: h * 60 + mi }); }} /></label>
        {Row({ k: 'due', ic: '📌', t: '혜택·신청 기한 알림', d: '새로 생긴 혜택과 신청 기한을 알려드려요.' })}
        {Row({ k: 'quiet', ic: '🌙', t: '밤에는 조용히', d: '오후 10시부터 오전 8시까지는 휴대폰을 울리지 않아요.', off: !p.talk })}
      </div>
      <div className="nlist" style={{ marginTop: 12 }}>
        <label className="nrow"><span className="nic">💬</span><span className="ntx"><b>자유롭게 묻기 <small>(선택 동의)</small></b><small>앱이 답할 수 없는 질문을 미국의 AI 회사 Anthropic에 보내 답을 받아요. 질문, 최근 대화 몇 줄, 생후 일수, 기록 요약을 보내고 이름과 전화번호는 지워요.</small></span>
          <input type="checkbox" className="sw" id="aiChatSw" checked={chat} disabled={busy} onChange={async e => { const on = e.target.checked; setChat(on); setBusy(true); const r = await act.consent(on); setBusy(false); setChat(r ? !!r.chat : !on); }} /></label>
      </div>
      <div className="ai-card" style={{ marginTop: 12 }}><b className="ai-ct">📍 우리 집 정보</b>
        <p className="ai-note" id="govSum">{[p.sgg || p.sido, p.birth_year ? `나 ${p.birth_year}년생` : '', p.spouse_year ? `배우자 ${p.spouse_year}년생` : '', p.married === true ? `혼인신고${p.married_year ? ' ' + p.married_year + '년' : ' 함'}` : p.married === false ? '혼인신고 전' : ''].filter(Boolean).join(' · ') || '아직 알려주지 않았어요.'} 혜택을 고르는 데만 써요.</p>
        {edit ? <GovForm p={p} load={act.regions} busy={busy} onSave={async v => { await set(v); setEdit(false); }} />
          : <div className="ai-btns"><button type="button" className="ai-btn" id="govEdit" onClick={() => setEdit(true)}>{p.sido ? '바꾸기' : '알려주기'}</button>
            {p.sido || p.birth_year || p.spouse_year || p.married != null ? <button type="button" className="ai-btn" id="govClear" disabled={busy} onClick={() => set({ sido: null, sgg: null, birth_year: null, spouse_year: null, married: null, married_year: null })}>지우기</button> : null}</div>}
      </div>
      <p className="muted" style={{ margin: '12px 2px 0', lineHeight: 1.5 }}>엄마·아빠가 각자 설정해요. 이 대화는 나만 볼 수 있어요.</p>
    </>
  );
}
