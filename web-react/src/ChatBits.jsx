import { useActions } from './actions.js';
import { profProps } from './profile.js';
import { RoomAvatar } from './chatShared.jsx';
import { Icon } from './Icon.jsx';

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
          {' '}{m.hasX ? <button type="button" className={m.filter === 'xspace' ? 'on' : ''} data-if="xspace" onClick={() => act.filter('xspace')}>외부채팅</button> : null}
        </span>
        <button className="icon ch-new desk-only" id="chNew" title="새 대화" onClick={() => act.newChat()}><Icon svg={m.newSvg} /></button></div>
      <div className="ppl" id="ppl">{m.ppl.map(p => (
        <span key={p.uid} className={p.on ? 'on' : ''} title={p.chon} {...profProps(p.uid)} style={{ cursor: 'pointer' }}>{p.url ? <img className="av-xs" src={p.url} alt="" /> : null}{p.nick}</span>))}</div>
    </>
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
export function StickerPanel({ m }) {
  const act = useActions();
  return <>{m.ids.map(id => <button key={id} type="button" data-s={id} onClick={() => act.pick(id)}><img src={`stickers/${id}.webp`} alt={'스티커 ' + id} loading="lazy" /></button>)}</>;
}
