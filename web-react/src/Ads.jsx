import { memo } from 'react';

// 피드 사이 광고 자리: 지아아빠 공구 카드 / 쿠팡 파트너스 줄 광고 (클릭은 기존 #feed 캡처 처리기가 data-ggi·data-ggbuy·data-cpi로 받음)
function GgCard({ a }) {
  return (
    <div className="gg-card" data-ggi={a.idx}>
      <div className="gg-h"><span className="gg-av">🛍️</span><b>지아아빠 공구</b><span className="gg-ad">광고</span>{a.dday ? <span className="gg-dd">{a.dday}</span> : null}</div>
      {a.image ? <div className="gg-img"><img src={a.image} alt="" loading="lazy" /></div> : null}
      <div className="gg-b">
        {a.brand ? <small>{a.brand}</small> : null}<b>{a.title}</b>
        {a.price ? <div className="gg-p">{a.price.off ? <em>{a.price.off}%</em> : null}<strong>{a.price.won}</strong>{a.price.off ? <s>{a.price.orig}</s> : null}</div> : null}
        {a.descr ? <p>{a.descr}</p> : null}
        <button type="button" className="gg-buy" data-ggbuy={a.idx}>공구 보러가기 ›</button>
      </div>
    </div>
  );
}
function CpRow({ a }) {
  return (
    <div className="cp-row" data-cpi={a.idx}>
      <div className="cp-t"><small>Sponsored · 광고</small><b>{a.title}</b>
        {a.descr ? <p>{a.descr}</p> : a.won ? <p>{a.won}{a.orig ? <> · <s>{a.orig}</s></> : null}</p> : null}
        <span className="cp-go">자세히 보기</span></div>
      {a.image ? <div className="cp-img"><img src={a.image} alt="" loading="lazy" /></div> : null}
      <div className="cp-n">{a.notice}</div>
    </div>
  );
}
export const AdSlot = memo(({ a }) => a.kind === 'gg' ? <GgCard a={a} /> : <CpRow a={a} />, (x, y) => JSON.stringify(x.a) === JSON.stringify(y.a));
