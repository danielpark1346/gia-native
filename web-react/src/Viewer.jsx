import { useVideoThumb } from './frames.js';
import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { useActions } from './actions.js';
import { useBack, BACK } from './backstack.js';

// 사진·영상 크게 보기 (전체 화면). 좌우 넘기기, 두 손가락 확대, 두 번 눌러 확대, 확대 중 끌어서 이동.
// #viewer 안에 그려지고, 손가락 동작은 #viewer 전체에서 받는다 (기존과 같은 범위).
// 영상은 위 ✕와 아래 저장·공유 줄을 피해서 그 사이에 맞춤 → 영상 재생 막대(컨트롤)와 저장·공유 버튼이 겹치지 않게
const VID_FIT = {
  maxHeight: 'calc(100dvh - 140px - var(--safe-t, 0px) - var(--safe-b, 0px))',
  marginTop: 'calc(56px + var(--safe-t, 0px))',
  marginBottom: 'calc(84px + var(--safe-b, 0px))',
};
function VideoFull({ it }) {
  // 크게 보기 영상: 썸네일 없으면 첫 장면으로
  const thumb = useVideoThumb(it.src, it.poster, null);
  return (
    <video
      key={it.src}
      src={it.src}
      poster={thumb || undefined}
      controls
      controlsList="nofullscreen noremoteplayback"
      disablePictureInPicture
      autoPlay
      playsInline
      style={VID_FIT}
    />
  ); // 이미 크게 보기라 휴대폰 자체 전체화면(날짜·위치가 안 보이고 컨트롤이 내비바에 가림)은 안 씀
}
export function Viewer({ m }) {
  const act = useActions();
  useBack(true, BACK.viewer, () => act.close());
  const [idx, setIdx] = useState(m.idx);
  const items = m.items,
    it = items[idx],
    multi = items.length > 1;
  const box = useRef(null),
    vz = useRef({ scale: 1, tx: 0, ty: 0 }).current;
  const img = () => box.current && box.current.querySelector('img');
  const apply = () => {
    const im = img();
    if (im) im.style.transform = `translate(${vz.tx}px,${vz.ty}px) scale(${vz.scale})`;
  };
  const reset = () => {
    vz.scale = 1;
    vz.tx = 0;
    vz.ty = 0;
    const im = img();
    if (im) im.style.transform = '';
  };
  const go = d =>
    setIdx(i => {
      const n = i + d;
      return n < 0 || n >= items.length ? i : n;
    });
  const goRef = useRef(go);
  goRef.current = go;
  useLayoutEffect(() => {
    vz.scale = 1;
    vz.tx = 0;
    vz.ty = 0;
    act.shown(idx);
  }, [idx]); // 사진 바뀌면 줌 초기화 + 앱에 알림(저장·공유용)

  // 손가락 동작: #viewer(이 화면의 바깥 틀) 전체에서
  useEffect(() => {
    const vw = box.current && box.current.parentNode;
    if (!vw) return;
    let sx = 0,
      sy = 0,
      stx = 0,
      sty = 0,
      sdist = 0,
      sscale = 1,
      mode = null,
      lastTap = 0,
      moved = false;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const ts = e => {
      if (e.touches.length === 2) {
        mode = 'pinch';
        sdist = dist(e.touches) || 1;
        sscale = vz.scale;
        stx = vz.tx;
        sty = vz.ty;
      } else if (e.touches.length === 1) {
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        stx = vz.tx;
        sty = vz.ty;
        moved = false;
        mode = vz.scale > 1 ? 'pan' : 'swipe';
      }
    };
    const tm = e => {
      if (mode === 'pinch' && e.touches.length >= 2) {
        vz.scale = Math.max(1, Math.min(5, (sscale * dist(e.touches)) / sdist));
        apply();
        moved = true;
      } else if (mode === 'pan' && e.touches.length === 1) {
        e.preventDefault();
        vz.tx = stx + (e.touches[0].clientX - sx);
        vz.ty = sty + (e.touches[0].clientY - sy);
        apply();
        moved = true;
      } else if (mode === 'swipe' && Math.abs(e.touches[0].clientX - sx) > 6) moved = true;
    };
    const te = e => {
      if (mode === 'pinch') {
        if (vz.scale <= 1.05) reset();
        mode = e.touches.length === 1 ? (vz.scale > 1 ? 'pan' : 'swipe') : null;
        return;
      }
      if (mode === 'swipe') {
        const dx = e.changedTouches[0].clientX - sx,
          dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          goRef.current(dx < 0 ? 1 : -1);
          mode = null;
          return;
        }
      }
      if (!moved && e.changedTouches.length === 1) {
        // 두 번 눌러 확대
        const now = Date.now();
        if (now - lastTap < 300) {
          if (vz.scale > 1) reset();
          else {
            vz.scale = 2.5;
            apply();
          }
          lastTap = 0;
        } else lastTap = now;
      }
      mode = null;
    };
    const click = e => {
      if (e.target === vw || e.target === box.current) act.close();
    }; // 사진 바깥 누르면 닫기
    vw.addEventListener('touchstart', ts, { passive: true });
    vw.addEventListener('touchmove', tm, { passive: false });
    vw.addEventListener('touchend', te, { passive: false });
    vw.addEventListener('click', click);
    return () => {
      vw.removeEventListener('touchstart', ts);
      vw.removeEventListener('touchmove', tm);
      vw.removeEventListener('touchend', te);
      vw.removeEventListener('click', click);
    };
  }, []);

  return (
    <>
      <div className="viewer-box" id="viewerBox" ref={box}>
        {it.video ? <VideoFull it={it} /> : <img key={it.src} src={it.src} alt="" />}
        {it.dateText ? (
          <div className="viewer-date">
            {it.dateText}
            {it.place ? <small>📍 {it.place}</small> : null}
          </div>
        ) : null}
      </div>
      <div id="viewerNav">
        {multi ? (
          <>
            <button
              className="vnav prev"
              id="vPrev"
              disabled={idx === 0}
              onClick={e => {
                e.stopPropagation();
                go(-1);
              }}
            >
              ‹
            </button>
            <button
              className="vnav next"
              id="vNext"
              disabled={idx === items.length - 1}
              onClick={e => {
                e.stopPropagation();
                go(1);
              }}
            >
              ›
            </button>
            <span className="vcount">
              {idx + 1} / {items.length}
            </span>
          </>
        ) : null}
      </div>
      <div className="viewer-bar">
        <button id={it.book ? 'viewerPdf' : 'viewerSave'} onClick={() => act.save()}>
          ⬇ {it.book ? 'PDF 저장' : '저장'}
        </button>
        {multi && !it.book ? (
          <button id="viewerAll" onClick={() => act.saveAll()}>
            ⬇ {items.length}장 모두
          </button>
        ) : null}
        {it.fwd || it.book ? (
          <button id="viewerFwd" onClick={() => act.forward()}>
            ↪ {it.book ? '전달하기' : '전달'}
          </button>
        ) : null}
        {it.del ? (
          <button id="viewerDel" onClick={() => act.del()}>
            🗑 삭제
          </button>
        ) : null}
        {
          <button id="viewerShare" onClick={() => act.share()}>
            <svg className="i" viewBox="0 0 24 24" style={{ display: 'inline-block', verticalAlign: '-4px', width: 18, height: 18, marginRight: 5 }}>
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <path d="M8.6 10.5 15.4 6.5M8.6 13.5l6.8 4" />
            </svg>
            공유
          </button>
        }
      </div>
      <button id="viewerX" className="viewer-x" onClick={() => act.close()}>
        ✕
      </button>
    </>
  );
}
