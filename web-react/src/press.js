import { useRef } from 'react';

// 길게 누르기(520ms) / 탭 구분 — 기존 bindLongPress와 같은 기준(10px 이상 움직이면 취소, 길게 누른 뒤의 클릭은 무시)
export function usePress(onLong, onTap) {
  const st = useRef({ t: 0, fired: false, sx: 0, sy: 0 });
  const clear = () => clearTimeout(st.current.t);
  return {
    onPointerDown: e => {
      const s = st.current,
        el = e.currentTarget;
      s.fired = false;
      s.sx = e.clientX;
      s.sy = e.clientY;
      clear();
      s.t = setTimeout(() => {
        s.fired = true;
        navigator.vibrate?.(15);
        noSelect();
        onLong(el, e);
      }, 520);
    },
    onPointerMove: e => {
      const s = st.current;
      if (Math.abs(e.clientX - s.sx) + Math.abs(e.clientY - s.sy) > 10) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onClickCapture: e => {
      const s = st.current;
      if (s.fired) {
        e.preventDefault();
        e.stopPropagation();
        s.fired = false;
        return;
      }
      onTap && onTap(e.currentTarget, e);
    },
  };
}

// 길게 눌러 창이 뜬 순간부터 손을 뗄 때까지는 글자가 선택되지 않게 (손가락 밑에 새로 뜬 창의 글자가 파랗게 잡히던 문제)
function noSelect() {
  const b = document.body,
    evs = ['pointerup', 'pointercancel', 'touchend', 'touchcancel'];
  let tm = 0;
  const off = () => {
      clearTimeout(tm);
      evs.forEach(x => window.removeEventListener(x, end, true));
      setTimeout(() => b.classList.remove('nosel'), 350);
    },
    end = e => {
      if (e.type === 'pointercancel') return;
      off();
    };
  b.classList.add('nosel');
  try {
    getSelection().removeAllRanges();
  } catch (_) {}
  evs.forEach(x => window.addEventListener(x, end, true));
  tm = setTimeout(off, 4000);
}

// 말풍선 줄을 옆으로 밀어서 답장 (46px 이상 밀면 답장, 최대 72px까지 따라옴)
export function useSwipeReply(onReply) {
  const st = useRef({ sx: 0, sy: 0, dx: 0, active: false, on: false });
  return {
    onTouchStart: e => {
      const s = st.current;
      if (e.touches.length !== 1) {
        s.on = false;
        return;
      }
      s.on = true;
      s.sx = e.touches[0].clientX;
      s.sy = e.touches[0].clientY;
      s.dx = 0;
      s.active = false;
    },
    onTouchMove: e => {
      const s = st.current;
      if (!s.on) return;
      const row = e.currentTarget;
      s.dx = e.touches[0].clientX - s.sx;
      const dy = e.touches[0].clientY - s.sy;
      if (!s.active && Math.abs(s.dx) > 12 && Math.abs(s.dx) > Math.abs(dy) * 1.4) s.active = true;
      if (s.active) {
        const d = Math.max(-72, Math.min(72, s.dx));
        row.style.transition = 'none';
        row.style.transform = `translateX(${d}px)`;
      }
    },
    onTouchEnd: e => end(e),
    onTouchCancel: e => end(e),
  };
  function end(e) {
    const s = st.current;
    if (!s.on) return;
    const r = e.currentTarget,
      moved = s.active,
      fired = Math.abs(s.dx) >= 46;
    s.on = false;
    s.active = false;
    r.style.transition = 'transform .18s';
    r.style.transform = '';
    if (moved && fired) onReply();
  }
}
