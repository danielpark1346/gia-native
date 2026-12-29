import { useState, useRef, useEffect } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';
import { RoomAvatar } from './chatShared.jsx';
import { RoomBadge } from './chatShared.jsx';

// 자주 쓰는 바텀시트: 게시물 메뉴, 좋아요 목록, 메시지 메뉴·수정, 대화방 정보
const Close = ({ label = '✕' }) => {
  const act = useActions();
  return (
    <button data-close="" onClick={() => act.close()}>
      {label}
    </button>
  );
};
export function PersonRow({ p, children, onClick }) {
  const act = useActions();
  return (
    <div
      className="prow"
      data-act="prof"
      data-u={p.uid}
      onClick={e => {
        if (onClick) return onClick(e);
        act.profile(p.uid);
      }}
    >
      <Avatar uid={p.uid} url={p.url} name={p.name} cls="av-m" />
      <b>{p.name}</b>
      <span>{children}</span>
    </div>
  );
}

/* ----- 게시물 ⋯ 메뉴 ----- */
export function PostMenu({ m }) {
  const act = useActions();
  return (
    <div className="amenu">
      {m.mine ? (
        <>
          <button id="pmEdit" onClick={() => act.edit()}>
            ✏️ 게시물 수정
          </button>
          <button id="pmDel" className="danger" onClick={() => act.del()}>
            🗑 게시물 삭제
          </button>
        </>
      ) : (
        <>
          <button id="pmReport" onClick={() => act.report()}>
            🚩 게시물 신고
          </button>
          <button id="pmBlock" className="danger" onClick={() => act.block()}>
            🚫 작성자 차단
          </button>
          {m.mod ? (
            <button id="pmDel" className="danger" onClick={() => act.del()}>
              🗑 게시물 삭제 (관리자)
            </button>
          ) : null}
        </>
      )}
      <Close label="취소" />
    </div>
  );
}

/* ----- 좋아요 누른 사람 ----- */
export function Likers({ m }) {
  return (
    <>
      <div className="sheet-h">
        <h3>❤️ 좋아요 {m.people.length}</h3>
        <Close />
      </div>
      {m.people.length ? (
        m.people.map(p => (
          <PersonRow key={p.uid} p={p}>
            ❤️
          </PersonRow>
        ))
      ) : (
        <p className="muted" style={{ padding: '10px 2px' }}>
          아직 좋아요가 없어요
        </p>
      )}
    </>
  );
}

/* ----- 메시지 길게 누르기 메뉴 ----- */
export function MsgSheet({ m }) {
  const act = useActions();
  const p = m.preview;
  return (
    <>
      <div className="sheet-h">
        <h3>{m.focus === 'rx' ? '반응' : '메시지'}</h3>
        <Close />
      </div>
      <div className={'mprev ' + (m.mine ? 'mine' : '')}>
        {p.kind === 'text' ? (
          <div className="b">{p.body}</div>
        ) : p.kind === 'sticker' ? (
          <div className="b sticker">
            <img src={p.src} alt="" />
          </div>
        ) : p.kind === 'file' ? (
          <div className="b filechip">
            <span className="fi">📄</span>
            <span className="ft">
              <b>{p.name}</b>
              <small>{p.size}</small>
            </span>
          </div>
        ) : (
          <div className="b media" style={{ maxWidth: 160 }}>
            <img src={p.src} alt="" />
          </div>
        )}
        <small>{m.meta}</small>
      </div>
      <div className="rxbar">
        {m.emojis.map(e => (
          <button key={e} data-e={e} className={m.myRx === e ? 'on' : ''} onClick={() => act.react(e)}>
            {e}
          </button>
        ))}
      </div>
      <div className="row mact" style={{ margin: '10px 0 4px' }}>
        <button className="ghost" id="mReply" onClick={() => act.reply()}>
          ↩ 답장
        </button>
        {m.fwd ? (
          <button className="ghost" id="mFwd" onClick={() => act.forward()}>
            ↪ 전달
          </button>
        ) : null}
        {m.text ? (
          <button className="ghost" id="mCopy" onClick={() => act.copy()}>
            복사
          </button>
        ) : null}
        {m.mine && m.text ? (
          <button className="ghost" id="mEdit" onClick={() => act.edit()}>
            수정
          </button>
        ) : null}
        {m.mine ? (
          <button className="ghost danger" id="mDel" onClick={() => act.del()}>
            삭제
          </button>
        ) : null}
      </div>
      {m.saveN ? (
        <button className="ghost" id="mSave" style={{ width: '100%', margin: '0 0 6px' }} onClick={() => act.save()}>
          ⬇ {m.saveN > 1 ? `${m.saveN}장 모두 저장` : '저장'}
        </button>
      ) : null}
      {m.rx.length ? (
        <>
          <div className="slab">반응 {m.rx.length}</div>
          {m.rx.map((r, i) => (
            <PersonRow key={r.uid + i} p={r}>
              {r.emoji}
            </PersonRow>
          ))}
        </>
      ) : null}
      {m.mine ? (
        <>
          <div className="slab">읽음 {m.seen.length}</div>
          {m.seen.length ? (
            m.seen.map(u => (
              <PersonRow key={u.uid} p={u}>
                읽음
              </PersonRow>
            ))
          ) : (
            <p className="muted">아직 아무도 읽지 않았어요</p>
          )}
          {m.unseen.length ? (
            <>
              <div className="slab">안 읽음 {m.unseen.length}</div>
              {m.unseen.map(u => (
                <PersonRow key={u.uid} p={u} />
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}
export function MsgEdit({ m }) {
  const act = useActions(),
    ref = useRef(null);
  const [body, setBody] = useState(m.body);
  useEffect(() => {
    const i = ref.current;
    if (i) {
      i.focus();
      i.setSelectionRange(i.value.length, i.value.length);
    }
  }, []);
  return (
    <>
      <div className="sheet-h">
        <h3>메시지 수정</h3>
        <Close />
      </div>
      <textarea id="meIn" maxLength={10000} ref={ref} value={body} onChange={e => setBody(e.target.value)} />
      <button
        className="primary"
        id="meOk"
        style={{ marginTop: 10 }}
        onClick={() => {
          const b = body.trim();
          if (b) act.save(b);
        }}
      >
        수정 완료
      </button>
    </>
  );
}

/* ----- 대화방 정보 ----- */
export function RoomInfo({ m }) {
  const act = useActions();
  const [name, setName] = useState(m.roomName || '');
  return (
    <>
      <div className="sheet-h">
        <h3>대화방 정보</h3>
        <Close />
      </div>
      <div className="rinfo">
        {m.avatar ? <RoomAvatar a={m.avatar} /> : <RoomBadge b={m.badge} />}
        <div>
          <b>{m.title}</b>
          <small>{m.sub}</small>
        </div>
      </div>
      {m.canName ? (
        <>
          <label>방 이름</label>
          <div className="row">
            <input id="riName" maxLength={30} value={name} placeholder={m.defName} onChange={e => setName(e.target.value)} />
            <button className="ghost" id="riNameOk" style={{ flex: '0 0 auto' }} onClick={() => act.rename(name)}>
              변경
            </button>
          </div>
          {m.preset ? (
            <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', margin: '4px 2px 0' }}>
              엄마·아빠만 바꿀 수 있고, 가족 모두에게 적용돼요. 비우면 기본 이름으로 돌아가요.
            </p>
          ) : null}
        </>
      ) : null}
      {m.members.length ? <div className="slab">참여자 {m.members.length}</div> : null}
      {m.members.map(p => (
        <PersonRow
          key={p.uid}
          p={p}
          onClick={e => {
            if (e.target.closest('[data-kick]')) return;
            if (act.profile) act.profile(p.uid);
          }}
        >
          {p.me ? (
            '나'
          ) : p.online ? (
            <span className="onl" style={{ fontSize: 'calc(12px*var(--fz,1))' }}>
              ●{' '}
            </span>
          ) : null}
          {p.kick ? (
            <button
              className="ghost sm danger"
              data-kick={p.phone}
              onClick={e => {
                e.stopPropagation();
                act.kick(p.phone);
              }}
            >
              내보내기
            </button>
          ) : null}
        </PersonRow>
      ))}
      {m.canAdd ? (
        <button className="ghost" id="riAdd" style={{ width: '100%', marginTop: 8 }} onClick={() => act.add()}>
          ＋ 대화상대 초대
        </button>
      ) : null}
      {m.notes.famOnlyParents ? (
        <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', marginTop: 6 }}>
          가족 대화방 초대·내보내기는 엄마·아빠만 할 수 있어요.
        </p>
      ) : null}
      {m.notes.kickRule ? (
        <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', marginTop: 6 }}>
          내보내기는 방을 만든 사람과 엄마·아빠만 할 수 있어요.
        </p>
      ) : null}
      <div className="slab">관리</div>
      <button className="ghost" id="riClear" style={{ width: '100%' }} onClick={() => act.clear()}>
        대화 기록 지우기 <small className="muted">(내 화면에서만)</small>
      </button>
      {m.canDelete ? (
        <button className="ghost danger" id="riDel" style={{ width: '100%', marginTop: 8 }} onClick={() => act.del()}>
          대화 삭제
        </button>
      ) : null}
      {m.canLeave ? (
        <button className="ghost danger" id="riLeave" style={{ width: '100%', marginTop: 8 }} onClick={() => act.leave()}>
          대화방 나가기
        </button>
      ) : null}
      {m.notes.leaveRejoin ? (
        <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', marginTop: 6 }}>
          나간 뒤에는 방에 있는 가족이 초대해야 다시 들어올 수 있어요.
        </p>
      ) : null}
      {m.notes.parentManage ? (
        <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', marginTop: 6 }}>
          엄마·아빠는 가족 대화방을 관리해요. 위 참여자 옆 <b style={{ color: 'var(--accent2)' }}>내보내기</b>로 가족을 내보낼 수 있어요.
        </p>
      ) : null}
    </>
  );
}
