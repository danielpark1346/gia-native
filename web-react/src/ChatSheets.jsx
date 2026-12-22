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
      <div className="sheet-h"><h3>{m.title || '가족 대화방 초대'}</h3><Close /></div>
      {m.people.length ? <>
        <p className="muted" style={{ margin: '0 0 8px' }}>나갔거나 내보낸 가족을 다시 초대해요. 새로 가입한 가족은 자동으로 들어와요.</p>
        <PickList id="raList" people={m.people} sel={sel} setSel={setSel} />
        <button className="primary" id="raGo" style={{ marginTop: 14 }} onClick={go}>초대하기</button>
      </> : <p className="muted">모두 이미 대화방에 있어요. 새 가족은 설정 → 가족 초대에서 초대하면 자동으로 들어와요.</p>}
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

/* ----- 우리 가족 스티커 묶음 만들기·고치기 ----- */
export function StickerPack({ m }) {
  const act = useActions();
  const [name, setName] = useState(m.name || ''), [items, setItems] = useState(m.items || []), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const pick = async e => {
    const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return;
    const room = m.max - items.length; setErr(fs.length > room ? `한 묶음에 ${m.max}개까지 넣을 수 있어요. 뒤의 ${fs.length - room}개는 빠졌어요.` : '');
    setBusy('사진 준비하는 중…'); const add = await act.prep(fs.slice(0, Math.max(0, room))); setBusy('');
    if (add.bad) setErr(`열 수 없는 파일 ${add.bad}개는 빼고 넣었어요.`);
    setItems(x => [...x, ...add.list]);
  };
  const save = async () => {
    if (!items.length) return setErr('스티커로 쓸 그림을 골라주세요');
    setErr(''); setBusy('올리는 중…'); const e = await act.save(name.trim() || '우리 스티커', items, t => setBusy(t)); setBusy(''); if (e) setErr(e);
  };
  return <>
    <div className="sheet-h"><h3>{m.edit ? '스티커 고치기' : '스티커 추가'}</h3><button data-close="" onClick={() => act.close()}>✕</button></div>
    <p className="muted" style={{ margin: '0 2px 10px' }}>{m.space ? `${m.space}네 가족만 쓸 수 있는 스티커예요. ` : ''}배경이 투명한 정사각형 그림(PNG·WebP)이 가장 예뻐요. 크기는 알아서 맞춰드려요.</p>
    <label>묶음 이름</label><input id="spName" value={name} maxLength={20} placeholder="예: 우리 아기 스티커" onChange={e => setName(e.target.value)} />
    <div className="stkpick" id="spList">
      {items.map(x => <div key={x.id}><img src={x.src} alt="" /><button type="button" aria-label="빼기" onClick={() => setItems(a => a.filter(y => y.id !== x.id))}>✕</button></div>)}
      {items.length < m.max ? <label className="stkpick-add">＋<input id="spFiles" type="file" accept="image/*" multiple hidden onChange={pick} /></label> : null}
    </div>
    <div className="err" id="spErr">{err}</div>
    <button className="primary" id="spSave" disabled={!!busy || !items.length} onClick={save}>{busy || (items.length ? `스티커 ${items.length}개 저장` : '저장')}</button>
    {m.edit ? <button className="ghost" id="spHide" style={{ width: '100%', marginTop: 8 }} disabled={!!busy} onClick={() => act.hide()}>이 묶음 없애기</button> : null}
  </>;
}
