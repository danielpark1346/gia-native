import { useVideoThumb } from './frames.js';
import { useState, useRef, Fragment } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';
import { babyName } from './babyName.js';

// 프로필 바텀시트 (기존 openProfile과 같은 화면·동작)
// 프로필 게시물 칸: 첫 장이 영상이고 썸네일이 없거나 못 불러오면 첫 장면으로
function PostCell({ p }) {
  const act = useActions(),
    ref = useRef(null);
  const thumb = useVideoThumb(p.vsrc || null, p.vsrc ? p.bg || null : null, ref);
  const bg = p.vsrc ? thumb : p.bg;
  return (
    <button
      ref={ref}
      className={'gi ' + (p.text != null ? 'gi-text' : '')}
      data-id={p.id}
      style={bg ? { backgroundImage: `url('${bg}')` } : undefined}
      onClick={() => act.goPost(p.id)}
    >
      {p.text != null ? <span>{p.text}</span> : null}
      {p.video ? <i>▶</i> : p.multi ? <i>❐</i> : null}
      {p.locked ? <i className="lk">🔒</i> : null}
    </button>
  );
}
export function Profile({ m }) {
  const act = useActions();
  const [editBio, setEditBio] = useState(false);
  const [bio, setBio] = useState(m.bio || '');
  return (
    <>
      <div className="sheet-h">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          {m.name}{' '}
          <span className="ctag" style={{ marginLeft: 0 }}>
            {m.parent ? '👑 ' : ''}
            {m.chonName}
          </span>
          {m.online ? <span className="onl">● 접속 중</span> : null}
        </h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      {!m.online && m.lastSeen ? (
        <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', margin: '-2px 2px 9px' }}>
          🕗 {m.lastSeen}
          {m.wilt ? (
            <>
              {' '}
              · <b style={{ color: '#E8893B' }}>요즘 뜸해요</b>
            </>
          ) : null}
        </p>
      ) : null}
      <div className="prof">
        <div className="prof-av">
          <Avatar uid={m.uid} url={m.avUrl} name={m.name} cls="av-xl" imgProps={{ style: { cursor: 'zoom-in' }, onClick: () => act.viewAvatar() }} />
          {m.mine ? (
            <button className="av-edit" id="prPhoto2" onClick={() => act.changePhoto()}>
              📷
            </button>
          ) : null}
        </div>
        <div className="stats">
          <div>
            <b>{m.stats.posts}</b>
            <small>게시물</small>
          </div>
          <div>
            <b>{m.stats.media}</b>
            <small>사진·영상</small>
          </div>
          <div>
            <b>{m.stats.hearts}</b>
            <small>받은 하트</small>
          </div>
        </div>
      </div>
      <button className="temp-card" id="prVhist" style={{ '--gc': m.temp.color }} onClick={() => act.visitHistory()}>
        <div className="tc-top">🌡️ {babyName()} 관심온도</div>
        {m.kings.length ? (
          <div className="tc-kings">
            {m.kings.map(k => (
              <Fragment key={k.cls}>
                {' '}
                <span className={'king ' + k.cls}>
                  {k.icon} {k.label}
                </span>
              </Fragment>
            ))}
          </div>
        ) : null}
        <div className="tc-row">
          <span className="tc-deg">{m.temp.deg}°</span>
          <span className="tc-emo">{m.temp.icon}</span>
          <span className="tc-bn">
            {m.temp.text}
            {m.wilt ? ' 🥀' : ''}
          </span>
        </div>
        <div className="tc-bar">
          <span style={{ width: m.temp.deg + '%' }} />
        </div>
        <div className="tc-gd">활동을 많이 할수록 온도가 뜨거워져요 ›</div>
      </button>
      <p className="bio" id="prBioTxt">
        {editBio ? (
          <>
            <textarea
              id="bioIn"
              maxLength={150}
              placeholder="예: 외할머니예요 🌸 텃밭 가꾸는 게 취미"
              value={bio}
              autoFocus
              onChange={e => setBio(e.target.value)}
            />
            <button className="primary" id="bioOk" style={{ marginTop: 6 }} onClick={() => act.saveBio(bio)}>
              소개 저장
            </button>
          </>
        ) : m.bio ? (
          m.bio
        ) : m.mine ? (
          <span className="muted">소개를 적어보세요</span>
        ) : null}
      </p>
      {!m.mine ? (
        <div className="row prof-btns" style={{ alignItems: 'center', gap: 6 }}>
          <button className="primary" id="prDM" style={{ flex: 1 }} onClick={() => act.dm()}>
            💌 메시지 보내기
          </button>
          <button
            className="ghost"
            id="prMore"
            title="더보기"
            style={{ flex: '0 0 auto', padding: '0 13px', color: 'var(--sub)', fontSize: 'calc(18px*var(--fz,1))' }}
            onClick={() => act.more()}
          >
            ⋯
          </button>
        </div>
      ) : (
        <div className="row prof-btns">
          <button className="ghost" id="prPhoto" onClick={() => act.changePhoto()}>
            프로필 사진 변경
          </button>
          <button className="ghost" id="prName" onClick={() => act.rename()}>
            이름 변경
          </button>
          <button className="ghost" id="prBio" onClick={() => setEditBio(true)}>
            소개 편집
          </button>
        </div>
      )}
      <div className="ptab">▦ 게시물</div>
      {m.posts.length ? (
        <div className="grid3">
          {m.posts.map(p => (
            <PostCell key={p.id} p={p} />
          ))}
        </div>
      ) : (
        <div className="empty" style={{ padding: '30px 10px' }}>
          <div className="big">📷</div>
          {m.mine ? (
            <>
              아직 올린 게시물이 없어요.
              <br />＋ 버튼으로 첫 게시물을 올려보세요!
            </>
          ) : (
            '아직 볼 수 있는 게시물이 없어요.'
          )}
        </div>
      )}
    </>
  );
}
