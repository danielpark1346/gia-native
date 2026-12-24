import { memo } from 'react';
import { useActions } from './actions.js';

// 피드 사이 광고 자리: 지아아빠 공구 카드(버튼=구매 링크, 카드=넘겨보기) / 쿠팡 파트너스 줄 광고(누르면 링크)
function GgCard({ a }) {
  const act = useActions();
  return (
    <div
      className="gg-card"
      data-ggi={a.idx}
      onClick={e => {
        e.stopPropagation();
        act.gonggu(a.idx || 0);
      }}
    >
      <div className="gg-h">
        <span className="gg-av">🛍️</span>
        <b>지아아빠 공구</b>
        <span className="gg-ad">광고</span>
        {a.dday ? <span className="gg-dd">{a.dday}</span> : null}
      </div>
      {a.image ? (
        <div className="gg-img">
          <img src={a.image} alt="" loading="lazy" />
        </div>
      ) : null}
      <div className="gg-b">
        {a.brand ? <small>{a.brand}</small> : null}
        <b>{a.title}</b>
        {a.price ? (
          <div className="gg-p">
            {a.price.off ? <em>{a.price.off}%</em> : null}
            <strong>{a.price.won}</strong>
            {a.price.off ? <s>{a.price.orig}</s> : null}
          </div>
        ) : null}
        {a.descr ? <p>{a.descr}</p> : null}
        <button
          type="button"
          className="gg-buy"
          data-ggbuy={a.idx}
          onClick={e => {
            e.stopPropagation();
            act.ggBuy(a.idx);
          }}
        >
          공구 보러가기 ›
        </button>
      </div>
    </div>
  );
}
function CpRow({ a }) {
  const act = useActions();
  return (
    <div
      className="cp-row"
      data-cpi={a.idx}
      onClick={e => {
        e.stopPropagation();
        act.cpOpen(a.idx);
      }}
    >
      <div className="cp-t">
        <small>Sponsored · 광고</small>
        <b>{a.title}</b>
        {a.descr ? (
          <p>{a.descr}</p>
        ) : a.won ? (
          <p>
            {a.won}
            {a.orig ? (
              <>
                {' '}
                · <s>{a.orig}</s>
              </>
            ) : null}
          </p>
        ) : null}
        <span className="cp-go">자세히 보기</span>
      </div>
      {a.image ? (
        <div className="cp-img">
          <img src={a.image} alt="" loading="lazy" />
        </div>
      ) : null}
      <div className="cp-n">{a.notice}</div>
    </div>
  );
}
export const AdSlot = memo(
  ({ a }) => (a.kind === 'gg' ? <GgCard a={a} /> : <CpRow a={a} />),
  (x, y) => JSON.stringify(x.a) === JSON.stringify(y.a),
);
