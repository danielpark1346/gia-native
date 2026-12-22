import { useState, useRef } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';
import { PersonRow } from './Sheets.jsx';

// 채팅 쪽 바텀시트: 새 메시지·단체방, 대화상대 초대, 투표 만들기, 투표한 사람

const Close = () => { const act = useActions(); return <button data-close="" onClick={() => act.close()}>✕</button>; };
const EMPTY_PICK = <p className="muted">추가할 수 있는 가족이 없어요. 설정 → 가족 초대에서 먼저 초대해 주세요.</p>;

/* 가족 고르기 목록 (체크박스). people: [{ phone, uid, url, name, sub, online }] */
function PickList({ id, people, sel, setSel, q = '' }) {
  return (
    <div className="picks" id={id}>
      {people.map(p => {
        const text = p.name + p.sub + (p.online ? ' · 접속 중' : '');
        return (
          <label key={p.phone} className={'pick' + (q && !text.includes(q) ? ' hidden' : '')}>
            <input type="checkbox" value={p.phone} checked={sel.includes(p.phone)} onChange={e => setSel(e.target.checked ? [...sel, p.phone] : sel.filter(x => x !== p.phone))} />
            <Avatar uid={p.uid} url={p.url} name={p.av || p.name} cls="av-m" />
            <span><b>{p.name}</b><small>{p.sub}{p.online ? <> · <span className="onl">접속 중</span></> : null}</small></span><i className="ck" />
          </label>
        );
      })}
    </div>
  );
}

export function NewChat({ m }) {
  const act = useActions();
  const [sel, setSel] = useState(m.people.filter(p => m.pre.includes(p.phone)).map(p => p.phone));
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const n = sel.length;
  const go = async () => { if (!n) return; setBusy(true); const ok = await act.go(people().map(p => p.phone), name.trim()); if (!ok) setBusy(false); };
  const people = () => m.people.filter(p => sel.includes(p.phone));   // 목록 순서대로
  const hasOut = people().some(p => p.out), needName = hasOut && !name.trim();   // 다른 스페이스 사람이 있으면 방 이름 필수
  return (
    <>
      <div className="sheet-h"><h3>{m.pre.length ? '단체방 만들기' : '새 메시지'}</h3><Close /></div>
      {m.pre.length ? <p className="muted" style={{ margin: '0 0 6px' }}>1:1 대화는 그대로 두고, 같이 대화할 사람을 더 골라 새 단체방을 만들어요.</p> : null}
      <input id="ncSearch" placeholder="이름 검색" style={{ margin: '6px 0 10px' }} value={q} onChange={e => setQ(e.target.value)} />
      {m.people.length ? <PickList id="ncList" people={m.people} sel={sel} setSel={setSel} q={q.trim()} /> : <div className="picks" id="ncList">{EMPTY_PICK}</div>}
      <div id="ncNameBox" className={n < 2 && !hasOut ? 'hidden' : ''}><label>{hasOut ? '대화방 이름' : '단체방 이름 (선택)'}</label><input id="ncName" maxLength={30} placeholder={hasOut ? '예: 조리원 동기' : '예: 외가 식구들'} value={name} onChange={e => setName(e.target.value)} /></div>
      <button className="primary" id="ncGo" disabled={!n || busy || needName} style={{ marginTop: 14 }} onClick={go}>{!n ? '대화 상대를 골라주세요' : needName ? '대화방 이름을 적어주세요' : n === 1 && !hasOut ? '채팅하기' : `단체방 만들기 (나 포함 ${n + 1}명)`}</button>
      {(m.left || []).map(x => <button className="left-link" key={x.fam + x.room} data-left={x.room} onClick={() => act.rejoin(x)}>{x.name} 다시 들어가기</button>)}
    </>
  );
}

/* 대화상대 초대: m.mode = 'room' | 'family' */
export function RoomInvite({ m }) {
  const act = useActions();
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const go = async () => { if (!sel.length) return; setBusy(true); const ok = await act.go(m.people.filter(p => sel.includes(p.phone)).map(p => p.phone)); if (!ok) setBusy(false); };
  if (m.mode === 'family') return (
    <>
      <div className="sheet-h"><h3>가족 대화방 초대</h3><Close /></div>
      {m.people.length ? <>
        <p className="muted" style={{ margin: '0 0 8px' }}>내보냈던 가족을 다시 초대해요. 새로 가입한 가족은 자동으로 들어와요.</p>
        <PickList id="raList" people={m.people} sel={sel} setSel={setSel} />
        <button className="primary" id="raGo" style={{ marginTop: 14 }} onClick={go}>초대하기</button>
      </> : <p className="muted">가족 모두가 이미 대화방에 있어요. 새 가족은 설정 → 가족 초대에서 초대하면 자동으로 들어와요.</p>}
    </>
  );
  return (
    <>
      <div className="sheet-h"><h3>대화상대 초대</h3><Close /></div>
      <p className="muted" style={{ margin: '0 0 8px' }}>{m.roomName}에 초대할 가족을 골라주세요.</p>
      {m.people.length ? <PickList id="raList" people={m.people} sel={sel} setSel={setSel} /> : <div className="picks" id="raList">{EMPTY_PICK}</div>}
      <button className="primary" id="raGo" disabled={!sel.length || busy} style={{ marginTop: 14 }} onClick={go}>{sel.length ? `${sel.length}명 초대하기` : '초대할 사람을 골라주세요'}</button>
    </>
  );
}

/* 채팅 투표 만들기 */
export function PollCompose() {
  const act = useActions();
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState([{ k: 1, v: '' }, { k: 2, v: '' }]);
  const [multi, setMulti] = useState(false);
  const [busy, setBusy] = useState(false);
  const nk = useRef(3);
  const filled = opts.map(o => o.v.trim()).filter(Boolean);
  const ready = !!q.trim() && filled.length >= 2;
  const send = async () => {
    if (!ready) return act.toast('질문과 항목 2개 이상을 입력해주세요');
    setBusy(true);
    const ok = await act.send({ q: q.trim(), multi, options: filled.map((t, i) => ({ id: 'o' + i, text: t })) });
    if (!ok) setBusy(false);
  };
  return (
    <>
      <div className="sheet-h"><h3>📊 투표 만들기</h3><Close /></div>
      <div className="pollbox">
        <input id="cpQ" maxLength={120} placeholder="질문 (예: 주말에 뭐 할까요?)" style={{ marginBottom: 6 }} value={q} onChange={e => setQ(e.target.value)} />
        <div id="cpOpts">{opts.map((o, i) => (
          <div key={o.k} className="poll-opt">
            <input maxLength={60} placeholder={'항목 ' + (i + 1)} value={o.v} onChange={e => setOpts(opts.map(x => x === o ? { ...x, v: e.target.value } : x))} />
            {opts.length > 2 ? <button type="button" className="poll-x" onClick={() => setOpts(opts.filter(x => x !== o))}>✕</button> : null}
          </div>))}</div>
        <button type="button" id="cpAdd" className="poll-add" onClick={() => { if (opts.length >= 6) return act.toast('항목은 최대 6개예요'); setOpts([...opts, { k: nk.current++, v: '' }]); }}>+ 항목 추가</button>
        <label className="pollrow" style={{ marginTop: 8 }}><span>복수 선택 허용</span><input type="checkbox" id="cpMulti" className="sw" checked={multi} onChange={e => setMulti(e.target.checked)} /></label>
      </div>
      <button id="cpGo" className="btn-primary" style={{ width: '100%', marginTop: 12 }} disabled={!ready || busy} onClick={send}>투표 보내기</button>
    </>
  );
}

/* 투표한 사람 (게시물 투표·채팅 투표 공용) */
export function PollVoters({ m }) {
  return (
    <>
      <div className="sheet-h"><h3>📊 {m.q}</h3><Close /></div>
      {m.opts.map((o, i) => (
        <div key={i} className="pv-opt"><div className="pv-opt-h"><b>{o.text}</b><small>{o.people.length}명</small></div>
          {o.people.length ? o.people.map(p => <PersonRow key={p.uid} p={p}>🗳️</PersonRow>) : <p className="muted" style={{ padding: '4px 2px 8px' }}>아직 없어요</p>}
        </div>))}
    </>
  );
}
