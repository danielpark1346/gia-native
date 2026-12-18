import { memo, Fragment } from 'react';

// 기존 문자열 템플릿(cardHTML 등)과 같은 DOM을 만들어서, 기존 data-act 이벤트 위임·CSS가 그대로 동작하게 함.
// 아바타·캡션·투표처럼 헬퍼가 HTML 문자열을 주는 부분은 display:contents 래퍼로 감싸서 레이아웃 영향 없이 끼워 넣음.
const Raw = ({ html }) => (html ? <span className="rx-raw" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} /> : null);

function CardView({ v }) {
  return (
    <article className="card" data-id={v.id}>
      <div className="card-h">
        <Raw html={v.avatar} />
        <div data-act="prof" data-u={v.createdBy} style={{ cursor: 'pointer' }}>
          <b>{v.name}</b>
          <small dangerouslySetInnerHTML={{ __html: v.metaHtml }} />
        </div>
        <span className="htags">
          {v.tags.map(t => <button key={t.c} className="htag" data-act="tag" data-c={t.c}>#{t.label}</button>)}
        </span>
        <button className="more" data-act="menu">⋯</button>
      </div>
      {v.hasPhotos ? (
        <div className="car-w">
          <div className="car" style={{ aspectRatio: String(v.ar) }} dangerouslySetInnerHTML={{ __html: v.slidesHtml }} />
          {v.nPhotos > 1 ? <span className="cnt">1/{v.nPhotos}</span> : null}
          <div className="heart-pop" dangerouslySetInnerHTML={{ __html: v.heartFill }} />
        </div>
      ) : (
        <>
          <div className="textpost" dangerouslySetInnerHTML={{ __html: v.textHtml }} />
          <Raw html={v.lpHtml} />
        </>
      )}
      <Raw html={v.pollHtml} />
      <div className="act">
        <button data-act="like" className={'like ' + (v.liked ? 'on' : '')} title="좋아요"><Raw html={v.icons.heart} />{v.likeN || ''}</button>
        <button data-act="cmt" title="댓글"><Raw html={v.icons.cmt} />{v.cmtN || ''}</button>
        <button data-act="share" className="share" title="대화방으로 보내기"><Raw html={v.icons.send} /></button>
        <button data-act="xshare" className="share" title="공유하기"><Raw html={v.icons.share2} /></button>
      </div>
      {v.likersText ? <p className="likes" data-act="likers">{v.likersText}</p> : null}
      {v.capHtml ? (
        <>
          <p className="cap"><b>{v.name}</b> <Raw html={v.capHtml} /></p>
          <Raw html={v.lpHtml} />
        </>
      ) : null}
      {v.extraTags.length ? (
        <p className="cap tagline">
          {v.extraTags.map((t, i) => <Fragment key={t}>{i ? ' ' : ''}<span className="hl" data-act="tag" data-c={'t:' + t}>#{t}</span></Fragment>)}
        </p>
      ) : null}
      {v.cmtN
        ? <button type="button" className="load-cmts" data-act="opencmt">댓글 {v.cmtN}개 모두 보기</button>
        : <button type="button" className="load-cmts dim" data-act="opencmt">댓글 달기…</button>}
    </article>
  );
}
// 카드 내용 서명(sig)이 같으면 다시 그리지 않음 → 좋아요 하나 눌러도 그 카드만 DOM 갱신
const Card = memo(CardView, (a, b) => a.v.sig === b.v.sig);

const Slot = memo(({ html }) => <Raw html={html} />, (a, b) => a.html === b.html);

function GridCell({ c }) {
  if (c.kind === 'text') return <button type="button" className="acell textcell" data-pid={c.pid}><span>{c.text}</span></button>;
  if (c.kind === 'video') return (
    <button type="button" className="acell vcell" data-date={c.date} data-i={c.i}>
      {c.poster ? <img loading="lazy" src={c.poster} alt="" /> : null}<i className="pv">▶</i>
    </button>
  );
  return (
    <button type="button" className="acell shim" data-date={c.date} data-i={c.i}>
      <img loading="lazy" src={c.src} alt="" data-fallback={c.fallback}
        onLoad={e => e.currentTarget.parentElement.classList.add('imgld')}
        onError={e => { const im = e.currentTarget; if (im.dataset.fallback && im.src !== im.dataset.fallback) im.src = im.dataset.fallback; }} />
      <i className="pv2" />
    </button>
  );
}

function DayHead({ g }) {
  return <h3 className="dayhead">{g.label}{g.age ? <span>{g.age}</span> : null}</h3>;
}

export function Feed({ model }) {
  if (model.emptyHtml) return <div className="empty" dangerouslySetInnerHTML={{ __html: model.emptyHtml }} />;
  return (
    <>
      {model.groups.map(g => (
        <section key={g.k} id={'d-' + g.k}>
          <DayHead g={g} />
          {model.view === 'grid'
            ? <div className="agrid">{g.cells.map(c => <GridCell key={c.key} c={c} />)}</div>
            : g.items.map(it => it.slot != null
              ? <Slot key={'slot-' + it.slot} html={it.html} />
              : <Card key={it.v.id} v={it.v} />)}
        </section>
      ))}
      {model.hasMore ? <div id="feedMore" className="feed-more">사진 더 불러오는 중…</div> : null}
    </>
  );
}
