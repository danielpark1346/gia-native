// 채팅 화면 밖(앨범·시트·채팅 줄들)에서도 쓰는 작은 조각. 채팅 화면(Chat.jsx)은 처음 열 때 따로 받음.
import { Avatar } from './Feed.jsx';

/* ----- 방 아바타 ----- */
// 다른 가족 대화방의 그림 (사진 하나 또는 글자)
export function RoomBadge({ b }) {
  return b.img ? (
    <img className="xsp-badge" style={{ objectFit: 'cover' }} src={b.img} alt="" />
  ) : (
    <span className={'xsp-badge' + (b.grp ? ' grp' : '')} style={b.grp ? { fontSize: 'calc(22px*var(--fz,1))' } : undefined}>
      {b.text}
    </span>
  );
}
export function RoomAvatar({ a }) {
  if (a.dm)
    return (
      <span className="av-w">
        {a.dm.uid ? <Avatar uid={a.dm.uid} url={a.dm.url} name={a.dm.name} cls={a.dm.cls || 'av-m'} /> : null}
        {a.dm.online ? <i className="ondot" /> : null}
      </span>
    );
  return (
    <span className={'av-g ' + (a.big ? '' : 'sm')}>
      {a.people.length ? (
        a.people.map(p => <Avatar key={p.uid} uid={p.uid} url={p.url} name={p.name} cls="av-s" />)
      ) : (
        <span className="av-s emoji">👨‍👩‍👧</span>
      )}
      {a.extra > 0 ? <span className="av-s more">+{a.extra}</span> : null}
    </span>
  );
}

// 채팅 맨 아래로
export function chatBottom() {
  const c = document.getElementById('chat');
  if (!c) return;
  const go = () => {
    c.scrollTop = c.scrollHeight;
  };
  requestAnimationFrame(go);
  setTimeout(go, 60);
  setTimeout(go, 180);
}
