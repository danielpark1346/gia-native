import { useState, useEffect } from 'react';

// 링크 미리보기 카드: 주소의 제목·사진·설명을 직접 불러와 그린다 (피드·채팅 공용).
// 사진이 없거나 불러오는 중이어도 카드 크기는 늘 같음.
// 불러오는 함수는 앱이 setLinkFetcher로 한 번 넘겨줌 (기존 getLinkPreview, 결과 캐시 포함)
let fetcher = null;
const done = new Map(); // url → 미리보기 결과(null = 없음)
export const setLinkFetcher = fn => {
  fetcher = fn;
};

export function LinkCard({ url, cls = 'lp-card', loading, onClick }) {
  const [d, setD] = useState(() => (done.has(url) ? done.get(url) : undefined));
  const [imgBad, setImgBad] = useState(false);
  useEffect(() => {
    if (!url || d !== undefined || !fetcher) return;
    let dead = false;
    Promise.resolve(fetcher(url))
      .catch(() => null)
      .then(v => {
        done.set(url, v || null);
        if (!dead) setD(v || null);
      });
    return () => {
      dead = true;
    };
  }, [url]);
  if (!url) return null;
  if (d === null || (d && !d.title && !d.image)) return null; // 미리보기가 없으면 카드 자체를 숨김
  const a = { className: cls, 'data-lp': url, 'data-r': '', href: url, target: '_blank', rel: 'noopener', onClick };
  if (d === undefined)
    return (
      <a {...a}>
        <div className="lp-img">🔗</div>
        <div className="lp-body">{loading}</div>
      </a>
    );
  let host = d.site || '';
  try {
    host = host || new URL(url).hostname.replace(/^www\./, '');
  } catch (_) {}
  return (
    <a {...a}>
      {d.image && !imgBad ? (
        <div className="lp-img">
          <img src={d.image} alt="" loading="lazy" onError={() => setImgBad(true)} />
        </div>
      ) : (
        <div className="lp-img">🔗</div>
      )}
      <div className="lp-body">
        <b>{d.title || url}</b>
        {d.description ? <small>{d.description}</small> : null}
        <span className="lp-site">{host}</span>
      </div>
    </a>
  );
}
