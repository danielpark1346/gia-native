import { memo, Fragment } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';

// 채팅 화면(대화방 목록 + 대화방 안). 탭·길게 누르기·밀어서 답장 같은 손동작은 기존 #chat/#inbox 처리기가
// data-mid·data-room 등을 보고 그대로 처리하므로, 같은 DOM 구조와 속성을 유지함.

/* ----- 방 아바타 ----- */
export function RoomAvatar({ a }) {
  if (a.dm) return (
    <span className="av-w">{a.dm.uid ? <Avatar uid={a.dm.uid} url={a.dm.url} name={a.dm.name} cls={a.dm.cls || 'av-m'} /> : null}{a.dm.online ? <i className="ondot" /> : null}</span>
  );
  return (
    <span className={'av-g ' + (a.big ? '' : 'sm')}>
      {a.people.length ? a.people.map(p => <Avatar key={p.uid} uid={p.uid} url={p.url} name={p.name} cls="av-s" />) : <span className="av-s emoji">👨‍👩‍👧</span>}
      {a.extra > 0 ? <span className="av-s more">+{a.extra}</span> : null}
    </span>
  );
}

/* ----- 링크가 섞인 글 ----- */
function LinkText({ text, env }) {
  const raw = text || '', re = new RegExp(env.urlRe.source, 'gi'), out = [];
  let last = 0, m, i = 0;
  while ((m = re.exec(raw))) {
    if (m.index > last) out.push(raw.slice(last, m.index));
    const mm = m[0].match(/^(.*?)([.,!?)\]}]*)$/), clean = mm[1], tail = mm[2] || '';
    out.push(<a key={i++} href={env.toHref(clean)} target="_blank" rel="noopener" className="chat-link">{clean}</a>);
    if (tail) out.push(tail);
    last = m.index + m[0].length;
  }
  if (last < raw.length) out.push(raw.slice(last));
  return <>{out}</>;
}

const imgLoaded = e => e.currentTarget.parentElement.classList.add('imgld');
const fallbackTo = url => e => { const im = e.currentTarget; if (url && im.src !== url) im.src = url; };

/* ----- 말풍선 ----- */
function Bubble({ b, env }) {
  switch (b.kind) {
    case 'image': return (
      <div className="b media shim" data-mid={b.mid}>
        <img src={b.src} alt="" style={{ aspectRatio: b.ar }} decoding="async" onLoad={imgLoaded} onError={fallbackTo(b.fallback)} />
      </div>);
    case 'video': return (
      <div className="b media" data-mid={b.mid}>
        <video src={b.src} poster={b.poster || undefined} style={{ aspectRatio: b.ar }} controls playsInline preload="metadata" />
        <button type="button" className="vx" data-vexp={b.src} title="크게 보기 · 저장">⤢</button>
      </div>);
    case 'post': return (
      <div className="b post-share" data-mid={b.mid} data-post={b.postId}>
        <div className="ps-top">
          <div className="ps-hd">{b.author ? <Avatar uid={b.author.uid} url={b.author.url} name={b.author.name} cls="av-s" /> : <span className="av av-s">📷</span>}<b>{b.author ? b.author.name : '게시물'}</b></div>
          {b.thumb ? <div className="ps-img"><img src={b.thumb} alt="" loading="lazy" /></div> : null}
          {b.body ? <div className="ps-capout"><b>{b.author ? b.author.name : ''}</b>{b.body}</div> : (b.deleted ? <div className="ps-capout muted">삭제된 게시물</div> : null)}
        </div>
      </div>);
    case 'storyreply': return (
      <>
        <div className="sr-attach">
          {b.thumb ? <span className="sr-thumb"><img src={b.thumb} alt="" loading="lazy" onError={e => { e.currentTarget.parentNode.style.display = 'none'; }} /></span> : null}
          <span className="sr-lbl">스토리에 답장</span>
        </div>
        {b.body ? <div className="b" data-mid={b.mid}>{b.body}</div> : null}
      </>);
    case 'poll': {
      const p = b.poll; if (!p) return null;
      return (
        <div className="b poll cpoll" data-mid={b.mid}>
          <div className="poll-q">📊 {p.q}{p.multi ? <> <small>복수선택</small></> : null}</div>
          {p.options.map(o => (
            <button key={o.id} className={'poll-opt-b ' + (o.voted ? 'voted' : '')} data-cvote={b.mid} data-opt={o.id}>
              <span className="poll-fill" style={{ width: (p.seeRes ? o.pct : 0) + '%' }} />
              <span className="poll-t">{o.voted ? '✓ ' : ''}{o.text}</span>
              <span className="poll-pct">{p.seeRes ? (p.total ? o.pct + '%' : '') + (o.c ? ' · ' + o.c : '') : ''}</span>
            </button>))}
          <div className="poll-total" {...(p.seeRes && p.total ? { 'data-cvoters': b.mid, style: { cursor: 'pointer' } } : {})}>
            {p.seeRes ? (p.total ? `${p.total}명 참여 · 누가 투표했는지 보기 ›` : '아직 투표가 없어요 · 먼저 참여해보세요') : '🔒 투표하면 결과를 볼 수 있어요'}
          </div>
        </div>);
    }
    case 'sticker': return <div className="b sticker" data-mid={b.mid}><img src={b.src} alt="스티커" loading="lazy" /></div>;
    case 'file': return (
      <a className="b filechip" data-mid={b.mid} href={b.url} download={b.name || 'file'} target="_blank" rel="noopener">
        <span className="fi">📄</span><span className="ft"><b>{b.name || '파일'}</b><small>{b.size} · 받기</small></span>
      </a>);
    case 'emoji': return <div className={'b emoji-only eo' + b.level} data-mid={b.mid}>{b.body}</div>;
    case 'group': return (
      <div className={'b mediagrid ' + b.cls} data-mid={b.mid} data-grp={b.grp}>
        {b.cells.map((c, i) => (
          <div key={c.key} className="gcell shim" data-gi={i}>
            <img src={c.src} alt="" decoding="async" onLoad={imgLoaded} onError={fallbackTo(c.fallback)} />
            {c.more ? <span className="gmore">+{c.more}</span> : null}
          </div>))}
      </div>);
    default: return (
      <>
        <div className="b" data-mid={b.mid}><LinkText text={b.body} env={env} /></div>
        {b.linkUrl ? <a className="lp-card" data-lp={b.linkUrl} href={b.linkUrl} target="_blank" rel="noopener"><div className="lp-body"><div className="lp-load">🔗 링크 미리보기…</div></div></a> : null}
      </>);
  }
}

/* ----- 메시지 한 줄 ----- */
function MsgRowView({ r, env }) {
  return (
    <>
      <div className={r.cls} data-id={r.id}>
        {r.mine ? null : <div className="mav">{r.avatar ? <Avatar uid={r.avatar.uid} url={r.avatar.url} name={r.avatar.name} cls="av-s" /> : null}</div>}
        <div className="mcol">
          {r.name ? <span className="n" data-act="prof" data-u={r.name.uid}>{r.name.text}</span> : null}
          {r.reply ? <button type="button" className="qr" data-qr={r.reply.id}><b>{r.reply.name}</b><span>{r.reply.text}</span></button> : null}
          <div className="brow">
            <span className="bwrap"><Bubble b={r.bubble} env={env} />
              {r.rx ? <button className={'rx ' + (r.rx.me ? 'me' : '')} data-rx={r.id}>{r.rx.emojis}{r.rx.n > 1 ? <small>{r.rx.n}</small> : null}</button> : null}
            </span>
            {r.info ? <span className="minfo">{r.info.edited ? <span className="edited">수정됨</span> : null}{r.info.time ? <span className="mtime">{r.info.time}</span> : null}</span> : null}
          </div>
        </div>
      </div>
      {r.seen ? <button className="seen" data-seen={r.seen.id}>{r.seen.text}</button> : null}
    </>
  );
}
// 내용이 같은 메시지는 다시 그리지 않음 → 새 메시지가 와도 기존 말풍선·사진은 그대로
const MsgRow = memo(MsgRowView, (a, b) => a.r.sig === b.r.sig && a.env === b.env);

export function ChatRoom({ model }) {
  const act = useActions();
  if (model.loading) return <div className="empty" style={{ padding: '50px 10px' }}><p className="muted">불러오는 중…</p></div>;
  if (model.empty) {
    const e = model.empty;
    return (
      <div className="empty" style={{ padding: '40px 10px' }}>
        <RoomAvatar a={e.avatar} />
        <p style={{ marginTop: 14 }}><b style={{ color: 'var(--ink)' }}>{e.name}</b>{e.tail.map((t, i) => t === null ? <br key={i} /> : <Fragment key={i}>{t}</Fragment>)}</p>
      </div>
    );
  }
  return (
    <>
      {model.hasOlder ? <button type="button" className="load-older" onClick={() => act.loadOlder()}>이전 메시지 보기</button> : null}
      {model.items.map(it => it.sep
        ? <div key={it.key} className="dsep">{it.sep}</div>
        : <MsgRow key={it.key} r={it} env={model.env} />)}
    </>
  );
}

/* ----- 대화방 목록 ----- */
function InboxRow({ r }) {
  return (
    <button className={'irow ' + (r.xspace ? 'xspace ' : '') + (r.unread ? 'unread' : '')} data-room={r.room} {...(r.fam ? { 'data-fam': r.fam, 'data-space': r.space } : {})}>
      {r.avatar ? <RoomAvatar a={r.avatar} /> : r.badge.img
        ? <img className="xsp-badge" style={{ objectFit: 'cover' }} src={r.badge.img} alt="" />
        : <span className={'xsp-badge' + (r.badge.grp ? ' grp' : '')} style={r.badge.grp ? { fontSize: 22 } : undefined}>{r.badge.text}</span>}
      <span className="itx">
        <b>{r.name}{r.cnt ? <> <i className="cnt-s">{r.cnt}</i></> : null}{r.tag ? <> <i className={'xsp-tag ' + r.tag.gc}>{r.tag.text}</i></> : null}</b>
        <small>{r.preview}{r.ago ? ` · ${r.ago}` : ''}</small>
      </span>
      {r.unread ? <span className="ibadge">{r.unread > 99 ? '99+' : r.unread}</span> : null}
    </button>
  );
}
export function Inbox({ model }) {
  const act = useActions();
  return (
    <>
      {model.rows.map(r => <InboxRow key={'h' + r.room + (r.fam || '')} r={r} />)}
      {model.famRejoin ? (
        <button className="irow" id="famRejoin" onClick={e => { e.stopPropagation(); act.famRejoin(); }}>
          <RoomAvatar a={model.famRejoin} /><span className="itx"><b>가족 대화방</b><small>나간 방이에요 · 눌러서 다시 참여하기</small></span>
        </button>) : null}
      {model.xHeader ? <div className="inbox-sec">다른 가족 스페이스</div> : null}
      {model.xrows.map(r => <InboxRow key={'x' + r.room + (r.fam || '')} r={r} />)}
      {model.empty ? <p className="muted" style={{ textAlign: 'center', padding: '30px 14px' }}>{model.empty}</p> : null}
      {model.hint ? <p className="muted" style={{ textAlign: 'center', padding: '14px' }}>대화방을 길게 누르면 삭제·나가기를 할 수 있어요</p> : null}
    </>
  );
}
