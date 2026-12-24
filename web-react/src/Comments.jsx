import { useState, useRef, useEffect, useLayoutEffect, Fragment } from 'react';
import { useBack, BACK } from './backstack.js';
import { useActions } from './actions.js';
import { profProps } from './profile.js';
import { Avatar } from './Feed.jsx';
import { useStickers, CmtSticker, STK_ONLY } from './ChatBits.jsx';

// 댓글 바텀시트 (인스타식: 아래서 올라와 댓글 보고 맨 아래 입력). 답글·수정·삭제·공개범위까지.

/* 댓글 본문: 맨 앞 @이름은 멘션 강조, 링크는 링크로 */
function CmtText({ text, env }) {
  const raw = text || '',
    out = [];
  let rest = raw,
    k = 0;
  const mm = raw.match(/^@([^\s]{1,20})/);
  if (mm) {
    out.push(
      <span key="m" className="mention">
        @{mm[1]}
      </span>,
    );
    rest = raw.slice(mm[0].length);
  }
  const re = new RegExp(env.urlRe.source, 'gi');
  let last = 0,
    m;
  while ((m = re.exec(rest))) {
    if (m.index > last) out.push(rest.slice(last, m.index));
    const p = m[0].match(/^(.*?)([.,!?)\]}]*)$/),
      clean = p[1],
      tail = p[2] || '';
    out.push(
      <a key={'u' + k++} href={env.toHref(clean)} target="_blank" rel="noopener" className="chat-link">
        {clean}
      </a>,
    );
    if (tail) out.push(tail);
    last = m.index + m[0].length;
  }
  if (last < rest.length) out.push(rest.slice(last));
  return <>{out}</>;
}

function OneComment({ c, reply, env, editing, setEditing, onReply }) {
  const act = useActions();
  const ed = editing && editing.cid === c.id ? editing : null;
  const inRef = useRef(null);
  useEffect(() => {
    if (ed && inRef.current) {
      const i = inRef.current;
      i.focus();
      i.setSelectionRange(i.value.length, i.value.length);
    }
  }, [!!ed]);
  const save = () => {
    const body = ed.text.trim() || (c.stk != null ? STK_ONLY : '');
    if (!body) return;
    act.saveEdit(c.id, body, ed.max, ed.side).then(ok => {
      if (ok) setEditing(null);
    });
  };
  return (
    <div className={'cm ' + (reply ? 'reply' : '')} data-cid={c.id}>
      <Avatar uid={c.author.uid} url={c.author.url} name={c.author.name} cls="av-s" />
      <div className="cmb">
        <p>
          <b {...profProps(c.author.uid)}>{c.author.name}</b>{' '}
          <span className="ctx">
            {ed ? (
              <span className="cedit" data-vmax={ed.max} data-vside={ed.side || ''}>
                <input
                  ref={inRef}
                  value={ed.text}
                  maxLength={500}
                  placeholder={c.stk != null ? '글 추가하기' : undefined}
                  onChange={e => setEditing({ ...ed, text: e.target.value })}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      save();
                    }
                  }}
                />
                <button
                  type="button"
                  className="cvis"
                  data-ca="cvisE"
                  title="공개 범위"
                  onClick={async () => {
                    const v = await act.pickVis({ max: ed.max, side: ed.side });
                    if (v) setEditing({ ...ed, max: v.max, side: v.side });
                  }}
                >
                  {act.visText(ed.max, ed.side)}
                </button>
                <button type="button" data-ca="save" onClick={save}>
                  저장
                </button>
                <button type="button" data-ca="rerender" onClick={() => setEditing(null)}>
                  취소
                </button>
              </span>
            ) : c.stk != null && c.body === STK_ONLY ? null : (
              <CmtText text={c.body} env={env} />
            )}
          </span>
        </p>
        {c.stk != null ? <CmtSticker src={c.stk} /> : null}
        <div className="cmeta">
          <span>{c.ago}</span>
          {c.edited ? <span>수정됨</span> : null}
          {c.badge ? <span className={'vbadge ' + c.badge.cls}>{c.badge.text}</span> : null}
          <button type="button" data-ca="reply" onClick={() => onReply(c)}>
            답글 달기
          </button>
          {c.mine ? (
            <button
              type="button"
              data-ca="edit"
              onClick={() => setEditing({ cid: c.id, text: c.stk != null && c.body === STK_ONLY ? '' : c.body, max: c.max, side: c.side })}
            >
              수정
            </button>
          ) : null}
          {c.canDel ? (
            <button type="button" data-ca="del" onClick={() => act.del(c.id)}>
              삭제
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function CommentSheet({ m }) {
  const act = useActions();
  const [vis, setVis] = useState({ max: m.defVis.max, side: m.defVis.side });
  const [reply, setReply] = useState(null); // { parent, name, max, side }
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(null);
  const inRef = useRef(null),
    listRef = useRef(null),
    stick = useRef(true),
    stk = useStickers(inRef, BACK.comments);
  useLayoutEffect(() => {
    const l = listRef.current;
    if (l && stick.current) l.scrollTop = l.scrollHeight;
  }, [stk.open]);
  // 바닥 근처를 보고 있었으면 새 댓글이 와도 최신(맨 아래) 유지
  useEffect(() => {
    const l = listRef.current;
    if (l && stick.current) l.scrollTop = l.scrollHeight;
  }, [m.rev]);
  useBack(true, BACK.comments, () => act.close());
  // 키보드가 올라와도 시트를 '실제 보이는 영역'에 딱 맞춤 (iOS position:fixed 밀림 방지). 앱 키보드 이벤트는 'gia:cmtfit'로 옴
  const sheetRef = useRef(null);
  const [fit, setFit] = useState(null); // { top, h, kb }
  const fitNow = () => {
    const vv = window.visualViewport;
    if (vv) setFit({ top: vv.offsetTop, h: vv.height, kb: window.innerHeight - vv.height > 100, n: Date.now() });
    else setFit(f => ({ ...(f || {}), n: Date.now() }));
  };
  useLayoutEffect(() => {
    if (!fit) return;
    const sh = sheetRef.current,
      ov = sh && sh.parentNode;
    if (ov && fit.h != null) {
      ov.style.top = fit.top + 'px';
      ov.style.bottom = 'auto';
      ov.style.height = fit.h + 'px';
    }
    if (sh && fit.h != null) {
      sh.style.height = fit.kb ? fit.h - 6 + 'px' : '';
      sh.style.maxHeight = fit.kb ? fit.h - 6 + 'px' : '';
    }
    const l = listRef.current;
    if (l) l.scrollTop = l.scrollHeight; // 맞춘 뒤 맨 아래로
  }, [fit]);
  const fitLater = () => {
    setTimeout(fitNow, 80);
    setTimeout(fitNow, 300);
  };
  useEffect(() => {
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', fitNow);
      vv.addEventListener('scroll', fitNow);
    }
    window.addEventListener('gia:cmtfit', fitNow);
    return () => {
      if (vv) {
        vv.removeEventListener('resize', fitNow);
        vv.removeEventListener('scroll', fitNow);
      }
      window.removeEventListener('gia:cmtfit', fitNow);
    };
  }, []);
  useEffect(() => {
    if (m.loaded) requestAnimationFrame(fitNow);
  }, [m.loaded]); // 댓글 불러오면 한 번 맞춤
  const resetForm = () => {
    setReply(null);
    setVis({ max: m.defVis.max, side: m.defVis.side });
  };
  const onReply = c => {
    const r = act.replyInfo(c.id);
    if (!r) return;
    setReply(r);
    setVis({ max: r.max, side: r.side });
    setText(r.prefill);
    setTimeout(() => {
      const i = inRef.current;
      if (i) {
        i.focus();
        i.setSelectionRange(i.value.length, i.value.length);
      }
    }, 0);
  };
  const submit = async e => {
    e.preventDefault();
    const typed = text.trim(),
      sticker = stk.pick;
    if (!typed && !sticker) return;
    const payload = { body: typed || STK_ONLY, ...(sticker ? { sticker } : {}), parent: reply ? reply.parent : null, max: vis.max, side: vis.side };
    setText('');
    stk.clear();
    resetForm();
    stick.current = true;
    const ok = await act.submit(payload);
    if (!ok) {
      setText(typed);
      if (sticker) stk.put(sticker);
    } // 실패 → 입력 복구
  };
  return (
    <>
      <div className="cs-backdrop" onClick={() => act.close()} />
      <div className={'cmt-sheet' + (stk.open ? ' stk' : '')} data-id={m.pid} ref={sheetRef}>
        <div className="cs-h">
          <span className="cs-grab" />
          <b>댓글</b>
          <button type="button" className="cs-x" onClick={() => act.close()}>
            ✕
          </button>
        </div>
        <div
          className="cs-list cmts"
          id="csList"
          ref={listRef}
          onScroll={e => {
            const l = e.currentTarget;
            stick.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40;
          }}
        >
          {!m.loaded ? (
            <p className="muted" style={{ textAlign: 'center', padding: '40px 0' }}>
              불러오는 중…
            </p>
          ) : !m.comments.length ? (
            <p className="muted" style={{ textAlign: 'center', padding: '40px 0' }}>
              아직 댓글이 없어요.
              <br />첫 댓글을 남겨보세요!
            </p>
          ) : (
            m.comments.map(c => (
              <Fragment key={c.id}>
                <OneComment c={c} env={m.env} editing={editing} setEditing={setEditing} onReply={onReply} />
                {c.replies.length ? (
                  c.open ? (
                    <>
                      {c.replies.map(r => (
                        <OneComment key={r.id} c={r} reply env={m.env} editing={editing} setEditing={setEditing} onReply={onReply} />
                      ))}
                      {c.replies.length > 2 ? (
                        <button type="button" className="more-r" data-ca="more" data-top={c.id} onClick={() => act.toggleReplies(c.id)}>
                          답글 숨기기
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <button type="button" className="more-r" data-ca="more" data-top={c.id} onClick={() => act.toggleReplies(c.id)}>
                      답글 {c.replies.length}개 보기
                    </button>
                  )
                ) : null}
              </Fragment>
            ))
          )}
        </div>
        <div className={'replying' + (reply ? '' : ' hidden')}>
          {reply ? (
            <>
              <span>
                <b>{reply.name}</b>님에게 답글 남기는 중 · <small style={{ color: 'var(--sub)' }}>{act.visText(reply.max, reply.side)} 범위</small>
              </span>
              <button
                type="button"
                data-ca="cancel"
                onClick={() => {
                  resetForm();
                  setText('');
                }}
              >
                ✕
              </button>
            </>
          ) : null}
        </div>
        {stk.prev}
        <form className="cmt-f cs-foot" data-vmax={vis.max} data-vside={vis.side || ''} onSubmit={submit}>
          <Avatar uid={m.me.uid} url={m.me.url} name={m.me.name} cls="av-s" />
          <input
            ref={inRef}
            placeholder={reply ? '답글 달기...' : '댓글 달기...'}
            maxLength={500}
            enterKeyHint="send"
            value={text}
            onChange={e => setText(e.target.value)}
            onFocus={() => {
              stk.focused();
              fitLater();
            }}
          />
          {stk.btn}
          <button
            type="button"
            className="cvis"
            data-ca="cvis"
            title="댓글 공개 범위"
            onClick={async () => {
              const v = await act.pickVis({ max: vis.max, side: vis.side, reply: reply ? { max: reply.max, side: reply.side } : null });
              if (v) setVis(v);
            }}
          >
            {act.visText(vis.max, vis.side)}
          </button>
          <button className="cpost">게시</button>
        </form>
        {stk.panel}
      </div>
    </>
  );
}
