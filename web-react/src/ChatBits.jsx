import { useRef, useEffect, useState, useLayoutEffect, useMemo, memo } from 'react';
import { useActions, ActionsCtx } from './actions.js';
import { useBack, BACK } from './backstack.js';
import { profProps } from './profile.js';
import { RoomAvatar } from './chatShared.jsx';
import { Icon } from './Icon.jsx';
import { NamoLive } from './NamoLive.jsx';

// 채팅 탭의 작은 조각들: 상단 헤더(받은편지함/대화방), 답장 바, 입력 중 표시, 스티커 패널

/* ----- 나모 방 위쪽: 가운데에 살아 움직이는 나모, 이름표 아래에 지금 하는 일 ----- */
const THINK = ['곰곰이 생각하는 중', '더 알아보는 중', '답을 적는 중'];
function NamoHead({ m }) {
  const act = useActions(),
    a = m.ai;
  const [say, setSay] = useState('hi'), // 잠깐 하는 몸짓: 인사·말하기·기뻐하기
    [hear, setHear] = useState(false),
    [n, setN] = useState(0),
    was = useRef(a.busy),
    think = a.doing === THINK[0];
  useEffect(() => {
    const t = setTimeout(() => setSay(''), 2300);
    return () => clearTimeout(t);
  }, []);
  // 답이 도착하면: 말하고 → 웃음 (급한 상황 안내에는 웃거나 뛰지 않음)
  useEffect(() => {
    const end = was.current && !a.busy;
    was.current = a.busy;
    if (a.busy) setSay('');
    if (!end || a.calm) return;
    setSay('talk');
    const t = setTimeout(() => setSay('joy'), 1500),
      u = setTimeout(() => setSay(''), 2900);
    return () => {
      clearTimeout(t);
      clearTimeout(u);
    };
  }, [a.busy, a.calm]);
  // 글을 쓰는 동안에는 귀 기울여 들음
  useEffect(() => {
    const el = document.getElementById('chatIn');
    if (!el) return;
    const f = () => setHear(!!el.value.trim());
    el.addEventListener('input', f);
    return () => el.removeEventListener('input', f);
  }, []);
  useEffect(() => {
    if (a.busy) setHear(false);
    setN(0);
    if (!think || !a.busy) return;
    const t = setInterval(() => setN(x => Math.min(x + 1, THINK.length - 1)), 2400);
    return () => clearInterval(t);
  }, [a.busy, a.doing]);
  const doing = think ? THINK[n] : a.doing || '답을 적는 중';
  const mood = a.busy ? (/찾|알아보|넘겨|살펴|추리|훑/.test(doing) ? 'find' : 'think') : a.calm ? 'calm' : say || (hear ? 'listen' : 'idle');
  return (
    <div className={'nh' + (a.boy ? ' boy' : '')}>
      <button type="button" className="nh-b" id="chBack" aria-label="뒤로" onClick={() => act.back()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <div className="nh-c">
        <span className="nh-f">
          <NamoLive mood={mood} onClick={() => !a.busy && !a.calm && (setSay('joy'), setTimeout(() => setSay(''), 1500))} />
        </span>
        <span className="nh-n" role="status">
          <b>
            나모 <i className="ai-tag">AI</i>
          </b>
          <small className={a.busy ? 'on' : ''}>
            <span>{a.busy ? doing : ''}</span>
          </small>
        </span>
      </div>
      <button type="button" className="nh-b" id="aiInfo" title="나모 설정" aria-label="나모 설정" onClick={() => act.info()}>
        <Icon svg={m.infoSvg} />
      </button>
    </div>
  );
}

/* ----- 채팅 상단 헤더 ----- */
export function ChatHead({ m }) {
  const act = useActions();
  if (m.view === 'inbox')
    return (
      <>
        <div className="ch-top">
          <h3>메시지</h3>
          <span className="inbox-tabs" id="inboxTabs">
            <button type="button" className={m.filter === 'all' ? 'on' : ''} data-if="all" onClick={() => act.filter('all')}>
              전체
            </button>{' '}
            <button type="button" className={m.filter === 'unread' ? 'on' : ''} data-if="unread" onClick={() => act.filter('unread')}>
              안읽음
              {m.unread ? (
                <>
                  {' '}
                  <i>{m.unread > 99 ? '99+' : m.unread}</i>
                </>
              ) : null}
            </button>
          </span>
          <button className="icon ch-new desk-only" id="chNew" title="새 대화" onClick={() => act.newChat()}>
            <Icon svg={m.newSvg} />
          </button>
        </div>
        <div className="ppl" id="ppl">
          {m.ppl.map(p => (
            <span key={p.uid} className={p.on ? 'on' : ''} title={p.chon} {...profProps(p.uid)} style={{ cursor: 'pointer' }}>
              {p.url ? <img className="av-xs" src={p.url} alt="" /> : null}
              {p.nick}
            </span>
          ))}
        </div>
      </>
    );
  if (m.view === 'ai') return <NamoHead m={m} />;
  const r = m.room,
    prof = r.peerUid ? profProps(r.peerUid) : null;
  const info = () => act.info();
  return (
    <div className="ch-top">
      <button className="ch-back" id="chBack" onClick={() => act.back()}>
        ‹
      </button>
      <span {...(prof || { id: 'chInfo2', onClick: info })}>
        <RoomAvatar a={r.av} />
      </span>
      <div className="ch-tt" {...(prof || { id: 'chInfo3', onClick: info })}>
        <b>{r.name}</b>
        {r.family ? (
          <small id="onTitle">{r.onTitle}</small>
        ) : r.dm ? (
          <small>{r.online ? <span className="onl">● 지금 접속 중</span> : '1:1 메시지'}</small>
        ) : (
          <small>
            {r.count}명 · {r.onCount}명 접속 중
          </small>
        )}
      </div>
      <span className="ch-acts">
        {r.canInvite ? (
          <button className="icon ch-info" id="chInv" title="대화상대 초대" onClick={() => act.invite()}>
            <Icon svg={m.invSvg} />
          </button>
        ) : null}
        <button className="icon ch-info" id="chInfo" title="대화방 정보" onClick={info}>
          <Icon svg={m.infoSvg} />
        </button>
      </span>
    </div>
  );
}

/* ----- 답장 바 ----- */
export function ReplyBar({ m }) {
  const act = useActions();
  return (
    <div className="rb-in">
      <div className="rb-tx">
        <b>{m.name}님에게 답장</b>
        <span>{m.text}</span>
      </div>
      <button type="button" id="rbX" aria-label="취소" onClick={() => act.cancel()}>
        ✕
      </button>
    </div>
  );
}

/* ----- 입력 중 표시 ----- */
export function Typing({ m }) {
  return (
    <>
      <span className="td">
        <i />
        <i />
        <i />
      </span>{' '}
      {m.names.slice(0, 2).join(', ')}
      {m.names.length > 2 ? ` 외 ${m.names.length - 2}명` : ''}님이 입력 중
    </>
  );
}

/* ----- 묶음 고르는 줄: 옆으로 밀어서 보고, 꾹 눌러 끌면 순서가 바뀜(나에게만) ----- */
const HOLD = 380,
  EDGE = 40;
function PackTabs({ packs, cur }) {
  const act = useActions(),
    box = useRef(null),
    st = useRef({}),
    [ord, setOrd] = useState(null),
    [drag, setDrag] = useState(null);
  const list = ord ? [...ord.map(id => packs.find(p => p.id === id)).filter(Boolean), ...packs.filter(p => !ord.includes(p.id))] : packs;
  const live = useRef(null);
  live.current = { ids: list.map(p => p.id), act };
  const btn = id => [...box.current.children].find(b => b.dataset.pack === id);
  // 끄는 것은 손가락을 따라가고, 나머지는 자리를 비켜 줌
  const place = () => {
    const s = st.current,
      el = s.id && btn(s.id);
    if (!el) return;
    const r = box.current.getBoundingClientRect();
    el.style.transform = `translateX(${s.x - r.left + box.current.scrollLeft - (el.offsetLeft - box.current.offsetLeft) - el.offsetWidth / 2}px) scale(1.18)`;
  };
  const settle = () => {
    const s = st.current,
      r = box.current.getBoundingClientRect(),
      x = s.x - r.left + box.current.scrollLeft + box.current.offsetLeft,
      ids = live.current.ids.filter(i => i !== s.id);
    let n = 0;
    for (const id of ids) {
      const el = btn(id),
        mid = el.offsetLeft + el.offsetWidth / 2;
      if (x > mid) n++;
    }
    ids.splice(n, 0, s.id);
    if (ids.join() !== live.current.ids.join()) setOrd(ids);
    place();
  };
  useLayoutEffect(() => {
    if (drag) place();
  }, [ord, drag]);
  useEffect(() => {
    const el = box.current,
      s = st.current;
    const stop = () => {
      clearTimeout(s.t);
      cancelAnimationFrame(s.raf);
      s.t = 0;
    };
    const roll = () => {
      if (!s.id) return;
      const r = el.getBoundingClientRect(),
        d = s.x < r.left + EDGE ? -6 : s.x > r.right - EDGE ? 6 : 0;
      if (d) {
        const was = el.scrollLeft;
        el.scrollLeft += d;
        if (el.scrollLeft !== was) settle();
      }
      s.raf = requestAnimationFrame(roll);
    };
    const pick = id => {
      clearTimeout(s.t);
      s.t = 0;
      s.m = null;
      if (live.current.ids.length < 2) return;
      s.id = id;
      s.moved = true;
      setDrag(id);
      setOrd(live.current.ids);
      s.raf = requestAnimationFrame(roll);
    };
    const down = (id, x, y) => {
      stop();
      s.x = s.x0 = x;
      s.y0 = y;
      s.t = setTimeout(() => {
        navigator.vibrate?.(15);
        pick(id);
      }, HOLD);
    };
    const move = (x, y, e) => {
      if (s.id) {
        if (e.cancelable) e.preventDefault();
        s.x = x;
        settle();
      } else if (s.t && Math.hypot(x - s.x0, y - s.y0) > 8) stop();
    };
    const up = ok => {
      stop();
      if (!s.id) return;
      const b = btn(s.id);
      if (b) b.style.transform = '';
      s.id = null;
      setDrag(null);
      if (ok) live.current.act.stkOrder(live.current.ids);
      setOrd(null);
      setTimeout(() => {
        s.moved = false;
      }, 350);
    };
    const of = e => {
      const b = e.target.closest && e.target.closest('[data-pack]');
      return b && b.dataset.pack;
    };
    const ts = e => {
      if (e.touches.length > 1) return up(false);
      s.moved = false;
      const id = of(e);
      if (id) down(id, e.touches[0].clientX, e.touches[0].clientY);
    };
    const tm = e => move(e.touches[0].clientX, e.touches[0].clientY, e),
      te = e => {
        if (s.id && e.cancelable) e.preventDefault();
        up(true);
      },
      tc = () => up(false);
    const md = e => {
        if (e.button || e.sourceCapabilities?.firesTouchEvents) return;
        s.moved = false;
        const id = of(e);
        if (!id) return;
        s.x = s.x0 = e.clientX;
        s.y0 = e.clientY;
        s.m = id;
        e.preventDefault();
      }, // 마우스는 기다리지 않고 끌면 바로
      mm = e => {
        if (s.m && Math.abs(e.clientX - s.x0) > 5) {
          s.x = e.clientX;
          pick(s.m);
        }
        if (s.id) move(e.clientX, e.clientY, e);
      },
      mu = () => {
        s.m = null;
        up(true);
      };
    const wh = e => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    }; // 마우스 휠로 옆으로
    const cm = e => e.preventDefault();
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    el.addEventListener('touchcancel', tc);
    el.addEventListener('mousedown', md);
    addEventListener('mousemove', mm);
    addEventListener('mouseup', mu);
    el.addEventListener('wheel', wh, { passive: false });
    el.addEventListener('contextmenu', cm);
    return () => {
      stop();
      s.id = null;
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', te);
      el.removeEventListener('touchcancel', tc);
      el.removeEventListener('mousedown', md);
      el.removeEventListener('wheel', wh);
      removeEventListener('mousemove', mm);
      removeEventListener('mouseup', mu);
      el.removeEventListener('contextmenu', cm);
    };
  }, []);
  return (
    <div className={'stktabs' + (drag ? ' sorting' : '')} ref={box}>
      {list.map(p => (
        <button
          key={p.id}
          type="button"
          data-pack={p.id}
          className={[p.id === cur ? 'on' : '', p.id === drag ? 'drag' : ''].filter(Boolean).join(' ') || undefined}
          title={p.name}
          onClick={() => {
            if (!st.current.moved) act.stkTab(p.id);
          }}
        >
          <img src={p.items[0] ? p.items[0].src : ''} alt={p.name} draggable={false} />
        </button>
      ))}
    </div>
  );
}
/* ----- 스티커 패널 ----- */
// 한 번 본 묶음은 화면에 그대로 두고(숨김), 나머지도 뒤에서 하나씩 미리 불러옴 → 묶음을 누르면 바로 바뀜
const _warm = new Set();
function useWarm(packs, cur) {
  const [, tick] = useState(0);
  _warm.add(cur);
  const key = packs.map(p => p.id).join();
  useEffect(() => {
    const at = packs.findIndex(p => p.id === cur),
      order = packs
        .map((p, i) => [Math.abs(i - at), p.id])
        .sort((a, b) => a[0] - b[0])
        .map(x => x[1]); // 지금 묶음 옆부터
    let t = 0;
    const next = () => {
      const id = order.find(x => !_warm.has(x));
      if (!id || _warm.size >= 16) return;
      _warm.add(id);
      tick(n => n + 1);
      t = setTimeout(next, 260);
    };
    t = setTimeout(next, 350);
    return () => clearTimeout(t);
  }, [key, cur]);
}
const PackGrid = memo(
  function PackGrid({ p, on, box, act, hid }) {
    return (
      <div className={'stkgrid' + (on ? '' : ' off')} ref={on ? box : null}>
        {p.items.map(x => (
          <button key={x.id} type="button" data-s={x.id} onClick={() => act.pick(x.id)}>
            <img
              src={x.src}
              alt={'스티커 ' + (/^\d+$/.test(x.id) ? x.id : p.name)}
              fetchPriority={on ? 'auto' : 'low'}
              decoding={on ? 'sync' : 'async'}
            />
          </button>
        ))}
        {p.canEdit || p.canHide ? (
          <div className="stkrow">
            <span>'{p.name}'</span>
            {p.canEdit ? (
              <button type="button" className="stkedit" id={on ? 'stkEdit' : undefined} onClick={() => act.stkEdit(p.id)}>
                관리
              </button>
            ) : null}
            <button type="button" className="stkedit" data-hide={p.id} onClick={() => act.stkHide(p.id)}>
              {p.canEdit ? '숨기기' : '우리 스페이스에서 숨기기'}
            </button>
            {p.canEdit ? (
              <button type="button" className="stkedit" data-drop={p.id} onClick={() => act.stkDrop(p.id)}>
                삭제
              </button>
            ) : null}
          </div>
        ) : null}
        {hid ? (
          <button type="button" className="stkedit" data-hid="" onClick={() => act.stkHid()}>
            숨긴 묶음 {hid}개 보기
          </button>
        ) : null}
      </div>
    );
  },
  (a, b) =>
    a.on === b.on &&
    a.act === b.act &&
    a.p.name === b.p.name &&
    a.p.canEdit === b.p.canEdit &&
    a.p.canHide === b.p.canHide &&
    a.hid === b.hid &&
    a.p.items.length === b.p.items.length &&
    a.p.items.every((x, i) => x.id === b.p.items[i].id && x.src === b.p.items[i].src),
);
export function StickerPanel({ m }) {
  // 위: 묶음 고르는 줄 + ＋(추가), 아래: 스티커들
  const act = useActions();
  const cur = m.packs.find(p => p.id === m.cur) || m.packs[0],
    grid = useRef(null);
  useWarm(m.packs, cur.id);
  useLayoutEffect(() => {
    if (grid.current) grid.current.scrollTop = 0;
  }, [cur.id]);
  return (
    <>
      <div className="stkhead">
        <PackTabs packs={m.packs} cur={cur.id} />
        {m.canAdd ? (
          <button type="button" className="stkadd" id="stkAdd" title="스티커 추가" aria-label="스티커 추가" onClick={() => act.stkAdd()}>
            ＋
          </button>
        ) : null}
      </div>
      {m.packs
        .filter(p => p.id === cur.id || _warm.has(p.id))
        .map(p => (
          <PackGrid key={p.id} p={p} on={p.id === cur.id} box={grid} act={act} hid={m.hid || 0} />
        ))}
    </>
  );
}

/* ----- 댓글창의 이모티콘 (채팅과 같은 방식): 버튼을 누르면 키보드 자리에 창이 뜨고, 고르면 입력칸 위에 크게 미리보기, '게시'로 올림 -----
   input: 글 쓰는 칸의 ref. 돌려주는 것: btn(버튼) · prev(미리보기) · panel(창) · pick(고른 것) · clear() · put(id) · focused(입력칸을 누름) */
export const STK_ONLY = '(이모티콘)'; // 이모티콘만 남긴 댓글의 글. 옛 버전 앱에서는 이 글로 보임
export function useStickers(input, level) {
  const act = useActions(),
    live = useRef(act);
  live.current = act;
  const [open, setOpen] = useState(false),
    [pick, setPick] = useState(null),
    [, bump] = useState(0),
    tm = useRef(0);
  const set = v => {
    clearTimeout(tm.current);
    setOpen(v);
  };
  useEffect(() => {
    const off = act.stk.sub(() => bump(n => n + 1)),
      kb = () => set(false);
    window.addEventListener('gia:kbshown', kb);
    act.stk.warm();
    return () => {
      off();
      clearTimeout(tm.current);
      window.removeEventListener('gia:kbshown', kb);
      live.current.stk.state(false);
    };
  }, []);
  useEffect(() => {
    act.stk.state(open);
  }, [open]);
  useBack(open, level + 5, () => set(false));
  const panelAct = useMemo(
    () => ({
      pick: id => setPick(id),
      stkTab: id => live.current.stk.tab(id),
      stkOrder: ids => live.current.stk.order(ids),
      stkAdd: () => live.current.stk.add(),
      stkEdit: id => live.current.stk.edit(id),
      stkHide: id => live.current.stk.hide(id),
      stkDrop: id => live.current.stk.drop(id),
      stkHid: () => live.current.stk.hid(),
    }),
    [],
  );
  const m = act.stk.model(),
    src = pick ? act.stk.src(pick) : '';
  return {
    open,
    pick,
    clear: () => setPick(null),
    put: id => setPick(id),
    close: () => set(false),
    focused: () => {
      if (!open) return;
      clearTimeout(tm.current);
      tm.current = setTimeout(() => set(false), 900);
    }, // 키보드가 실제로 뜰 때(gia:kbshown) 닫고, 안 뜨는 기기는 잠시 뒤
    btn: (
      <button
        type="button"
        className="cstk"
        title={open ? '키보드' : '이모티콘'}
        aria-label={open ? '키보드' : '이모티콘'}
        aria-expanded={open}
        onClick={() => {
          if (open) {
            if (input.current) input.current.focus();
            return;
          }
          act.stk.show();
          set(true);
        }}
      >
        <Icon svg={open ? m.kb : m.icon} />
      </button>
    ),
    prev: pick ? (
      <div className="pendbar only-stk">
        <div className="stkprev">
          <img key={src} src={src} alt="올릴 이모티콘" />
          <button type="button" aria-label="이모티콘 빼기" onClick={() => setPick(null)}>
            ✕
          </button>
        </div>
      </div>
    ) : null,
    panel: (
      <div className={'stkpanel' + (open ? '' : ' hidden')}>
        {m.packs && m.packs.length ? (
          <ActionsCtx.Provider value={panelAct}>
            <StickerPanel m={m} />
          </ActionsCtx.Provider>
        ) : null}
      </div>
    ),
  };
}
export const CmtSticker = ({ src }) => <img className="cm-stk" src={src || undefined} alt="이모티콘" loading="lazy" />;
