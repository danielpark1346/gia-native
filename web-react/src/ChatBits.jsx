import { useRef, useEffect } from 'react';
import { useActions } from './actions.js';
import { profProps } from './profile.js';
import { RoomAvatar } from './chatShared.jsx';
import { Icon } from './Icon.jsx';
import { AiFace } from './Ai.jsx';

// 채팅 탭의 작은 조각들: 상단 헤더(받은편지함/대화방), 답장 바, 입력 중 표시, 스티커 패널

/* ----- 채팅 상단 헤더 ----- */
export function ChatHead({ m }) {
  const act = useActions();
  if (m.view === 'inbox') return (
    <>
      <div className="ch-top"><h3>메시지</h3>
        <span className="inbox-tabs" id="inboxTabs">
          <button type="button" className={m.filter === 'all' ? 'on' : ''} data-if="all" onClick={() => act.filter('all')}>전체</button>
          {' '}<button type="button" className={m.filter === 'unread' ? 'on' : ''} data-if="unread" onClick={() => act.filter('unread')}>안읽음{m.unread ? <> <i>{m.unread > 99 ? '99+' : m.unread}</i></> : null}</button>
        </span>
        <button className="icon ch-new desk-only" id="chNew" title="새 대화" onClick={() => act.newChat()}><Icon svg={m.newSvg} /></button></div>
      <div className="ppl" id="ppl">{m.ppl.map(p => (
        <span key={p.uid} className={p.on ? 'on' : ''} title={p.chon} {...profProps(p.uid)} style={{ cursor: 'pointer' }}>{p.url ? <img className="av-xs" src={p.url} alt="" /> : null}{p.nick}</span>))}</div>
    </>
  );
  if (m.view === 'ai') return (
    <div className="ch-top"><button className="ch-back" id="chBack" onClick={() => act.back()}>‹</button>
      <AiFace src={m.ai.av} size={38} boy={m.ai.boy} />
      <div className="ch-tt"><b>지아 AI <i className="ai-tag">AI</i></b><small>{m.ai.sub}</small></div>
      <span className="ch-acts"><button className="icon ch-info" id="aiInfo" title="지아 AI 설정" onClick={() => act.info()}><Icon svg={m.infoSvg} /></button></span></div>
  );
  const r = m.room, prof = r.peerUid ? profProps(r.peerUid) : null;
  const info = () => act.info();
  return (
    <div className="ch-top"><button className="ch-back" id="chBack" onClick={() => act.back()}>‹</button>
      <span {...(prof || { id: 'chInfo2', onClick: info })}><RoomAvatar a={r.av} /></span>
      <div className="ch-tt" {...(prof || { id: 'chInfo3', onClick: info })}><b>{r.name}</b>
        {r.family ? <small id="onTitle">{r.onTitle}</small> : r.dm ? <small>{r.online ? <span className="onl">● 지금 접속 중</span> : '1:1 메시지'}</small> : <small>{r.count}명 · {r.onCount}명 접속 중</small>}</div>
      <span className="ch-acts">{r.canInvite ? <button className="icon ch-info" id="chInv" title="대화상대 초대" onClick={() => act.invite()}><Icon svg={m.invSvg} /></button> : null}
        <button className="icon ch-info" id="chInfo" title="대화방 정보" onClick={info}><Icon svg={m.infoSvg} /></button></span></div>
  );
}

/* ----- 답장 바 ----- */
export function ReplyBar({ m }) {
  const act = useActions();
  return (
    <div className="rb-in"><div className="rb-tx"><b>{m.name}님에게 답장</b><span>{m.text}</span></div>
      <button type="button" id="rbX" aria-label="취소" onClick={() => act.cancel()}>✕</button></div>
  );
}

/* ----- 입력 중 표시 ----- */
export function Typing({ m }) {
  return <><span className="td"><i /><i /><i /></span> {m.names.slice(0, 2).join(', ')}{m.names.length > 2 ? ` 외 ${m.names.length - 2}명` : ''}님이 입력 중</>;
}

/* ----- 스티커 패널 ----- */
export function StickerPanel({ m }) {   // 위: 묶음 고르는 줄 + ＋(추가), 아래: 스티커들
  const act = useActions();
  const cur = m.packs.find(p => p.id === m.cur) || m.packs[0], grid = useRef(null);
  useEffect(() => { if (grid.current) grid.current.scrollTop = 0; }, [cur.id]);
  return <>
    <div className="stkhead">
      <div className="stktabs">{m.packs.map(p => <button key={p.id} type="button" data-pack={p.id} className={p.id === cur.id ? 'on' : undefined} title={p.name} onClick={() => act.stkTab(p.id)}><img src={p.items[0] ? p.items[0].src : ''} alt={p.name} /></button>)}</div>
      {m.canAdd ? <button type="button" className="stkadd" id="stkAdd" title="스티커 추가" aria-label="스티커 추가" onClick={() => act.stkAdd()}>＋</button> : null}
    </div>
    <div className="stkgrid" ref={grid}>
      {cur.items.map((x, i) => <button key={x.id} type="button" data-s={x.id} onClick={() => act.pick(x.id)}><img src={x.src} alt={'스티커 ' + (/^\d+$/.test(x.id) ? x.id : cur.name)} loading={i < 32 ? 'eager' : 'lazy'} decoding="async" /></button>)}
      {cur.canEdit ? <button type="button" className="stkedit" id="stkEdit" onClick={() => act.stkEdit(cur.id)}>'{cur.name}' 스티커 넣고 빼기</button> : null}
    </div>
  </>;
}
