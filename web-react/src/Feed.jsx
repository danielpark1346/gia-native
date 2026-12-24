import { useVideoThumb } from './frames.js';
import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useActions } from './actions.js';
import { profProps } from './profile.js';
import { LinkCard } from './LinkCard.jsx';
import { usePress } from './press.js';
import { Icon } from './Icon.jsx';
import { AdSlot } from './Ads.jsx';

const stop = e => e.stopPropagation();

/* ----- 아바타 (누르면 프로필) ----- */
export function Avatar({ uid, url, name, cls = 'av', imgProps, noAct }) {
  const pp = noAct ? { 'data-u': uid } : profProps(uid);
  return url ? (
    <img className={cls} src={url} alt="" {...pp} {...imgProps} />
  ) : (
    <span className={cls} {...pp}>
      {(name || '').slice(0, 1)}
    </span>
  );
}

/* ----- 캡션: 링크는 링크로, #태그는 태그 필터 버튼으로 ----- */
const TAG_RE = /#([\p{L}\p{N}_]{1,20})/gu;
function tagParts(text, isBabyTag, keyBase) {
  const out = [];
  let last = 0,
    m,
    i = 0;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <span key={keyBase + '-t' + i++} className="hl" data-act="tag" data-c={isBabyTag(m[1]) ? 'baby' : 't:' + m[1]}>
        #{m[1]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export function Caption({ text, env }) {
  const raw = text || '',
    re = new RegExp(env.urlRe.source, 'gi'),
    out = [];
  let last = 0,
    m,
    i = 0;
  while ((m = re.exec(raw))) {
    out.push(...tagParts(raw.slice(last, m.index), env.isBabyTag, 's' + i));
    const mm = m[0].match(/^(.*?)([.,!?)\]}]*)$/),
      clean = mm[1],
      tail = mm[2] || '';
    out.push(
      <a key={'u' + i} href={env.toHref(clean)} target="_blank" rel="noopener" className="chat-link" onClick={stop}>
        {clean}
      </a>,
    );
    if (tail) out.push(tail);
    last = m.index + m[0].length;
    i++;
  }
  out.push(...tagParts(raw.slice(last), env.isBabyTag, 'e'));
  return <>{out}</>;
}

/* ----- 링크 미리보기 카드 (LinkCard.jsx가 직접 불러와 그림) ----- */
const PostLink = ({ url }) => <LinkCard url={url} cls="lp-card lp-post" onClick={stop} loading={<span className="lp-load">링크 미리보기…</span>} />;

/* ----- 투표 ----- */
function Poll({ id, poll }) {
  const act = useActions();
  if (!poll) return null;
  return (
    <div className="poll">
      <div className="poll-q">
        📊 {poll.q}
        {poll.multi ? (
          <>
            {' '}
            <small>복수선택</small>
          </>
        ) : null}
      </div>
      {poll.options.map(o => (
        <button key={o.id} className={'poll-opt-b ' + (o.voted ? 'voted' : '')} data-act="vote" data-opt={o.id} onClick={() => act.vote(id, o.id)}>
          <span className="poll-fill" style={{ width: (poll.seeRes ? o.pct : 0) + '%' }} />
          <span className="poll-t">
            {o.voted ? '✓ ' : ''}
            {o.text}
          </span>
          <span className="poll-pct">{poll.seeRes ? (poll.total ? o.pct + '%' : '') + (o.c ? ' · ' + o.c : '') : ''}</span>
        </button>
      ))}
      <div
        className="poll-total"
        {...(poll.seeRes && poll.total ? { 'data-act': 'pollvoters', style: { cursor: 'pointer' }, onClick: () => act.pollVoters(id) } : {})}
      >
        {poll.seeRes
          ? poll.total
            ? `${poll.total}명 참여 · 누가 투표했는지 보기 ›`
            : '아직 투표가 없어요 · 먼저 참여해보세요'
          : '🔒 투표하면 결과를 볼 수 있어요'}
      </div>
    </div>
  );
}

/* ----- 피드 영상: 화면에 60% 이상 보이면 자동재생, 벗어나면 멈춤. 🔇/🔊로 소리 켜고 끄기 ----- */
let vidObs = null;
const obsOf = () =>
  vidObs ||
  (vidObs =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(
          ents =>
            ents.forEach(en => {
              const v = en.target;
              if (en.isIntersecting && en.intersectionRatio >= 0.6) v.play().catch(() => {});
              else v.pause();
            }),
          { threshold: [0, 0.6, 1] },
        ));
function FeedVideo({ s, id, idx }) {
  const act = useActions();
  const ref = useRef(null);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.setAttribute('muted', '');
    v.setAttribute('webkit-playsinline', '');
    const o = obsOf();
    if (o) o.observe(v);
    const sync = () => setMuted(v.muted);
    v.addEventListener('volumechange', sync);
    return () => {
      if (o) o.unobserve(v);
      v.removeEventListener('volumechange', sync);
    };
  }, []);
  const thumb = useVideoThumb(s.src, s.poster, ref);
  const toggle = e => {
    e.stopPropagation();
    const v = ref.current;
    v.muted = !v.muted;
    if (!v.muted) v.play().catch(() => {});
    setMuted(v.muted);
  };
  return (
    <div className="vid">
      {/* ⛶(휴대폰 전체화면) 버튼은 그대로 두고, 누르면 ⤢처럼 우리 크게 보기로 엶 (00-core _nativeFsToViewer) */}
      <video
        ref={ref}
        className="feedvid"
        src={s.src}
        poster={thumb || undefined}
        controls
        controlsList="noremoteplayback"
        disablePictureInPicture
        muted
        loop
        playsInline
        preload="metadata"
      />
      <span className="vmute" aria-hidden="true" onClick={toggle}>
        {muted ? '🔇' : '🔊'}
      </span>
      {s.dur ? <span className="dur">▶ {s.dur}</span> : null}
      <button
        type="button"
        className="vx"
        data-vexp={s.src}
        title="크게 보기 · 저장"
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
          act.openViewer(id, idx);
        }}
      >
        ⤢
      </button>
    </div>
  );
}

/* ----- 사진·영상 슬라이드 ----- */
function Slide({ s, id, idx }) {
  if (s.video) return <FeedVideo s={s} id={id} idx={idx} />;
  return (
    <img
      loading="lazy"
      alt=""
      src={s.src}
      onError={e => {
        const im = e.currentTarget;
        if (s.fallback && im.src !== s.fallback) im.src = s.fallback;
      }}
    />
  );
}

/* ----- 카드 ----- */
function CardView({ v, env, hl }) {
  const act = useActions();
  const tap = useRef({ last: 0, t: 0 }),
    popRef = useRef(null);
  const [cur, setCur] = useState(0); // 지금 보고 있는 사진 번호 (넘기면 바뀜)
  const curRef = useRef(0);
  curRef.current = cur;
  const press = usePress(() => {
    if (v.slides.length) act.longPress(v.id, Math.min(curRef.current, v.slides.length - 1));
  }); // 길게 누르면 지금 사진의 메뉴
  const onCarScroll = e => {
    // 사진 넘기면 숫자 바꾸고, 지나간 영상은 멈춤
    const c = e.currentTarget,
      i = Math.round(c.scrollLeft / Math.max(1, c.clientWidth));
    if (i !== cur) setCur(i);
    [...c.children].forEach((el, j) => {
      if (j !== i) {
        const vd = el.querySelector && el.querySelector('video');
        if (vd) vd.pause();
      }
    });
  };
  const onCarClick = e => {
    // 탭: 크게 보기 / 더블탭: 좋아요 (기존과 같은 320ms 기준)
    if (e.target.tagName !== 'IMG') return;
    const now = Date.now(),
      t = tap.current,
      img = e.target;
    if (t.last && now - t.last < 320) {
      clearTimeout(t.t);
      t.last = 0;
      const pop = popRef.current;
      if (pop) {
        pop.classList.remove('go');
        void pop.offsetWidth;
        pop.classList.add('go');
      }
      act.like(v.id, true);
    } else {
      t.last = now;
      t.t = setTimeout(() => act.openViewer(v.id, Math.max(0, [...img.parentElement.children].indexOf(img))), 330);
    }
  };
  return (
    <article
      className="card"
      data-id={v.id}
      {...press}
      style={
        hl ? (hl === 'on' ? { transition: 'box-shadow .3s', boxShadow: '0 0 0 3px var(--accent2)' } : { transition: 'box-shadow .3s' }) : undefined
      }
    >
      <div className="card-h">
        <Avatar uid={v.createdBy} url={v.avUrl} name={v.name} />
        <div {...profProps(v.createdBy)} style={{ cursor: 'pointer' }}>
          <b>{v.name}</b>
          <small>
            {v.time}
            {v.badge ? (
              <>
                {' '}
                · <span className={'vbadge ' + v.badge.cls}>{v.badge.text}</span>
              </>
            ) : null}
          </small>
        </div>
        <span className="htags">
          {v.tags.map(t => (
            <button key={t.c} className="htag" data-act="tag" data-c={t.c} onClick={() => act.tag(t.c)}>
              #{t.label}
            </button>
          ))}
        </span>
        <button className="more" data-act="menu" onClick={() => act.menu(v.id)}>
          ⋯
        </button>
      </div>
      {v.slides.length ? (
        <div className="car-w">
          <div className="car" style={{ aspectRatio: String(v.ar) }} onClick={onCarClick} onScroll={onCarScroll}>
            {v.slides.map((s, i) => (
              <Slide key={s.key} s={s} id={v.id} idx={i} />
            ))}
          </div>
          {v.slides.length > 1 ? (
            <span className="cnt">
              {Math.min(cur + 1, v.slides.length)}/{v.slides.length}
            </span>
          ) : null}
          <div className="heart-pop" ref={popRef}>
            <Icon svg={env.icons.heartFill} />
          </div>
        </div>
      ) : (
        <>
          <div className="textpost">
            <Caption text={v.caption} env={env} />
          </div>
          <PostLink url={v.linkUrl} />
        </>
      )}
      <Poll id={v.id} poll={v.poll} />
      <div className="act">
        <button data-act="like" className={'like ' + (v.liked ? 'on' : '')} title="좋아요" onClick={() => act.like(v.id)}>
          <Icon svg={env.icons.heart} />
          {v.likeN || ''}
        </button>
        <button data-act="cmt" title="댓글" onClick={() => act.comments(v.id)}>
          <Icon svg={env.icons.cmt} />
          {v.cmtN || ''}
        </button>
        <button data-act="share" className="share" title="대화방으로 보내기" onClick={() => act.share(v.id)}>
          <Icon svg={env.icons.send} />
        </button>
        <button data-act="xshare" className="share" title="공유하기" onClick={() => act.xshare(v.id)}>
          <Icon svg={env.icons.share2} />
        </button>
      </div>
      {v.likersText ? (
        <p className="likes" data-act="likers" onClick={() => act.likers(v.id)}>
          {v.likersText}
        </p>
      ) : null}
      {v.caption && v.slides.length ? (
        <>
          <p className="cap">
            <b>{v.name}</b> <Caption text={v.caption} env={env} />
          </p>
          <PostLink url={v.linkUrl} />
        </>
      ) : null}
      {v.extraTags.length ? (
        <p className="cap tagline">
          {v.extraTags.map((t, i) => (
            <Fragment key={t}>
              {i ? ' ' : ''}
              <span className="hl" data-act="tag" data-c={'t:' + t}>
                #{t}
              </span>
            </Fragment>
          ))}
        </p>
      ) : null}
      {v.cmtN ? (
        <button type="button" className="load-cmts" data-act="opencmt" onClick={() => act.comments(v.id)}>
          댓글 {v.cmtN}개 모두 보기
        </button>
      ) : (
        <button type="button" className="load-cmts dim" data-act="opencmt" onClick={() => act.comments(v.id)}>
          댓글 달기…
        </button>
      )}
    </article>
  );
}
// 카드 내용 서명(sig)이 같으면 다시 그리지 않음
const Card = memo(CardView, (a, b) => a.v.sig === b.v.sig && a.env === b.env && a.hl === b.hl);

// 앨범 영상 칸: 썸네일이 없거나 못 불러오면 첫 장면을 떠서 보여줌
function VideoCell({ c }) {
  const act = useActions(),
    ref = useRef(null),
    thumb = useVideoThumb(c.src, c.poster, ref);
  return (
    <button ref={ref} type="button" className="acell vcell" data-date={c.date} data-i={c.i} onClick={() => act.gridOpen(c.date, c.i)}>
      {thumb ? <img loading="lazy" src={thumb} alt="" /> : null}
      <i className="pv">▶</i>
    </button>
  );
}
function GridCell({ c }) {
  const act = useActions();
  if (c.kind === 'text')
    return (
      <button type="button" className="acell textcell" data-pid={c.pid} onClick={() => act.gridText(c.pid)}>
        <span>{c.text}</span>
      </button>
    );
  if (c.kind === 'video') return <VideoCell c={c} />;
  return (
    <button type="button" className="acell shim" data-date={c.date} data-i={c.i} onClick={() => act.gridOpen(c.date, c.i)}>
      <img
        decoding="async"
        src={c.src}
        alt=""
        onLoad={e => e.currentTarget.parentElement.classList.add('imgld')}
        onError={e => {
          const im = e.currentTarget;
          if (c.fallback && im.src !== c.fallback) im.src = c.fallback;
        }}
      />
      <i className="pv2" />
    </button>
  );
}

export function Feed({ model }) {
  const act = useActions();
  // 피드 그릇(#feed)의 앨범(격자) 모드 표시
  useLayoutEffect(() => {
    const box = document.getElementById('feed');
    if (box) box.classList.toggle('gridmode', model.view === 'grid');
  }, [model.view]);
  // 특정 게시물로 이동 + 잠깐 테두리 강조 (알림·프로필·날짜 보기 등에서)
  const [hl, setHl] = useState(null); // { pid, on }
  useLayoutEffect(() => {
    const f = model.focus;
    if (!f || !f.n) return;
    const el = document.querySelector(`.card[data-id="${f.pid}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: f.block || 'start' });
    if (!f.hl) return;
    setHl({ pid: f.pid, on: true });
    const t = setTimeout(() => setHl({ pid: f.pid, on: false }), f.hl);
    return () => clearTimeout(t);
  }, [model.focus && model.focus.n]);
  // 맨 아래 '더 불러오는 중'이 보이면 다음 페이지
  const moreRef = useRef(null);
  useEffect(() => {
    const el = moreRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      es => {
        if (es.some(e => e.isIntersecting)) act.loadMore();
      },
      { root: document.getElementById('main'), rootMargin: '2400px' },
    ); // 바닥 3화면쯤 전에 미리 다음 페이지
    io.observe(el);
    return () => io.disconnect();
  }, [model.hasMore, model.empty]);
  if (model.empty)
    return (
      <div className="empty">
        <div className="big">📷</div>
        {model.empty}
        <br />
        오른쪽 아래 ＋ 버튼으로 사진이나 영상을 올려보세요!
      </div>
    );
  // 캡션 속 #태그(.hl) 클릭 → 태그 필터 (카드마다 핸들러를 달지 않고 한 곳에서)
  const onClick = e => {
    const t = e.target.closest('.card .hl[data-act="tag"]');
    if (t) act.tag(t.dataset.c);
  };
  return (
    <div className="rx-feed" style={{ display: 'contents' }} onClick={onClick}>
      {model.groups.map(g => (
        <section key={g.k} id={'d-' + g.k}>
          {g.year ? (
            <div className="yearsep">
              <span>{g.year}년</span>
            </div>
          ) : null}
          {model.view === 'grid' ? (
            <h3 className="dayhead">
              {g.label}
              {g.age ? <span>{g.age}</span> : null}
            </h3>
          ) : null}{' '}
          {/* 피드: 날짜 머리줄 없음(날짜는 사진을 크게 볼 때 위에) */}
          {model.view === 'grid' ? (
            <div className="agrid">
              {g.cells.map(c => (
                <GridCell key={c.key} c={c} />
              ))}
            </div>
          ) : (
            g.items.map(it =>
              it.slot != null ? (
                <AdSlot key={'slot-' + it.slot} a={it.ad} />
              ) : (
                <Card key={it.v.id} v={it.v} env={model.env} hl={hl && hl.pid === it.v.id ? (hl.on ? 'on' : 'off') : undefined} />
              ),
            )
          )}
        </section>
      ))}
      {model.hasMore ? (
        <div id="feedMore" className="feed-more" ref={moreRef}>
          사진 더 불러오는 중…
        </div>
      ) : null}
    </div>
  );
}
