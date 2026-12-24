import { ask } from './ask.jsx';
import { useVideoThumb } from './frames.js';
import { useState, useRef, useEffect } from 'react';
import { useActions } from './actions.js';
import { useBack, BACK } from './backstack.js';
import { Avatar } from './Feed.jsx';
import { VisPicker } from './Forms.jsx';
import { Icon } from './Icon.jsx';
import { useStickers, CmtSticker, STK_ONLY } from './ChatBits.jsx';

// 스토리 보기 (전체 화면): 사람별로 넘기기, 진행 막대, 좋아요·반응·답장, 내 스토리 삭제, 스토리 댓글 창.
// m.groups: [{ phone, list: [스토리 모델] }], m.pi/m.si: 시작 위치. 스토리 모델은 앱이 만들어 줌.

function Comments({ s, m, onClose }) {
  const act = useActions();
  const [rows, setRows] = useState(null);
  const [text, setText] = useState('');
  const [vis, setVis] = useState({ max_chon: m.defVis.max_chon, vis_side: m.defVis.vis_side });
  const list = useRef(null),
    inRef = useRef(null),
    stk = useStickers(inRef, BACK.story);
  const load = async () => {
    const r = await act.loadComments(s.id);
    setRows(r);
  };
  useEffect(() => {
    load();
  }, [s.id]);
  useEffect(() => {
    if (rows && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [rows]);
  const send = async () => {
    const t = text.trim(),
      k = stk.pick;
    if (!t && !k) return;
    setText('');
    stk.clear();
    const ok = await act.addComment(s.id, t || STK_ONLY, vis, k);
    if (!ok) {
      setText(t);
      if (k) stk.put(k);
      return;
    }
    load();
  };
  return (
    <div className={'sv-cmts' + (stk.open ? ' stk' : '')}>
      <div className="sc-h">
        <b>💬 댓글</b>
        <button className="sc-x" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="sc-list" id="scList" ref={list}>
        {rows === null ? (
          <p className="muted" style={{ padding: '14px 2px' }}>
            불러오는 중…
          </p>
        ) : rows.length ? (
          rows.map(c => (
            <div key={c.id} className="sc-item">
              <Avatar uid={c.av.uid} url={c.av.url} name={c.av.name} cls="av-m" />
              <div className="sc-bd">
                <b>{c.name}</b> {c.stk != null && c.body === STK_ONLY ? null : <span className="sc-tx">{c.body}</span>}
                {c.stk != null ? <CmtSticker src={c.stk} /> : null}
                <div>
                  <small>
                    {c.ago} 전
                    {c.badge ? (
                      <>
                        {' '}
                        · <span className={'vbadge ' + c.badge.cls}>{c.badge.text}</span>
                      </>
                    ) : null}
                  </small>
                </div>
              </div>
              {c.canDel ? (
                <button
                  className="sc-del"
                  data-cd={c.id}
                  onClick={async () => {
                    if (await act.delComment(c.id)) load();
                  }}
                >
                  🗑
                </button>
              ) : null}
            </div>
          ))
        ) : (
          <p className="muted" style={{ padding: '14px 2px' }}>
            아직 댓글이 없어요. 첫 댓글을 남겨보세요!
          </p>
        )}
      </div>
      {stk.prev}
      <div className="sc-foot">
        <div className="sc-visrow">
          <span className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))' }}>
            공개 범위
          </span>
          <VisPicker id="sc" env={m.visEnv} max={m.defVis.max_chon} side={m.defVis.vis_side} onChange={setVis} />
        </div>
        <div className="sc-inrow">
          <input
            id="scIn"
            ref={inRef}
            onFocus={() => stk.close()}
            placeholder="댓글 달기…"
            maxLength={300}
            enterKeyHint="send"
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          {stk.btn}
          <button id="scSend" onClick={send}>
            게시
          </button>
        </div>
      </div>
      {stk.panel}
    </div>
  );
}

export function StoryViewer({ m }) {
  const act = useActions();
  useBack(true, BACK.story, () => act.close());
  const [groups, setGroups] = useState(m.groups);
  const [pos, setPos] = useState({ pi: m.pi, si: m.si, run: 0 }); // run: 같은 스토리를 처음부터 다시 재생할 때 올림
  const [cmts, setCmts] = useState(false);
  const [fx, setFx] = useState([]); // 반응 이모지 날아가는 효과
  const [heart, setHeart] = useState(0); // 좋아요 하트 효과
  const [, bump] = useState(0);
  const [imgFallback, setImgFallback] = useState(false);
  const replyRef = useRef(null);
  const bar = useRef(null),
    vidRef = useRef(null),
    timers = useRef({ raf: 0, to: 0 }).current;
  const g = groups[pos.pi],
    s = g && g.list[pos.si];
  const svThumb = useVideoThumb(s && s.vid ? s.src : null, s && s.vid ? s.poster : null, null); // 썸네일 없으면 첫 장면
  const stop = () => {
    cancelAnimationFrame(timers.raf);
    clearTimeout(timers.to);
    timers.raf = timers.to = 0;
  };

  const goTo = (dp, ds) => {
    // dp: 사람 이동, ds: 스토리 이동
    stop();
    let { pi, si } = pos;
    if (ds) {
      si += ds;
      const list = groups[pi].list;
      if (si >= list.length) {
        pi++;
        si = 0;
      } else if (si < 0) {
        pi--;
        si = pi >= 0 ? groups[pi].list.length - 1 : 0;
      }
    }
    if (dp) {
      pi += dp;
      si = 0;
    }
    if (pi < 0) return setPos(p => ({ pi: 0, si: 0, run: p.run + 1 }));
    if (pi >= groups.length) return act.close();
    setPos(p => ({ pi, si: Math.max(0, si), run: p.run + 1 }));
  };
  const goRef = useRef(goTo);
  goRef.current = goTo;

  // 스토리가 바뀔 때마다: 본 것으로 표시, 다음 사진 미리 받기, 진행 막대 시작
  useEffect(() => {
    if (!s) {
      act.close();
      return;
    }
    setImgFallback(false);
    setFx([]);
    act.seen(s.id);
    const nxt = g.list[pos.si + 1] || (groups[pos.pi + 1] || { list: [] }).list[0];
    if (nxt && !nxt.vid) {
      const im = new Image();
      im.src = nxt.imgSrc;
    }
    if (bar.current) bar.current.style.width = '0%';
    if (s.vid) {
      const v = vidRef.current;
      if (v) v.play().catch(() => {});
      return stop;
    }
    if (cmts) return stop;
    const start = () => {
      const t0 = performance.now(),
        DUR = 5000;
      const tick = now => {
        const p = Math.min(1, (now - t0) / DUR);
        if (bar.current) bar.current.style.width = p * 100 + '%';
        if (p < 1) timers.raf = requestAnimationFrame(tick);
        else goRef.current(0, 1);
      };
      timers.raf = requestAnimationFrame(tick);
    };
    const im = document.querySelector('.sv-ov .sv-media img');
    if (im && im.complete && im.naturalWidth)
      start(); // 이미 받아둔 사진
    else if (im) {
      timers.to = setTimeout(start, 8000);
      im.addEventListener(
        'load',
        () => {
          clearTimeout(timers.to);
          start();
        },
        { once: true },
      );
    } else start();
    return stop;
  }, [pos.pi, pos.si, pos.run, cmts]);
  useEffect(() => stop, []);

  if (!s) return null;
  const info = act.info(s.id); // { liked, likeN, cmtN } 지금 값
  const like = () => {
    const was = info.liked;
    act.like(s.id);
    if (!was) {
      setHeart(h => h + 1);
      setTimeout(() => setHeart(h => h - 1), 800);
    }
    bump(x => x + 1);
  };
  const react = e => {
    const id = Date.now() + Math.random();
    setFx(f => [...f, { id, e }]);
    setTimeout(() => setFx(f => f.filter(x => x.id !== id)), 1100);
    act.react(s.id, e);
  };
  const sendReply = async () => {
    const inp = replyRef.current,
      t = inp.value.trim();
    if (!t) return;
    inp.value = '';
    inp.blur();
    await act.reply(s.id, t);
  };
  const del = async () => {
    stop(); // 묻는 동안 다음 스토리로 넘어가지 않게
    if (!(await ask('이 스토리를 삭제할까요?', { ok: '삭제', bad: true }))) return setPos(p => ({ ...p, run: p.run + 1 }));
    const ng = await act.del(s.id); // 새 묶음 (이 사람 스토리가 없으면 null)
    const still = ng && ng.find(x => x.phone === g.phone);
    if (!still) return act.close();
    setGroups(ng);
    setPos(p => ({ pi: ng.indexOf(still), si: p.si >= still.list.length ? 0 : p.si, run: p.run + 1 }));
  };
  return (
    <>
      <div className="sv-bars">
        {g.list.map((_, i) => (
          <div key={i} className="sv-bar">
            <i ref={i === pos.si ? bar : null} style={{ width: (i < pos.si ? 100 : 0) + '%' }} />
          </div>
        ))}
      </div>
      <div
        className="sv-hd"
        onClick={e => {
          if (e.target.closest('.sv-x')) return;
          act.close();
          act.profile(s.uid);
        }}
      >
        <Avatar uid={s.av.uid} url={s.av.url} name={s.av.name} cls="av-s" />
        <b>{s.name}</b>
        <small>{s.ago} 전</small>
        <button className="sv-x" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <div className="sv-media">
        {s.vid ? (
          <video
            key={s.id}
            ref={vidRef}
            src={s.src}
            poster={svThumb || undefined}
            autoPlay
            playsInline
            webkit-playsinline=""
            onTimeUpdate={e => {
              const v = e.currentTarget;
              if (v.duration && bar.current) bar.current.style.width = (v.currentTime / v.duration) * 100 + '%';
            }}
            onEnded={() => goTo(0, 1)}
          />
        ) : (
          <img
            key={s.id + (imgFallback ? 'o' : '')}
            src={imgFallback ? s.src : s.imgSrc}
            onError={() => {
              if (!imgFallback) setImgFallback(true);
            }}
            alt=""
          />
        )}
        {s.caption ? <div className="sv-cap">{s.caption}</div> : null}
        <div className="sv-nav">
          <div data-nav="prev" onClick={() => goTo(0, -1)} />
          <div data-nav="next" onClick={() => goTo(0, 1)} />
        </div>
        {fx.map(f => (
          <div key={f.id} className="sv-rxfx">
            {f.e}
          </div>
        ))}
      </div>
      <div className="sv-foot">
        {s.mine ? (
          <div className="sv-mine">
            <button
              className="sv-cmtbtn"
              onClick={() => {
                stop();
                setCmts(true);
              }}
            >
              💬 댓글 {info.cmtN}
            </button>
            <span className="sv-cnt">❤️ {info.likeN}</span>
            <button className="sv-del" onClick={del}>
              🗑️ 삭제
            </button>
          </div>
        ) : (
          <>
            <div className="sv-rxs">
              {m.rx.map(e => (
                <button key={e} className="sv-rx" data-e={e} onClick={() => react(e)}>
                  {e}
                </button>
              ))}
            </div>
            <div className="sv-inrow">
              <input
                ref={replyRef}
                className="sv-reply"
                placeholder={`${s.name}에게 메시지 보내기…`}
                maxLength={300}
                enterKeyHint="send"
                onFocus={stop}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    sendReply();
                  }
                }}
              />
              <button className="sv-send" title="보내기" onMouseDown={e => e.preventDefault()} onClick={sendReply}>
                <Icon svg={m.sendSvg} />
              </button>
              <button
                className="sv-cmtbtn ic"
                title="댓글"
                onClick={() => {
                  stop();
                  setCmts(true);
                }}
              >
                💬{info.cmtN ? <i>{info.cmtN}</i> : null}
              </button>
              <button className={'sv-like ' + (info.liked ? 'on' : '')} title="좋아요" onClick={like}>
                {info.liked ? '❤️' : '🤍'}
                {heart > 0 ? <span className="sv-heartfx">❤️</span> : null}
              </button>
            </div>
          </>
        )}
      </div>
      {cmts ? (
        <Comments
          s={s}
          m={m}
          onClose={() => {
            setCmts(false);
            setPos(p => ({ ...p, run: p.run + 1 }));
          }}
        />
      ) : null}
    </>
  );
}
