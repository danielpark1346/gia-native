import { useVideoThumb } from './frames.js';
import { memo, Fragment, useRef, useState, useLayoutEffect, createContext, useContext } from 'react';
import { useActions } from './actions.js';
import { profProps } from './profile.js';
import { LinkCard } from './LinkCard.jsx';
import { Avatar } from './Feed.jsx';
import { usePress, useSwipeReply } from './press.js';

// 채팅 화면(대화방 목록 + 대화방 안). 탭·두 번 탭·길게 누르기·밀어서 답장까지 React에서 처리하고,
// 실제 동작(메뉴 열기·반응·사진 보기 등)은 기존 앱 함수를 actions로 받아 호출함.

import { RoomAvatar, RoomBadge, chatBottom } from './chatShared.jsx';
export { RoomAvatar, chatBottom };
import { AiFace } from './Ai.jsx';
export { AiRoom, AiSettings, AiConsent } from './Ai.jsx';

/* ----- 링크가 섞인 글 ----- */
function LinkText({ text, env }) {
  const raw = text || '',
    re = new RegExp(env.urlRe.source, 'gi'),
    out = [];
  let last = 0,
    m,
    i = 0;
  while ((m = re.exec(raw))) {
    if (m.index > last) out.push(raw.slice(last, m.index));
    const mm = m[0].match(/^(.*?)([.,!?)\]}]*)$/),
      clean = mm[1],
      tail = mm[2] || '';
    out.push(
      <a key={i++} href={env.toHref(clean)} target="_blank" rel="noopener" className="chat-link">
        {clean}
      </a>,
    );
    if (tail) out.push(tail);
    last = m.index + m[0].length;
  }
  if (last < raw.length) out.push(raw.slice(last));
  return <>{out}</>;
}

const imgLoaded = e => e.currentTarget.parentElement.classList.add('imgld');
const fallbackTo = url => e => {
  const im = e.currentTarget;
  if (url && im.src !== url) im.src = url;
};

/* ----- 영상 썸네일: 없거나 못 불러오면 첫 장면을 떠서 씀 (공통 장치 frames.js) ----- */
function ChatVideo({ b }) {
  const ref = useRef(null),
    thumb = useVideoThumb(b.src, b.poster, ref);
  // 영상 주소는 절대 바꾸지 않음(아이폰은 주소가 바뀌면 다시 불러오다 '재생할 수 없음'이 뜸) — 썸네일 그림(poster)만 바뀜
  return <video ref={ref} src={b.src} poster={thumb || undefined} style={{ aspectRatio: b.ar }} controls playsInline preload="metadata" />;
}

/* ----- 말풍선 ----- */
function Bubble({ b, env, pp }) {
  const act = useActions();
  switch (b.kind) {
    case 'image':
      return (
        <div className="b media shim" data-mid={b.mid} {...pp}>
          <img src={b.src} alt="" style={{ aspectRatio: b.ar }} decoding="async" onLoad={imgLoaded} onError={fallbackTo(b.fallback)} />
        </div>
      );
    case 'video':
      return (
        <div className="b media" data-mid={b.mid} {...pp}>
          <ChatVideo b={b} />
          <button type="button" className="vx" data-vexp={b.src} title="크게 보기 · 저장">
            ⤢
          </button>
        </div>
      );
    case 'post':
      return (
        <div className="b post-share" data-mid={b.mid} {...pp} data-post={b.postId}>
          <div className="ps-top">
            <div className="ps-hd">
              {b.author ? <Avatar uid={b.author.uid} url={b.author.url} name={b.author.name} cls="av-s" /> : <span className="av av-s">📷</span>}
              <b>{b.author ? b.author.name : '게시물'}</b>
            </div>
            {b.thumb ? (
              <div className="ps-img">
                <img src={b.thumb} alt="" loading="lazy" />
              </div>
            ) : null}
            {b.body ? (
              <div className="ps-capout">
                <b>{b.author ? b.author.name : ''}</b>
                {b.body}
              </div>
            ) : b.deleted ? (
              <div className="ps-capout muted">삭제된 게시물</div>
            ) : null}
          </div>
        </div>
      );
    case 'storyreply':
      return (
        <>
          <div className="sr-attach">
            {b.thumb ? (
              <span className="sr-thumb">
                <img
                  src={b.thumb}
                  alt=""
                  loading="lazy"
                  onError={e => {
                    e.currentTarget.parentNode.style.display = 'none';
                  }}
                />
              </span>
            ) : null}
            <span className="sr-lbl">스토리에 답장</span>
          </div>
          {b.body ? (
            <div className="b" data-mid={b.mid} {...pp}>
              {b.body}
            </div>
          ) : null}
        </>
      );
    case 'poll': {
      const p = b.poll;
      if (!p) return null;
      return (
        <div className="b poll cpoll" data-mid={b.mid} {...pp}>
          <div className="poll-q">
            📊 {p.q}
            {p.multi ? (
              <>
                {' '}
                <small>복수선택</small>
              </>
            ) : null}
          </div>
          {p.options.map(o => (
            <button
              key={o.id}
              className={'poll-opt-b ' + (o.voted ? 'voted' : '')}
              data-cvote={b.mid}
              data-opt={o.id}
              onClick={() => act.vote(b.mid, o.id)}
            >
              <span className="poll-fill" style={{ width: (p.seeRes ? o.pct : 0) + '%' }} />
              <span className="poll-t">
                {o.voted ? '✓ ' : ''}
                {o.text}
              </span>
              <span className="poll-pct">{p.seeRes ? (p.total ? o.pct + '%' : '') + (o.c ? ' · ' + o.c : '') : ''}</span>
            </button>
          ))}
          <div
            className="poll-total"
            {...(p.seeRes && p.total ? { 'data-cvoters': b.mid, style: { cursor: 'pointer' }, onClick: () => act.voters(b.mid) } : {})}
          >
            {p.seeRes
              ? p.total
                ? `${p.total}명 참여 · 누가 투표했는지 보기 ›`
                : '아직 투표가 없어요 · 먼저 참여해보세요'
              : '🔒 투표하면 결과를 볼 수 있어요'}
          </div>
        </div>
      );
    }
    case 'sticker':
      return (
        <div className="b sticker" data-mid={b.mid} {...pp}>
          <img src={b.src} alt="스티커" loading="lazy" />
        </div>
      );
    case 'file':
      return (
        <a className="b filechip" data-mid={b.mid} {...pp} href={b.url} download={b.name || 'file'} target="_blank" rel="noopener">
          <span className="fi">📄</span>
          <span className="ft">
            <b>{b.name || '파일'}</b>
            <small>{b.size} · 받기</small>
          </span>
        </a>
      );
    case 'emoji':
      return (
        <div className={'b emoji-only eo' + b.level} data-mid={b.mid} {...pp}>
          {b.body}
        </div>
      );
    case 'group':
      return (
        <div className={'b mediagrid ' + b.cls} data-mid={b.mid} {...pp} data-grp={b.grp}>
          {b.cells.map((c, i) => (
            <div key={c.key} className="gcell shim" data-gi={i}>
              <img src={c.src} alt="" decoding="async" onLoad={imgLoaded} onError={fallbackTo(c.fallback)} />
              {c.more ? <span className="gmore">+{c.more}</span> : null}
            </div>
          ))}
        </div>
      );
    default:
      return (
        <>
          <div className="b" data-mid={b.mid} {...pp}>
            <LinkText text={b.body} env={env} />
          </div>
          {b.linkUrl ? <LinkCard url={b.linkUrl} loading={<div className="lp-load">🔗 링크 미리보기…</div>} /> : null}
        </>
      );
  }
}

// 채팅 맨 아래로 (그림이 늦게 그려져도 따라가게 몇 번 더)
const JumpCtx = createContext(null); // 답장 인용 누르기 → 원본 메시지로 이동 + 반짝

/* ----- 메시지 한 줄 ----- */
function MsgRowView({ r, env, flash }) {
  const act = useActions(),
    tap = useRef({ t: 0, to: 0 }),
    jump = useContext(JumpCtx);
  const onTap = (b, e) => {
    // 글자=메뉴 / 사진=크게 보기 / 두 번 탭=❤️ (기존과 같은 320·330ms 기준)
    if (b.classList.contains('filechip')) return; // 파일은 다운로드 링크 그대로
    if (e.target.closest('a')) return; // 링크는 그대로 열기
    if (e.target.closest('[data-cvote],[data-cvoters]')) return; // 투표는 버튼이 처리
    const mid = +b.dataset.mid,
      now = Date.now(),
      s = tap.current;
    if (s.t && now - s.t < 320) {
      clearTimeout(s.to);
      s.t = 0;
      act.msgReact(mid, '❤️');
      b.classList.add('pop');
      return;
    }
    s.t = now;
    if (b.classList.contains('post-share')) {
      act.openPost(b.dataset.post);
      return;
    }
    if (b.classList.contains('mediagrid')) {
      const cell = e.target.closest('.gcell');
      act.openGroup(b.dataset.grp, cell ? +cell.dataset.gi : 0);
      return;
    }
    const vexp = e.target.closest('[data-vexp]');
    if (vexp) {
      act.openVideo(vexp.dataset.vexp, mid);
      return;
    }
    if (e.target.tagName === 'VIDEO') return;
    s.to = setTimeout(() => {
      const img = b.querySelector('img');
      if (img) act.openImage(mid, img.src);
      else act.msgMenu(mid);
    }, 330);
  };
  const press = usePress(b => act.msgMenu(+b.dataset.mid), onTap);
  const pp = {
    ...press,
    onContextMenu: e => {
      if (e.currentTarget.classList.contains('media')) e.preventDefault();
    },
  };
  const swipe = useSwipeReply(() => act.reply(r.id));
  // 사진·영상 한 장: 시간은 아래에 → 시간 글자가 옆 자리를 차지해 마지막 영상만 좁아지던 문제 없앰 (영상 너비 항상 같게)
  const media = r.bubble && (r.bubble.kind === 'video' || r.bubble.kind === 'image');
  return (
    <>
      <div className={r.cls + (flash ? ' flash' : '')} data-id={r.id} {...swipe}>
        {r.mine ? null : (
          <div className="mav">{r.avatar ? <Avatar uid={r.avatar.uid} url={r.avatar.url} name={r.avatar.name} cls="av-s" /> : null}</div>
        )}
        <div className="mcol">
          {r.name ? (
            <span className="n" {...profProps(r.name.uid)}>
              {r.name.text}
            </span>
          ) : null}
          {r.reply ? (
            <button type="button" className="qr" data-qr={r.reply.id} onClick={() => jump(r.reply.id)}>
              <b>{r.reply.name}</b>
              <span>{r.reply.text}</span>
            </button>
          ) : null}
          <div className="brow" style={media ? { flexDirection: 'column', alignItems: r.mine ? 'flex-end' : 'flex-start', gap: 2 } : undefined}>
            <span className="bwrap">
              <Bubble b={r.bubble} env={env} pp={pp} />
              {r.rx ? (
                <button className={'rx ' + (r.rx.me ? 'me' : '')} data-rx={r.id} onClick={() => act.msgMenu(r.id, 'rx')}>
                  {r.rx.emojis}
                  {r.rx.n > 1 ? <small>{r.rx.n}</small> : null}
                </button>
              ) : null}
            </span>
            {r.info ? (
              <span className="minfo" style={media ? { flexDirection: 'row', alignItems: 'center', gap: 4, margin: '1px 8px 0' } : undefined}>
                {r.info.edited ? <span className="edited">수정됨</span> : null}
                {r.info.time ? <span className="mtime">{r.info.time}</span> : null}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      {r.seen ? (
        <button className="seen" data-seen={r.seen.id} onClick={() => act.msgMenu(r.seen.id, 'seen')}>
          {r.seen.text}
        </button>
      ) : null}
    </>
  );
}
// 내용이 같은 메시지는 다시 그리지 않음 → 새 메시지가 와도 기존 말풍선·사진은 그대로
const MsgRow = memo(MsgRowView, (a, b) => a.r.sig === b.r.sig && a.env === b.env && a.flash === b.flash);

export function ChatRoom({ model }) {
  const act = useActions();
  // 그리기 직전 스크롤 상태 (바닥 근처였는지 / 위치 / 바닥까지 거리)
  const box = typeof document !== 'undefined' ? document.getElementById('chat') : null;
  const pre = useRef(null),
    seen = useRef({ rev: null, force: 0, keep: 0 });
  if (box)
    pre.current = {
      top: box.scrollTop,
      atBottom: box.scrollHeight - box.scrollTop - box.clientHeight < 140,
      fromBottom: box.scrollHeight - box.scrollTop,
    };
  useLayoutEffect(() => {
    if (model.loading || model.empty) return;
    const c = document.getElementById('chat');
    if (!c) return;
    const s = seen.current,
      p = pre.current || {},
      changed = s.rev !== model.rev,
      force = !!model.force && model.force !== s.force,
      keep = !!model.keep && model.keep !== s.keep;
    s.rev = model.rev;
    s.force = model.force;
    s.keep = model.keep;
    const onImgs = fn => c.querySelectorAll('img').forEach(img => img.addEventListener('load', fn, { once: true }));
    if (keep) {
      c.scrollTop = c.scrollHeight - p.fromBottom;
      return;
    } // 이전 메시지 더 보기: 보던 자리 유지
    if (force) {
      c.scrollTop = c.scrollHeight;
      chatBottom();
      if (changed) onImgs(() => chatBottom());
    } else if (p.atBottom) {
      if (changed) {
        c.scrollTop = c.scrollHeight;
        chatBottom();
        onImgs(() => c.scrollHeight - c.scrollTop - c.clientHeight < 200 && chatBottom());
      }
    } else if (changed && c.scrollTop !== p.top) c.scrollTop = p.top; // 과거 메시지 보는 중엔 위치 유지
  });
  const [flash, setFlash] = useState(null);
  const jump = (id, retry) => {
    const row = document.querySelector(`#chat .mrow[data-id="${id}"]`);
    if (!row) {
      // 아직 안 보이는 옛 메시지: 앱이 그 구간을 불러온 뒤 다시 이동
      if (!retry && act.jumpLoad) {
        Promise.resolve(act.jumpLoad(id)).then(ok => {
          if (ok) requestAnimationFrame(() => jump(id, true));
          else act.toast('원본 메시지를 찾을 수 없어요');
        });
        return;
      }
      act.toast('원본 메시지를 찾을 수 없어요');
      return;
    }
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlash(null);
    requestAnimationFrame(() => setFlash(id)); // 같은 메시지를 또 눌러도 다시 반짝
    setTimeout(() => setFlash(f => (f === id ? null : f)), 1000); // 반짝(0.9초) 끝나면 표시도 뗌
  };
  if (model.loading)
    return (
      <div className="empty" style={{ padding: '50px 10px' }}>
        <p className="muted">불러오는 중…</p>
      </div>
    );
  if (model.empty) {
    const e = model.empty;
    return (
      <div className="empty" style={{ padding: '40px 10px' }}>
        <RoomAvatar a={e.avatar} />
        <p style={{ marginTop: 14 }}>
          <b style={{ color: 'var(--ink)' }}>{e.name}</b>
          {e.tail.map((t, i) => (t === null ? <br key={i} /> : <Fragment key={i}>{t}</Fragment>))}
        </p>
      </div>
    );
  }
  return (
    <JumpCtx.Provider value={jump}>
      {model.hasOlder ? (
        <button type="button" className="load-older" onClick={() => act.loadOlder()}>
          이전 메시지 보기
        </button>
      ) : null}
      {model.items.map(it =>
        it.sep ? (
          <div key={it.key} className="dsep">
            {it.sep}
          </div>
        ) : (
          <MsgRow key={it.key} r={it} env={model.env} flash={flash != null && String(flash) === String(it.id)} />
        ),
      )}
    </JumpCtx.Provider>
  );
}

/* ----- 대화방 목록 ----- */
function InboxRowView({ r }) {
  const act = useActions();
  const press = usePress(
    () => {
      if (r.req) return;
      if (r.fam) act.xRoomMenu(r);
      else act.roomInfo(r.room);
    },
    () => {
      if (r.fam) act.openXRoom(r.fam, r.room, r.space);
      else act.openRoom(r.room);
    },
  );
  return (
    <button
      className={'irow ' + (r.xspace ? 'xspace ' : '') + (r.unread ? 'unread' : '')}
      data-room={r.room}
      {...(r.fam ? { 'data-fam': r.fam, 'data-space': r.space } : {})}
      {...press}
    >
      {r.avatar ? <RoomAvatar a={r.avatar} /> : <RoomBadge b={r.badge} />}
      <span className="itx">
        <b>
          {r.name}
          {r.cnt ? (
            <>
              {' '}
              <i className="cnt-s">{r.cnt}</i>
            </>
          ) : null}
          {r.tag ? (
            <>
              {' '}
              <i className={'xsp-tag ' + r.tag.gc}>{r.tag.text}</i>
            </>
          ) : null}
        </b>
        <small>
          {r.preview}
          {r.ago ? ` · ${r.ago}` : ''}
        </small>
      </span>
      {r.req ? <span className="ireq">요청</span> : r.unread ? <span className="ibadge">{r.unread > 99 ? '99+' : r.unread}</span> : null}
    </button>
  );
}
const InboxRow = memo(InboxRowView, (a, b) => JSON.stringify(a.r) === JSON.stringify(b.r));
export function Inbox({ model }) {
  const act = useActions();
  return (
    <>
      {model.ai /* 나모: 맨 위 고정 */ ? (
        <button
          type="button"
          className={'irow ai-row' + (model.ai.boy ? ' boy' : '') + (model.ai.unread ? ' unread' : '')}
          id="aiRow"
          onClick={() => act.openAi()}
        >
          <AiFace src={model.ai.av} boy={model.ai.boy} />
          <span className="itx">
            <b>
              나모 <i className="ai-tag">AI</i>
            </b>
            <small>
              {model.ai.preview}
              {model.ai.ago ? ` · ${model.ai.ago}` : ''}
            </small>
          </span>
          {model.ai.unread ? <span className="ibadge">{model.ai.unread > 99 ? '99+' : model.ai.unread}</span> : <span className="ai-pin">📌</span>}
        </button>
      ) : null}
      {model.reqs && model.reqs.length ? (
        <div className="inbox-req" id="inboxReq">
          <div className="inbox-sec">
            💌 메시지 요청 <b>{model.reqs.length}</b>
          </div>
          {model.reqs.map(r => (
            <InboxRow key={'q' + r.room} r={r} />
          ))}
        </div>
      ) : null}
      {model.rows.map(r => (
        <InboxRow key={'h' + r.room + (r.fam || '')} r={r} />
      ))}
      {model.xHeader ? <div className="inbox-sec">다른 가족 스페이스</div> : null}
      {model.xrows.map(r => (
        <InboxRow key={'x' + r.room + (r.fam || '')} r={r} />
      ))}
      {model.empty ? (
        <p className="muted" style={{ textAlign: 'center', padding: '30px 14px' }}>
          {model.empty}
        </p>
      ) : null}
      {model.hint ? (
        <p className="muted" style={{ textAlign: 'center', padding: '14px' }}>
          대화방을 길게 누르면 삭제·나가기를 할 수 있어요
        </p>
      ) : null}
    </>
  );
}
