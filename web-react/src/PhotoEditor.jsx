import { useRef, useReducer, useState, useEffect, useLayoutEffect } from 'react';
import { useActions } from './actions.js';
import { useBack, BACK } from './backstack.js';

// 사진 꾸미기(전체 화면): 필터·자르기·회전·이모지·스티커·도형·펜·글자 + 되돌리기.
// 좌표는 모두 사진 크기 대비 비율(fx, fy, fs …)로 들고 있어서 회전·자르기·화면 크기와 무관하다.

const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function Overlay({ o, ed, stageRef, size, imgRefs }) {
  const g = useRef({ ptrs: new Map(), base: null, moved: false, rs: null }).current;
  const pt = e => {
    const r = stageRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const fr = o.content === 'frect';
  const snap = () => {
    const a = [...g.ptrs.values()];
    g.base = { fx: o.fx, fy: o.fy, fs: o.fs, fw: o.fw, fh: o.fh, rot: o.rot };
    if (a.length >= 2) {
      g.base.cx = (a[0].x + a[1].x) / 2;
      g.base.cy = (a[0].y + a[1].y) / 2;
      g.base.dist = Math.max(8, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
      g.base.ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x);
    } else if (a.length === 1) {
      g.base.px = a[0].x;
      g.base.py = a[0].y;
    }
  };
  // 본체: 한 손가락=이동, 두 손가락=확대·회전 (카톡식)
  const down = e => {
    if (ed.st.mode === 'pen' || e.target.classList.contains('pe-h')) return;
    e.preventDefault();
    e.stopPropagation();
    ed.select(o);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}
    g.ptrs.set(e.pointerId, pt(e));
    g.moved = false;
    snap();
  };
  const move = e => {
    if (!g.ptrs.has(e.pointerId) || !g.base) return;
    g.ptrs.set(e.pointerId, pt(e));
    const W = size.w,
      H = size.h,
      a = [...g.ptrs.values()],
      b = g.base;
    if (!g.moved) {
      ed.pushUndo();
      g.moved = true;
    }
    if (a.length >= 2) {
      const cx = (a[0].x + a[1].x) / 2,
        cy = (a[0].y + a[1].y) / 2;
      const f = Math.max(8, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)) / b.dist;
      const ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x);
      o.fx = b.fx + (cx - b.cx) / W;
      o.fy = b.fy + (cy - b.cy) / H;
      if (fr) {
        o.fw = cl(b.fw * f, 0.02, 2);
        o.fh = cl(b.fh * f, 0.02, 2);
      } else o.fs = cl(b.fs * f, 0.04, 2);
      o.rot = b.rot + ((ang - b.ang) * 180) / Math.PI;
    } else {
      o.fx = b.fx + (a[0].x - b.px) / W;
      o.fy = b.fy + (a[0].y - b.py) / H;
    }
    ed.bump();
  };
  const end = e => {
    g.ptrs.delete(e.pointerId);
    if (g.ptrs.size) snap();
    else g.base = null;
  };
  // 코너 핸들: 한 손가락 확대+회전
  const rsDown = e => {
    e.preventDefault();
    e.stopPropagation();
    ed.select(o);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}
    const cx = o.fx * size.w,
      cy = o.fy * size.h,
      p0 = pt(e);
    g.rs = {
      cx,
      cy,
      d0: Math.max(8, Math.hypot(p0.x - cx, p0.y - cy)),
      a0: Math.atan2(p0.y - cy, p0.x - cx),
      fs0: o.fs,
      fw0: o.fw,
      fh0: o.fh,
      rot0: o.rot,
      mv: false,
    };
  };
  const rsMove = e => {
    const r = g.rs;
    if (!r) return;
    const c = pt(e);
    if (!r.mv) {
      ed.pushUndo();
      r.mv = true;
    }
    const f = Math.hypot(c.x - r.cx, c.y - r.cy) / r.d0,
      a = Math.atan2(c.y - r.cy, c.x - r.cx);
    if (fr) {
      o.fw = cl(r.fw0 * f, 0.02, 2);
      o.fh = cl(r.fh0 * f, 0.02, 2);
    } else o.fs = cl(r.fs0 * f, 0.04, 2);
    o.rot = r.rot0 + ((a - r.a0) * 180) / Math.PI;
    ed.bump();
  };
  const w = size.w,
    h = size.h,
    px = o.fs * w;
  const style = {};
  if (o.type === 'shape' || o.type === 'text') style.color = o.color;
  style.left = o.fx * w + 'px';
  style.top = o.fy * h + 'px';
  if (fr) {
    style.width = Math.max(2, o.fw * w) + 'px';
    style.height = Math.max(2, o.fh * h) + 'px';
  } else if (o.type === 'sticker' || o.type === 'shape') {
    style.width = px + 'px';
    style.height = px + 'px';
  } else style.fontSize = px + 'px';
  style.transform = `translate(-50%,-50%) rotate(${o.rot}deg)`;
  const cls = 'pe-ov ' + o.type + (o.type === 'shape' ? ' sh-' + o.content : '') + (ed.st.sel === o ? ' sel' : '');
  return (
    <div className={cls} style={style} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {o.type === 'sticker' ? (
        <img
          src={o.content}
          ref={el => {
            if (el) imgRefs.set(o.id, el);
            else imgRefs.delete(o.id);
          }}
        />
      ) : o.type === 'shape' ? null : (
        <span>{o.content}</span>
      )}
      <button
        className="pe-h del"
        onClick={e => {
          e.stopPropagation();
          ed.remove(o, true);
        }}
      >
        ✕
      </button>
      <button
        className="pe-h rs"
        onPointerDown={rsDown}
        onPointerMove={rsMove}
        onPointerUp={() => {
          g.rs = null;
        }}
      >
        ⤢
      </button>
    </div>
  );
}

function CropBox({ crop, setCrop }) {
  const d = useRef(null);
  const pt = e => {
    const r = e.currentTarget.parentNode.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const { sw, sh } = crop;
  const down = e => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    d.current = { k: e.target.dataset.k, s: pt(e), b0: { ...crop.box } };
  };
  const move = e => {
    if (!d.current) return;
    const { k, s, b0 } = d.current,
      c = pt(e),
      dx = c.x - s.x,
      dy = c.y - s.y,
      box = { ...crop.box };
    if (!k) {
      box.x = Math.max(0, Math.min(sw - box.w, b0.x + dx));
      box.y = Math.max(0, Math.min(sh - box.h, b0.y + dy));
    } else {
      if (k[0] === 't') {
        box.y = Math.max(0, b0.y + dy);
        box.h = b0.h + (b0.y - box.y);
      }
      if (k[0] === 'b') box.h = Math.min(sh - b0.y, b0.h + dy);
      if (k[1] === 'l') {
        box.x = Math.max(0, b0.x + dx);
        box.w = b0.w + (b0.x - box.x);
      }
      if (k[1] === 'r') box.w = Math.min(sw - b0.x, b0.w + dx);
      box.w = Math.max(40, box.w);
      box.h = Math.max(40, box.h);
    }
    setCrop({ ...crop, box });
  };
  const b = crop.box;
  return (
    <div
      className="pe-crop"
      style={{ left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => {
        d.current = null;
      }}
    >
      {['tl', 'tr', 'bl', 'br'].map(k => (
        <div key={k} className={'pe-ch ' + k} data-k={k} />
      ))}
    </div>
  );
}

export function PhotoEditor({ m }) {
  const act = useActions();
  const [, bumpR] = useReducer(x => x + 1, 0);
  const st = useRef(null);
  if (!st.current)
    st.current = {
      base: m.base,
      overlays: [],
      pen: [],
      color: m.colors[0],
      mode: null,
      sel: null,
      filter: 'none',
      undo: [],
      restoring: false,
      nid: 1,
      pal: null,
      palOpen: false,
      sw: null,
      swOpen: false,
      curPath: null,
      fr: null,
    };
  const S = st.current;
  const [packs, setPacks] = useState(m.packs || []),
    [pk, setPk] = useState(m.pack || ''),
    stkBusy = useRef(false); // 스티커 묶음(우리 가족 것 + 기본)
  useEffect(() => {
    let on = true;
    if (act.packs)
      act.packs().then(
        p => {
          if (on && Array.isArray(p) && p.length) setPacks(p);
        },
        () => {},
      );
    return () => {
      on = false;
    };
  }, []);
  const stageRef = useRef(null),
    wrapRef = useRef(null),
    penRef = useRef(null),
    taRef = useRef(null);
  const imgRefs = useRef(new Map()).current;
  const [size, setSize] = useState(null); // { w, h, url }
  const [crop, setCrop] = useState(null); // { sw, sh, box }
  const [input, setInput] = useState(null); // { text, cb }
  useBack(true, BACK.editor, () => act.close());
  useBack(!!input, BACK.pedInput, () => textDone(null)); // 글자 입력창 열려 있으면 그것부터 닫기
  const [saving, setSaving] = useState(false);

  const fit = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const maxW = wrap.clientWidth - 20,
      maxH = wrap.clientHeight - 20,
      ar = S.base.width / S.base.height;
    let w = maxW,
      h = w / ar;
    if (h > maxH) {
      h = maxH;
      w = h * ar;
    }
    setSize({ w: Math.round(w), h: Math.round(h), url: S.base.toDataURL('image/jpeg', 0.95), base: S.base });
  };
  useEffect(() => {
    const r = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(r);
  }, []);
  // 펜 캔버스 다시 그리기
  useLayoutEffect(() => {
    const pen = penRef.current;
    if (!pen || !size) return;
    const x = pen.getContext('2d');
    x.clearRect(0, 0, pen.width, pen.height);
    S.pen.forEach(p => {
      x.strokeStyle = p.color;
      x.lineWidth = Math.max(1, p.w * pen.width);
      x.lineCap = 'round';
      x.lineJoin = 'round';
      x.beginPath();
      p.pts.forEach((q, i) => {
        const px = q[0] * pen.width,
          py = q[1] * pen.height;
        i ? x.lineTo(px, py) : x.moveTo(px, py);
      });
      x.stroke();
    });
  });

  const ed = {
    st: S,
    bump: bumpR,
    snapshot: () => ({
      base: S.base,
      filter: S.filter,
      overlays: S.overlays.map(o => ({
        type: o.type,
        content: o.content,
        color: o.color,
        fx: o.fx,
        fy: o.fy,
        fs: o.fs,
        rot: o.rot,
        fw: o.fw,
        fh: o.fh,
      })),
      pen: S.pen.map(p => ({ color: p.color, w: p.w, pts: p.pts.map(q => q.slice()) })),
    }),
    pushUndo: () => {
      if (S.restoring) return;
      S.undo.push(ed.snapshot());
      if (S.undo.length > 30) S.undo.shift();
      bumpR();
    },
    select: o => {
      S.sel = o;
      bumpR();
    },
    add: (type, content, color) => {
      const o = {
        id: S.nid++,
        type,
        content,
        color: color || S.color,
        fx: 0.5,
        fy: 0.42,
        fs: type === 'text' || type === 'emoji' ? 0.18 : 0.32,
        rot: 0,
      };
      if (content === 'frect') {
        o.fw = 0.3;
        o.fh = 0.2;
      }
      S.overlays.push(o);
      S.sel = o;
      bumpR();
      return o;
    },
    remove: (o, undoable) => {
      if (undoable) ed.pushUndo();
      const i = S.overlays.indexOf(o);
      if (i >= 0) S.overlays.splice(i, 1);
      if (S.sel === o) S.sel = null;
      bumpR();
    },
  };
  const restore = s => {
    S.restoring = true;
    S.overlays = [];
    S.sel = null;
    S.base = s.base;
    S.filter = s.filter;
    S.pen = s.pen.map(p => ({ color: p.color, w: p.w, pts: p.pts.map(q => q.slice()) }));
    s.overlays.forEach(od => {
      const o = ed.add(od.type, od.content, od.color);
      o.fx = od.fx;
      o.fy = od.fy;
      o.fs = od.fs;
      o.rot = od.rot;
      if (od.fw != null) {
        o.fw = od.fw;
        o.fh = od.fh;
      }
    });
    S.sel = null;
    S.restoring = false;
    fit();
  };
  const setMode = md => {
    S.mode = md;
    bumpR();
  };
  const hidePanels = () => {
    S.palOpen = false;
    S.swOpen = false;
  };
  const showSw = kind => {
    S.sw = kind;
    S.swOpen = true;
  };
  const pickColor = c => {
    S.color = c;
    const o = S.sel;
    if (o && ((S.sw === 'shape' && o.type === 'shape') || (S.sw === 'frect' && o.content === 'frect') || (S.sw === 'text' && o.type === 'text')))
      o.color = c;
    bumpR();
  };
  const openText = cb => {
    setInput({ text: '', cb });
    setTimeout(() => {
      const ta = taRef.current;
      if (ta) {
        ta.focus();
        try {
          ta.setSelectionRange(ta.value.length, ta.value.length);
        } catch (_) {}
      }
    }, 60);
  };
  const textDone = v => {
    const cb = input && input.cb;
    setInput(null);
    cb && cb(v);
  };

  const rotate90 = () => {
    ed.pushUndo();
    const b = S.base,
      c = document.createElement('canvas');
    c.width = b.height;
    c.height = b.width;
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.rotate(Math.PI / 2);
    x.drawImage(b, -b.width / 2, -b.height / 2);
    S.base = c;
    S.overlays.forEach(o => {
      const nx = 1 - o.fy,
        ny = o.fx;
      o.fx = nx;
      o.fy = ny;
      if (o.content === 'frect') {
        const t = o.fw;
        o.fw = o.fh;
        o.fh = t;
      } else o.rot += 90;
    });
    S.pen.forEach(p => (p.pts = p.pts.map(q => [1 - q[1], q[0]])));
    fit();
  };
  const startCrop = () => {
    setMode('crop');
    const sw = stageRef.current.clientWidth,
      sh = stageRef.current.clientHeight;
    setCrop({ sw, sh, box: { x: sw * 0.1, y: sh * 0.1, w: sw * 0.8, h: sh * 0.8 } });
  };
  const applyCrop = () => {
    ed.pushUndo();
    const { sw, sh, box } = crop,
      b = S.base;
    const sx = box.x / sw,
      sy = box.y / sh,
      sWf = box.w / sw,
      sHf = box.h / sh;
    const nx = Math.max(0, Math.round(sx * b.width)),
      ny = Math.max(0, Math.round(sy * b.height)),
      nw = Math.max(1, Math.min(b.width - nx, Math.round(sWf * b.width))),
      nh = Math.max(1, Math.min(b.height - ny, Math.round(sHf * b.height))); // 사진 밖으로 1픽셀만 나가도 아이폰은 아무것도 안 그림
    const c = document.createElement('canvas');
    c.width = nw;
    c.height = nh;
    c.getContext('2d').drawImage(b, nx, ny, nw, nh, 0, 0, nw, nh);
    S.overlays.forEach(o => {
      o.fx = (o.fx - sx) / sWf;
      o.fy = (o.fy - sy) / sHf;
      o.fs = o.fs / sWf;
      if (o.content === 'frect') {
        o.fw = o.fw / sWf;
        o.fh = o.fh / sHf;
      }
    });
    S.pen.forEach(p => (p.pts = p.pts.map(q => [(q[0] - sx) / sWf, (q[1] - sy) / sHf])));
    S.base = c;
    setCrop(null);
    setMode(null);
    fit();
  };

  const tool = t => {
    hidePanels();
    if (t !== 'pen') S.mode = null;
    if (t === 'rotate') return rotate90();
    if (t === 'crop') return startCrop();
    if (t === 'filter' || t === 'emoji' || t === 'sticker') {
      S.pal = t;
      S.palOpen = true;
      return bumpR();
    }
    if (t === 'shape') {
      S.pal = 'shape';
      S.palOpen = true;
      showSw('shape');
      return bumpR();
    }
    if (t === 'text') {
      bumpR();
      return openText(txt => {
        if (txt) {
          ed.pushUndo();
          ed.add('text', txt, S.color);
          showSw('text');
          bumpR();
        }
      });
    }
    if (t === 'pen') {
      S.mode = S.mode === 'pen' ? null : 'pen';
      if (S.mode === 'pen') showSw('pen');
      return bumpR();
    }
  };

  // 펜 / 자유 사각형 (캔버스 위 드래그)
  const rel = e => {
    const r = penRef.current.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const penDown = e => {
    if (S.mode === 'pen') {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      ed.pushUndo();
      S.curPath = { color: S.color, w: 0.012, pts: [rel(e)] };
      S.pen.push(S.curPath);
      return bumpR();
    }
    if (S.mode === 'frect') {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      ed.pushUndo();
      const r = stageRef.current.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
      const o = ed.add('shape', 'frect', S.color);
      o.fw = 0;
      o.fh = 0;
      o.fx = x / size.w;
      o.fy = y / size.h;
      S.fr = { x, y, o };
      bumpR();
    }
  };
  const penMove = e => {
    if (S.mode === 'pen' && S.curPath) {
      S.curPath.pts.push(rel(e));
      return bumpR();
    }
    if (S.mode === 'frect' && S.fr) {
      const r = stageRef.current.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top,
        { o } = S.fr,
        w = size.w,
        h = size.h;
      const x0 = Math.min(S.fr.x, x),
        y0 = Math.min(S.fr.y, y),
        ww = Math.abs(x - S.fr.x),
        hh = Math.abs(y - S.fr.y);
      o.fx = (x0 + ww / 2) / w;
      o.fy = (y0 + hh / 2) / h;
      o.fw = ww / w;
      o.fh = hh / h;
      bumpR();
    }
  };
  const penUp = () => {
    S.curPath = null;
    if (S.mode !== 'frect') return;
    const o = S.fr && S.fr.o;
    if (o && (o.fw < 0.02 || o.fh < 0.02)) {
      ed.remove(o);
      S.undo.pop();
    } else if (o) S.sel = o;
    S.fr = null;
    setMode(null);
  };

  const exportBlob = () => {
    const b = S.base,
      W = b.width,
      H = b.height;
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const c = out.getContext('2d');
    if (S.filter && S.filter !== 'none') c.filter = S.filter;
    c.drawImage(b, 0, 0);
    c.filter = 'none';
    S.pen.forEach(p => {
      c.strokeStyle = p.color;
      c.lineWidth = Math.max(1, p.w * W);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      p.pts.forEach((q, i) => {
        const x = q[0] * W,
          y = q[1] * H;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      });
      c.stroke();
    });
    S.overlays.forEach(o => {
      const cx = o.fx * W,
        cy = o.fy * H,
        size = o.fs * W;
      c.save();
      c.translate(cx, cy);
      c.rotate((o.rot * Math.PI) / 180);
      if (o.type === 'sticker') {
        const im = imgRefs.get(o.id);
        try {
          c.drawImage(im, -size / 2, -size / 2, size, size);
        } catch (_) {}
      } else if (o.type === 'shape') {
        c.strokeStyle = o.color;
        c.fillStyle = o.color;
        c.lineWidth = Math.max(3, W * 0.011);
        const s = size;
        if (o.content === 'frect') {
          const fw = o.fw * W,
            fh = o.fh * H;
          c.strokeRect(-fw / 2, -fh / 2, fw, fh);
        } else if (o.content === 'rect') c.strokeRect(-s / 2, -s / 2, s, s);
        else if (o.content === 'rectf') c.fillRect(-s / 2, -s / 2, s, s);
        else if (o.content === 'circle') {
          c.beginPath();
          c.arc(0, 0, s / 2, 0, 7);
          c.stroke();
        } else {
          c.beginPath();
          c.arc(0, 0, s / 2, 0, 7);
          c.fill();
        }
      } else {
        c.font = (o.type === 'text' ? '700 ' : '') + size + 'px -apple-system,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = o.type === 'text' ? o.color : '#000';
        c.fillText(o.content, 0, 0);
      }
      c.restore();
    });
    return new Promise(res => out.toBlob(bl => res(bl), 'image/jpeg', 0.92));
  };
  const save = async () => {
    setSaving(true);
    try {
      const blob = await exportBlob();
      act.close();
      act.save(blob);
    } catch (err) {
      setSaving(false);
      act.toast('저장 실패: ' + (err.message || err));
    }
  };

  const curPack = packs.find(p => p.id === pk) || packs[0];
  const pickStk = async x => {
    if (stkBusy.current) return;
    stkBusy.current = true;
    let u = x.src;
    try {
      if (x.own) u = await act.stkUrl(x.src);
    } finally {
      stkBusy.current = false;
    }
    if (!u) return act.toast('스티커를 불러오지 못했어요. 연결을 확인해 주세요');
    ed.pushUndo();
    ed.add('sticker', u);
    hidePanels();
    bumpR();
  };
  const toolOn = t => S.mode === t || (S.mode === 'frect' && t === 'shape');
  const TOOLS = [
    ['filter', '🎨', '필터'],
    ['crop', '✂️', '자르기'],
    ['rotate', '🔄', '회전'],
    ['emoji', '😊', '이모지'],
    ['sticker', '🧷', '스티커'],
    ['shape', '⬜', '도형'],
    ['pen', '✏️', '펜'],
    ['text', '🔤', '글자'],
  ];
  const SHAPES = [
    ['draw', '⬚ 그리기'],
    ['rect', '⬜'],
    ['rectf', '⬛'],
    ['circle', '⭕'],
    ['circlef', '⚫'],
  ];
  const pal =
    S.pal === 'filter'
      ? m.filters.map(([nm, fv]) => (
          <button
            key={fv}
            data-f={fv}
            style={{
              fontSize: 'calc(12px*var(--fz,1))',
              width: 'auto',
              padding: '0 14px',
              outline: fv === S.filter ? '2px solid var(--accent2)' : undefined,
            }}
            onClick={() => {
              if (S.filter !== fv) ed.pushUndo();
              S.filter = fv;
              bumpR();
            }}
          >
            {nm}
          </button>
        ))
      : S.pal === 'emoji'
        ? m.emoji.map(e => (
            <button
              key={e}
              data-e={e}
              onClick={() => {
                ed.pushUndo();
                ed.add('emoji', e);
                hidePanels();
                bumpR();
              }}
            >
              {e}
            </button>
          ))
        : S.pal === 'shape'
          ? SHAPES.map(([k, e]) => (
              <button
                key={k}
                data-sh={k}
                style={k === 'draw' ? { width: 'auto', padding: '0 12px', fontSize: 'calc(13px*var(--fz,1))' } : undefined}
                onClick={() => {
                  if (k === 'draw') {
                    S.mode = 'frect';
                    hidePanels();
                    showSw('frect');
                    bumpR();
                    act.toast('이미지 위에 드래그해서 사각형을 그리세요');
                  } else {
                    ed.pushUndo();
                    ed.add('shape', k, S.color);
                  }
                }}
              >
                {e}
              </button>
            ))
          : null;
  return (
    <>
      <div className="ped-top">
        <button className="x" onClick={act.close}>
          취소
        </button>
        <b>사진 꾸미기</b>
        <div className="ped-top-r">
          <button
            className="undo"
            disabled={!S.undo.length}
            onClick={() => {
              if (!S.undo.length) return;
              restore(S.undo.pop());
              bumpR();
            }}
          >
            ↶ 되돌리기
          </button>
          <button className="save" disabled={saving} onClick={save}>
            {saving ? '저장 중…' : '저장'}
          </button>
        </div>
      </div>
      <div className="ped-wrap" ref={wrapRef}>
        <div
          className={'pe-stage' + (S.mode === 'pen' ? ' penning' : '') + (S.mode === 'frect' ? ' frecting' : '')}
          ref={stageRef}
          style={size ? { width: size.w + 'px', height: size.h + 'px' } : undefined}
          onPointerDown={e => {
            if (e.target === e.currentTarget || e.target.classList.contains('pe-base') || e.target === penRef.current) {
              if (S.sel) {
                S.sel = null;
                bumpR();
              }
            }
          }}
        >
          <img className="pe-base" alt="" src={size ? size.url : undefined} style={size ? { filter: S.filter } : undefined} />
          <canvas
            className="pe-pen"
            ref={penRef}
            width={size ? size.w : 300}
            height={size ? size.h : 150}
            onPointerDown={penDown}
            onPointerMove={penMove}
            onPointerUp={penUp}
          />
          {size ? S.overlays.map(o => <Overlay key={o.id} o={o} ed={ed} stageRef={stageRef} size={size} imgRefs={imgRefs} />) : null}
          {crop ? <CropBox crop={crop} setCrop={setCrop} /> : null}
        </div>
      </div>
      {S.pal === 'sticker' ? (
        <div className={'ped-stk' + (S.palOpen ? '' : ' hidden')} id="pedPal">
          <div className="ped-stk-tabs" id="pedStkTabs">
            {packs.map(p => (
              <button
                key={p.id}
                type="button"
                data-pack={p.id}
                className={curPack && p.id === curPack.id ? 'on' : undefined}
                onClick={() => setPk(p.id)}
              >
                <img src={p.items[0].src} alt="" />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
          <div className="ped-stk-grid" id="pedStkGrid" key={curPack ? curPack.id : 'x'}>
            {curPack
              ? curPack.items.map(x => (
                  <button key={x.id} type="button" data-s={x.id} onClick={() => pickStk(x)}>
                    <img src={x.src} alt="" loading="lazy" />
                  </button>
                ))
              : null}
          </div>
        </div>
      ) : (
        <div className={'ped-pal' + (S.palOpen ? '' : ' hidden')} id="pedPal">
          {pal}
        </div>
      )}
      <div className={'ped-sw' + (S.swOpen ? '' : ' hidden')} id="pedSw">
        {S.sw
          ? m.colors.map(c => (
              <button key={c} className={'c ' + (c === S.color ? 'on' : '')} style={{ background: c }} data-c={c} onClick={() => pickColor(c)} />
            ))
          : null}
      </div>
      <div className={'ped-crop-bar' + (crop ? '' : ' hidden')} id="pedCrop">
        <button
          className="cc"
          onClick={() => {
            setCrop(null);
            setMode(null);
          }}
        >
          취소
        </button>
        <button className="ap" onClick={applyCrop}>
          적용
        </button>
      </div>
      <div className="ped-tools">
        {TOOLS.map(([t, ic, nm]) => (
          <button key={t} data-t={t} className={toolOn(t) ? 'on' : undefined} onClick={() => tool(t)}>
            <span>{ic}</span>
            {nm}
          </button>
        ))}
      </div>
      <div className={'ped-input' + (input ? '' : ' hidden')}>
        <div className="ped-input-box">
          <textarea
            ref={taRef}
            className="ped-ta"
            rows={2}
            placeholder="넣을 글자를 입력하세요"
            autoComplete="off"
            value={input ? input.text : ''}
            onChange={e => setInput({ ...input, text: e.target.value })}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                textDone(input.text.trim() || null);
              }
            }}
          />
          <div className="pi-btns">
            <button type="button" className="pi-cancel" onClick={() => textDone(null)}>
              취소
            </button>
            <button type="button" className="pi-ok" onClick={() => textDone(input.text.trim() || null)}>
              확인
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
