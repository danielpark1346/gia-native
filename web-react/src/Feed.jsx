import { memo, Fragment, useRef } from 'react';
import { useActions } from './actions.js';

// 아이콘(SVG 문자열)·공개범위 배지처럼 고정된 작은 조각만 문자열로 끼워 넣음
const Raw = ({ html }) => (html ? <span className="rx-raw" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} /> : null);
const stop = e => e.stopPropagation();

/* ----- 아바타 (누르면 프로필: 앱 전체 공용 data-act="prof" 처리기가 받음) ----- */
export function Avatar({ uid, url, name, cls = 'av' }) {
  return url
    ? <img className={cls} src={url} alt="" data-act="prof" data-u={uid} />
    : <span className={cls} data-act="prof" data-u={uid}>{(name || '').slice(0, 1)}</span>;
}

/* ----- 캡션: 링크는 링크로, #태그는 태그 필터 버튼으로 ----- */
const TAG_RE = /#([\p{L}\p{N}_]{1,20})/gu;
function tagParts(text, isBabyTag, keyBase) {
  const out = []; let last = 0, m, i = 0;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<span key={keyBase + '-t' + i++} className="hl" data-act="tag" data-c={isBabyTag(m[1]) ? 'baby' : 't:' + m[1]}>#{m[1]}</span>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export function Caption({ text, env }) {
  const raw = text || '', re = new RegExp(env.urlRe.source, 'gi'), out = [];
  let last = 0, m, i = 0;
  while ((m = re.exec(raw))) {
    out.push(...tagParts(raw.slice(last, m.index), env.isBabyTag, 's' + i));
    const mm = m[0].match(/^(.*?)([.,!?)\]}]*)$/), clean = mm[1], tail = mm[2] || '';
    out.push(<a key={'u' + i} href={env.toHref(clean)} target="_blank" rel="noopener" className="chat-link" onClick={stop}>{clean}</a>);
    if (tail) out.push(tail);
    last = m.index + m[0].length; i++;
  }
  out.push(...tagParts(raw.slice(last), env.isBabyTag, 'e'));
  return <>{out}</>;
}

/* ----- 링크 미리보기 카드 (내용은 기존 hydrateLinkPreviews가 채움) ----- */
const LinkCard = ({ url }) => url ? (
  <a className="lp-card lp-post" data-lp={url} href={url} target="_blank" rel="noopener" onClick={stop}>
    <div className="lp-body"><span className="lp-load">링크 미리보기…</span></div>
  </a>) : null;

/* ----- 투표 ----- */
function Poll({ id, poll }) {
  const act = useActions();
  if (!poll) return null;
  return (
    <div className="poll">
      <div className="poll-q">📊 {poll.q}{poll.multi ? <> <small>복수선택</small></> : null}</div>
      {poll.options.map(o => (
        <button key={o.id} className={'poll-opt-b ' + (o.voted ? 'voted' : '')} data-act="vote" data-opt={o.id} onClick={() => act.vote(id, o.id)}>
          <span className="poll-fill" style={{ width: (poll.seeRes ? o.pct : 0) + '%' }} />
          <span className="poll-t">{o.voted ? '✓ ' : ''}{o.text}</span>
          <span className="poll-pct">{poll.seeRes ? (poll.total ? o.pct + '%' : '') + (o.c ? ' · ' + o.c : '') : ''}</span>
        </button>
      ))}
      <div className="poll-total" {...(poll.seeRes && poll.total ? { 'data-act': 'pollvoters', style: { cursor: 'pointer' }, onClick: () => act.pollVoters(id) } : {})}>
        {poll.seeRes ? (poll.total ? `${poll.total}명 참여 · 누가 투표했는지 보기 ›` : '아직 투표가 없어요 · 먼저 참여해보세요') : '🔒 투표하면 결과를 볼 수 있어요'}
      </div>
    </div>
  );
}

/* ----- 사진·영상 슬라이드 ----- */
function Slide({ s, id, idx }) {
  const act = useActions();
  if (s.video) return (
    <div className="vid">
      <video className="feedvid" src={s.src} poster={s.poster || undefined} controls muted loop playsInline preload="metadata"
        ref={v => { if (v) { v.muted = true; v.setAttribute('muted', ''); v.setAttribute('webkit-playsinline', ''); } }} />
      <span className="vmute" aria-hidden="true">🔇</span>
      {s.dur ? <span className="dur">▶ {s.dur}</span> : null}
      <button type="button" className="vx" data-vexp={s.src} title="크게 보기 · 저장" onClick={e => { e.preventDefault(); e.stopPropagation(); act.openViewer(id, idx); }}>⤢</button>
    </div>
  );
  return <img loading="lazy" alt="" src={s.src} onError={e => { const im = e.currentTarget; if (s.fallback && im.src !== s.fallback) im.src = s.fallback; }} />;
}

/* ----- 카드 ----- */
function CardView({ v, env }) {
  const act = useActions();
  const tap = useRef({ last: 0, t: 0 }), popRef = useRef(null);
  const onCarClick = e => {   // 탭: 크게 보기 / 더블탭: 좋아요 (기존과 같은 320ms 기준)
    if (e.target.tagName !== 'IMG') return;
    const now = Date.now(), t = tap.current, img = e.target;
    if (t.last && now - t.last < 320) {
      clearTimeout(t.t); t.last = 0;
      const pop = popRef.current; if (pop) { pop.classList.remove('go'); void pop.offsetWidth; pop.classList.add('go'); }
      act.like(v.id, true);
    } else {
      t.last = now;
      t.t = setTimeout(() => act.openViewer(v.id, Math.max(0, [...img.parentElement.children].indexOf(img))), 330);
    }
  };
  return (
    <article className="card" data-id={v.id}>
      <div className="card-h">
        <Avatar uid={v.createdBy} url={v.avUrl} name={v.name} />
        <div data-act="prof" data-u={v.createdBy} style={{ cursor: 'pointer' }}>
          <b>{v.name}</b>
          <small>{v.time}{v.badgeHtml ? <> · <Raw html={v.badgeHtml} /></> : null}</small>
        </div>
        <span className="htags">
          {v.tags.map(t => <button key={t.c} className="htag" data-act="tag" data-c={t.c} onClick={() => act.tag(t.c)}>#{t.label}</button>)}
        </span>
        <button className="more" data-act="menu" onClick={() => act.menu(v.id)}>⋯</button>
      </div>
      {v.slides.length ? (
        <div className="car-w">
          <div className="car" style={{ aspectRatio: String(v.ar) }} onClick={onCarClick}>
            {v.slides.map((s, i) => <Slide key={s.key} s={s} id={v.id} idx={i} />)}
          </div>
          {v.slides.length > 1 ? <span className="cnt">1/{v.slides.length}</span> : null}
          <div className="heart-pop" ref={popRef}><Raw html={env.icons.heartFill} /></div>
        </div>
      ) : (
        <>
          <div className="textpost"><Caption text={v.caption} env={env} /></div>
          <LinkCard url={v.linkUrl} />
        </>
      )}
      <Poll id={v.id} poll={v.poll} />
      <div className="act">
        <button data-act="like" className={'like ' + (v.liked ? 'on' : '')} title="좋아요" onClick={() => act.like(v.id)}><Raw html={env.icons.heart} />{v.likeN || ''}</button>
        <button data-act="cmt" title="댓글" onClick={() => act.comments(v.id)}><Raw html={env.icons.cmt} />{v.cmtN || ''}</button>
        <button data-act="share" className="share" title="대화방으로 보내기" onClick={() => act.share(v.id)}><Raw html={env.icons.send} /></button>
        <button data-act="xshare" className="share" title="공유하기" onClick={() => act.xshare(v.id)}><Raw html={env.icons.share2} /></button>
      </div>
      {v.likersText ? <p className="likes" data-act="likers" onClick={() => act.likers(v.id)}>{v.likersText}</p> : null}
      {v.caption && v.slides.length ? (
        <>
          <p className="cap"><b>{v.name}</b> <Caption text={v.caption} env={env} /></p>
          <LinkCard url={v.linkUrl} />
        </>
      ) : null}
      {v.extraTags.length ? (
        <p className="cap tagline">
          {v.extraTags.map((t, i) => <Fragment key={t}>{i ? ' ' : ''}<span className="hl" data-act="tag" data-c={'t:' + t}>#{t}</span></Fragment>)}
        </p>
      ) : null}
      {v.cmtN
        ? <button type="button" className="load-cmts" data-act="opencmt" onClick={() => act.comments(v.id)}>댓글 {v.cmtN}개 모두 보기</button>
        : <button type="button" className="load-cmts dim" data-act="opencmt" onClick={() => act.comments(v.id)}>댓글 달기…</button>}
    </article>
  );
}
// 카드 내용 서명(sig)이 같으면 다시 그리지 않음
const Card = memo(CardView, (a, b) => a.v.sig === b.v.sig && a.env === b.env);

const Slot = memo(({ html }) => <Raw html={html} />, (a, b) => a.html === b.html);

function GridCell({ c }) {
  const act = useActions();
  if (c.kind === 'text') return <button type="button" className="acell textcell" data-pid={c.pid} onClick={() => act.gridText(c.pid)}><span>{c.text}</span></button>;
  if (c.kind === 'video') return (
    <button type="button" className="acell vcell" data-date={c.date} data-i={c.i} onClick={() => act.gridOpen(c.date, c.i)}>
      {c.poster ? <img loading="lazy" src={c.poster} alt="" /> : null}<i className="pv">▶</i>
    </button>
  );
  return (
    <button type="button" className="acell shim" data-date={c.date} data-i={c.i} onClick={() => act.gridOpen(c.date, c.i)}>
      <img loading="lazy" src={c.src} alt=""
        onLoad={e => e.currentTarget.parentElement.classList.add('imgld')}
        onError={e => { const im = e.currentTarget; if (c.fallback && im.src !== c.fallback) im.src = c.fallback; }} />
      <i className="pv2" />
    </button>
  );
}

export function Feed({ model }) {
  const act = useActions();
  if (model.emptyHtml) return <div className="empty" dangerouslySetInnerHTML={{ __html: model.emptyHtml }} />;
  // 캡션 속 #태그(.hl) 클릭 → 태그 필터 (카드마다 핸들러를 달지 않고 한 곳에서)
  const onClick = e => { const t = e.target.closest('.card .hl[data-act="tag"]'); if (t) act.tag(t.dataset.c); };
  return (
    <div className="rx-feed" style={{ display: 'contents' }} onClick={onClick}>
      {model.groups.map(g => (
        <section key={g.k} id={'d-' + g.k}>
          <h3 className="dayhead">{g.label}{g.age ? <span>{g.age}</span> : null}</h3>
          {model.view === 'grid'
            ? <div className="agrid">{g.cells.map(c => <GridCell key={c.key} c={c} />)}</div>
            : g.items.map(it => it.slot != null
              ? <Slot key={'slot-' + it.slot} html={it.html} />
              : <Card key={it.v.id} v={it.v} env={model.env} />)}
        </section>
      ))}
      {model.hasMore ? <div id="feedMore" className="feed-more">사진 더 불러오는 중…</div> : null}
    </div>
  );
}
