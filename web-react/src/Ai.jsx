import { useLayoutEffect, useState } from 'react';
import { useActions } from './actions.js';
import { chatBottom } from './chatShared.jsx';

// 지아 AI(육아 비서) 방. 일반 대화방과 다르게 AI의 말은 말풍선 없이 글과 카드로 보여줌.
// 무엇을 보여줄지(숫자·글)는 앱(host/12-ai.js)이 계산해서 넘기고, 여기서는 그리기만 함.

/* ----- 캐릭터 얼굴 (앱의 아기 얼굴 그대로) ----- */
export function AiFace({ src, size, boy }) {
  return <span className={'ai-ring' + (boy ? ' boy' : '')} style={size ? { width: size, height: size } : undefined}><img src={src} alt="" /></span>;
}

const Kpis = ({ rows }) => rows && rows.length ? <div className="ai-kpi">{rows.map((k, i) => <div key={i}><small>{k.l}</small><b>{k.v}</b>{k.d ? <i className={k.up ? 'up' : k.up === false ? 'down' : ''}>{k.d}</i> : null}</div>)}</div> : null;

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
      {d.note ? <p className="ai-note">{d.note}</p> : null}
      {d.go ? <div className="ai-btns"><button type="button" className="ai-btn" data-ai="go" onClick={() => act.go(d.go)}>{d.goText || '자세히 보기'}</button></div> : null}
    </div>);
  return <div className="ai-say">{it.body}</div>;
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
      {model.busy ? <div className="ai-say muted" id="aiBusy">확인하고 있어요…</div> : null}
      <div className="ai-chips" id="aiChips">{model.chips.map(c => <button key={c.k} type="button" className="ai-chip" data-ai={c.k} disabled={model.busy} onClick={() => act.chip(c)}>{c.t}</button>)}</div>
    </div>
  );
}

/* ----- ⓘ 설정: 먼저 말 걸기 · 아침 브리핑 시각 · 신청 기한 알림 · 밤에는 조용히 ----- */
const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
export function AiSettings({ m }) {
  const act = useActions();
  const [p, setP] = useState(m.prefs), [busy, setBusy] = useState(false);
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
        {Row({ k: 'due', ic: '📌', t: '신청 기한 알림', d: '부모급여·아동수당처럼 기한이 있는 신청을 알려드려요.' })}
        {Row({ k: 'quiet', ic: '🌙', t: '밤에는 조용히', d: '오후 10시부터 오전 8시까지는 휴대폰을 울리지 않아요.', off: !p.talk })}
      </div>
      <p className="muted" style={{ margin: '12px 2px 0', lineHeight: 1.5 }}>엄마·아빠가 각자 설정해요. 이 대화는 나만 볼 수 있어요.</p>
    </>
  );
}
