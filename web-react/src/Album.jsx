import { useState, useEffect, useRef, Fragment } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';
import { RoomAvatar } from './chatShared.jsx';
import { Icon } from './Icon.jsx';

// 앨범(메인) 탭의 작은 조각들: 아기 칩·전환 메뉴, 내 사진 칩, 스토리 줄, 태그 필터,
// 날짜로 보기 달력, 게시물 공유 시트, 업로드 진행 바, 개발자 표시줄

/* ----- 상단 아기 칩 + 나이 + 아기 전환 메뉴 ----- */
export function BabyNav({ m }) {
  const act = useActions();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    // 메뉴 밖을 누르면 닫기
    if (!open) return;
    const h = e => {
      const w = wrap.current;
      if (w && ![...w.children].some(c => c.contains(e.target))) setOpen(false);
    };
    document.addEventListener('click', h);
    return () => document.removeEventListener('click', h);
  }, [open]);
  const pick = f => () => {
    setOpen(false);
    f();
  };
  const show = open && !m.hiddenChip;
  return (
    <span ref={wrap} style={{ display: 'contents' }}>
      <button
        className={'babychip' + (m.hiddenChip ? ' hidden' : '')}
        id="babyChip"
        title="아기 선택"
        onClick={() => {
          if (!m.hasMenu) {
            act.noMenu();
            return;
          }
          setOpen(!open);
        }}
      >
        {m.baby ? (
          <>
            <img src={m.baby.img} alt="" />
            <b>{m.baby.first}</b>
            {m.hasMenu ? <span className="cv">▾</span> : null}
          </>
        ) : null}
      </button>
      <small id="babyAge" className="bage">
        {m.age}
      </small>
      <div className={'babymenu' + (show ? '' : ' hidden')} id="babyMenu">
        {show ? (
          <>
            {m.groups.map(g => (
              <Fragment key={g.fid}>
                {m.groups.length > 1 ? (
                  <div className="bm-sp">
                    {g.name} <span className="muted">· {g.mine ? '내 가족' : '초대받은 가족'}</span>
                  </div>
                ) : null}
                {g.babies.map(b => (
                  <button key={b.id} type="button" className={'bm ' + (b.on ? 'on' : '')} data-bid={b.id} onClick={pick(() => act.select(b.id))}>
                    <img src={b.img} alt="" />
                    <span>{b.first}</span>
                    {b.on ? <span className="chk">✓</span> : null}
                  </button>
                ))}
              </Fragment>
            ))}
            {m.parent ? (
              <button type="button" className="bm add" data-addbaby="" onClick={pick(act.addBaby)}>
                <span style={{ width: 30, textAlign: 'center', flex: 'none' }}>＋</span>
                <span>내 가족에 아기 추가</span>
              </button>
            ) : null}
            <button type="button" className="bm add" data-joincode="" onClick={pick(act.joinCode)}>
              <span style={{ width: 30, textAlign: 'center', flex: 'none' }}>🔗</span>
              <span>초대코드로 다른 가족 참여</span>
            </button>
            {!m.hasOwn ? (
              <button type="button" className="bm add" data-newspace="" onClick={pick(act.newSpace)}>
                <span style={{ width: 30, textAlign: 'center', flex: 'none' }}>✨</span>
                <span>내 아기 등록 (새 스페이스)</span>
              </button>
            ) : null}
            {m.dev ? (
              <>
                <div className="bm-sp">👑 개발자</div>
                <button type="button" className="bm add" data-godfams="" onClick={pick(act.godFams)}>
                  <span style={{ width: 30, textAlign: 'center', flex: 'none' }}>👁</span>
                  <span>모든 가족 보기 (읽기 전용)</span>
                </button>
                {m.godView ? (
                  <button type="button" className="bm add" data-godback="" onClick={pick(act.godBack)}>
                    <span style={{ width: 30, textAlign: 'center', flex: 'none' }}>↩</span>
                    <span>내 가족으로 돌아가기</span>
                  </button>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </span>
  );
}

/* ----- 상단 '내 이름' 칩 안의 사진 + 연필 표시 ----- */
export function MyAv({ m }) {
  return (
    <>
      {m.url ? <img className="av-s" src={m.url} alt="" /> : <span className="av-s">{m.initial}</span>}
      <i className="pen-badge">
        <svg viewBox="0 0 24 24">
          <path d="M4 20h4L18.5 9.5l-4-4L4 16z" />
          <path d="M14 6l4 4" />
        </svg>
      </i>
    </>
  );
}

/* ----- 스토리 줄 ----- */
export function Stories({ m }) {
  const act = useActions();
  const person = p => (
    <button
      key={p.phone}
      className="story"
      data-u={p.uid}
      data-mine={p.mine ? 1 : ''}
      data-story={p.hasStory ? 1 : ''}
      onClick={e => {
        if (p.mine && e.target.closest('.plus')) return act.compose();
        if (p.hasStory) return act.view(p.phone);
        if (p.mine) return act.compose();
        act.profile(p.uid);
      }}
    >
      <div className={'ring ' + p.ring}>
        {p.url ? <img src={p.url} alt="" /> : <span style={{ background: 'var(--s3)' }}>{p.nick.slice(0, 1)}</span>}
        {p.mine ? <span className="plus">+</span> : p.on ? <span className="dot" /> : null}
      </div>
      <span className="nm">{p.mine ? '내 스토리' : p.nick}</span>
    </button>
  );
  const gg = m.gg ? (
    <button key="gg" className="story gg-story" data-gg="1" onClick={() => act.gonggu()}>
      <div className={'ring gg ' + (m.gg.unseen ? 'unseen' : '')}>
        {m.gg.img ? <img src={m.gg.img} alt="" /> : <span className="gg-ic">🛍️</span>}
        <span className="gg-badge">공구</span>
      </div>
      <span className="nm">지아아빠 공구</span>
    </button>
  ) : null;
  const list = m.people.map(person);
  if (gg) list.splice(m.people.length ? 1 : 0, 0, gg); // 내 스토리 바로 다음 자리
  return <>{list}</>;
}

/* ----- 태그 필터 줄 ----- */
export function Filter({ m }) {
  const act = useActions();
  return (
    <>
      {m.items.map(it => (
        <button key={it.k} data-f={it.k} className={it.on ? 'on' : ''} onClick={() => act.pick(it.k)}>
          {it.t} <small>{it.n}</small>
        </button>
      ))}
    </>
  );
}

/* ----- 날짜로 보기 달력 (바텀시트) ----- */
export function AlbumCal({ m }) {
  const act = useActions();
  const [ym, setYm] = useState(m.start);
  const [, setGot] = useState(0);
  useEffect(() => {
    let on = true;
    act.fetch &&
      act.fetch(ym).then(ok => {
        if (on && ok) setGot(x => x + 1);
      });
    return () => {
      on = false;
    };
  }, [ym]); // 서버 결과 오면 다시 그림
  const d = act.month(ym);
  return (
    <div id="calBox">
      <div className="sheet-h">
        <h3>📅 날짜로 보기</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <div className="cal-h">
        <button id="cPrev" onClick={() => setYm(d.prev)}>
          ‹
        </button>
        <b>{d.title}</b>
        <button id="cNext" onClick={() => setYm(d.next)}>
          ›
        </button>
      </div>
      <div className="cal">
        {d.wd.map(w => (
          <div key={w} className="wd">
            {w}
          </div>
        ))}
        {Array.from({ length: d.blank }, (_, i) => (
          <div key={'b' + i} className="d blank" />
        ))}
        {d.days.map(c => (
          <div
            key={c.k}
            className={'d ' + (c.has ? 'has' : '') + ' ' + (c.today ? 'today' : '')}
            data-k={c.k}
            data-n={c.n ? c.n + '개' : undefined}
            style={{ backgroundImage: c.thumb ? `linear-gradient(rgba(0,0,0,.15),rgba(0,0,0,.25)),url('${c.thumb}')` : undefined }}
            onClick={c.has ? () => act.go(c.k) : undefined}
          >
            {c.d}
          </div>
        ))}
      </div>
      <p className="muted" style={{ textAlign: 'center' }}>
        사진·영상이 있는 날을 누르면 그 날로 이동해요
      </p>
    </div>
  );
}

/* ----- 게시물을 채팅방으로 공유 ----- */
export function PostShare({ m }) {
  const act = useActions();
  const [q, setQ] = useState('');
  const t = q.trim();
  return (
    <>
      <div className="sheet-h">
        <h3>{m.title || '누구에게 보낼까요?'}</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <input id="psSearch" placeholder="이름 검색" style={{ margin: '6px 0 10px' }} value={q} onChange={e => setQ(e.target.value)} />
      <div className="picks sendlist" id="psList">
        {m.rows.map(r => (
          <label
            key={r.room || r.phone}
            className={'pick ps-t' + (t && !r.text.includes(t) ? ' hidden' : '')}
            data-room={r.room || undefined}
            onClick={() => act.send(r.target)}
          >
            {r.roomAv ? <RoomAvatar a={r.roomAv} /> : <Avatar uid={r.av.uid} url={r.av.url} name={r.av.name} cls="av-m" />}
            <span>
              <b>{r.name}</b>
              <small>{r.sub}</small>
            </span>
            <i className="go">
              <Icon svg={m.sendSvg} />
            </i>
          </label>
        ))}
      </div>
    </>
  );
}

/* ----- 화면 아래 업로드 진행 바 ----- */
export function UpProg({ m }) {
  return (
    <>
      <span>{m.txt}</span>
      <i>
        <b style={{ width: (m.pct || 0) + '%' }} />
      </i>
    </>
  );
}

/* ----- 개발자 모드 표시줄 ----- */
export function DevBar({ m }) {
  return m.god ? (
    <>
      👑 개발자 모드 · <b>모든 권한</b> <small>바꾸기</small>
    </>
  ) : (
    <>
      🛠 개발자 모드 · <b>{m.label}</b>(으)로 보는 중 <small>바꾸기</small>
    </>
  );
}
