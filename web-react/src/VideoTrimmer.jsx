import { useRef, useState, useEffect } from 'react';
import { useActions } from './actions.js';
import { useBack, BACK } from './backstack.js';

// 영상 자르기(전체 화면): 양 끝 손잡이로 구간을 정하고, 그 구간을 재생하며 녹화해 새 파일로 만든다.
// m.source: File | () => Promise<File>.  act.save(file|null): null이면 원본 그대로 사용

const fmt = s => {
  s = Math.max(0, s || 0);
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
};

export function VideoTrimmer({ m }) {
  const act = useActions();
  const vidRef = useRef(null),
    barRef = useRef(null);
  const r = useRef({ url: null, ready: false, timer: null, previewing: false }).current;
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState(null); // 불러오기 실패 문구
  const [dur, setDur] = useState(0);
  const [barW, setBarW] = useState(0);
  const [sel, setSel] = useState({ s: 0, e: 1 });
  const [head, setHead] = useState(null); // 재생 위치(초)
  const [previewing, setPreviewingS] = useState(false);
  const [prog, setProg] = useState(null); // { pct, txt }
  const setPreviewing = v => {
    r.previewing = v;
    setPreviewingS(v);
  };
  const ready = dur > 0 || r.ready;

  const showErr = msg => {
    if (r.timer) clearTimeout(r.timer);
    setErr(msg);
  };
  useEffect(() => {
    let dead = false;
    (async () => {
      let file = m.source;
      if (typeof m.source === 'function') {
        try {
          file = await m.source();
        } catch (e) {
          file = null;
        }
        if (dead) return;
        if (!file) return showErr('영상을 불러오지 못했어요');
      }
      r.url = URL.createObjectURL(file);
      setUrl(r.url);
      r.timer = setTimeout(() => {
        if (!r.ready) showErr('이 영상은 편집기에서 열 수 없어요');
      }, 20000);
    })();
    return () => {
      dead = true;
      if (r.timer) clearTimeout(r.timer);
    };
  }, []);
  const finish = file => {
    try {
      vidRef.current.pause();
    } catch (_) {}
    if (r.url) URL.revokeObjectURL(r.url);
    act.close();
    if (file !== undefined) act.save(file);
  };
  useBack(true, BACK.editor, () => finish(undefined));

  const onMeta = () => {
    const v = vidRef.current;
    r.ready = true;
    if (r.timer) clearTimeout(r.timer);
    setErr(null);
    setDur(v.duration || 0);
    setBarW(barRef.current.clientWidth);
  };
  const drag = isStart => e => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const h = e.currentTarget;
    const mv = ev => {
      const b = barRef.current.getBoundingClientRect();
      let f = Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width));
      setSel(cur => {
        const n = isStart ? { s: Math.min(f, cur.e - 0.02), e: cur.e } : { s: cur.s, e: Math.max(f, cur.s + 0.02) };
        const v = vidRef.current;
        v.currentTime = (isStart ? n.s : n.e) * dur;
        setHead(v.currentTime);
        return n;
      });
      setBarW(barRef.current.clientWidth);
    };
    const up = () => {
      h.removeEventListener('pointermove', mv);
      h.removeEventListener('pointerup', up);
    };
    h.addEventListener('pointermove', mv);
    h.addEventListener('pointerup', up);
  };
  const preview = () => {
    const v = vidRef.current;
    if (r.previewing) {
      v.pause();
      return;
    }
    v.currentTime = sel.s * dur;
    v.muted = false;
    v.play();
    setPreviewing(true);
  };
  const onTime = () => {
    const v = vidRef.current;
    setHead(v.currentTime);
    if (r.previewing && v.currentTime >= sel.e * dur) {
      v.pause();
      setPreviewing(false);
    }
  };
  const apply = async () => {
    const v = vidRef.current,
      s = sel.s * dur,
      e = sel.e * dur;
    if (e - s < 0.3) return act.toast('구간이 너무 짧아요');
    if (sel.e - sel.s >= 0.995) return finish(null); // 거의 전체면 원본 사용
    const grab = v.captureStream || v.mozCaptureStream;
    if (!grab || typeof MediaRecorder === 'undefined') {
      act.toast('이 기기에선 영상 자르기가 안 돼요. 원본으로 보낼게요');
      return finish(null);
    }
    const types = ['video/mp4;codecs=h264,aac', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mime =
      types.find(t => {
        try {
          return MediaRecorder.isTypeSupported(t);
        } catch (_) {
          return false;
        }
      }) || '';
    setProg({ pct: 0, txt: '처리 중…' });
    try {
      v.muted = false;
      v.volume = 1;
      v.currentTime = s;
      await new Promise(res => {
        v.onseeked = res;
      });
      const stream = grab.call(v);
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      rec.ondataavailable = ev => ev.data && ev.data.size && chunks.push(ev.data);
      const stopped = new Promise(res => (rec.onstop = res));
      rec.start(100);
      await v.play();
      await new Promise(res => {
        const tick = () => {
          const cur = v.currentTime;
          setProg({ pct: Math.min(100, ((cur - s) / (e - s)) * 100), txt: '처리 중… ' + fmt(cur - s) + ' / ' + fmt(e - s) });
          if (cur >= e || v.ended) {
            v.pause();
            res();
          } else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      rec.stop();
      await stopped;
      const outType = mime.split(';')[0] || 'video/webm';
      const blob = new Blob(chunks, { type: outType });
      if (!blob.size) throw new Error('empty');
      const ext = outType.includes('mp4') ? 'mp4' : 'webm';
      finish(new File([blob], 'trim_' + Date.now() + '.' + ext, { type: outType }));
    } catch (er) {
      setProg(null);
      act.toast('영상 자르기에 실패했어요. 원본으로 보낼게요');
      finish(null);
    }
  };
  const busy = !!prog;
  return (
    <>
      <div className="ped-top">
        <button className="x" onClick={() => finish(undefined)}>
          취소
        </button>
        <b>영상 자르기</b>
        <button className="save ap" disabled={!ready || busy} onClick={apply}>
          적용
        </button>
      </div>
      <div className="ped-wrap">
        <video
          className="vt-vid"
          ref={vidRef}
          playsInline
          webkit-playsinline=""
          preload="metadata"
          src={url || undefined}
          onLoadedMetadata={onMeta}
          onError={() => {
            if (!r.ready) showErr('이 영상 형식은 편집기에서 열 수 없어요');
          }}
          onTimeUpdate={onTime}
          onPause={() => {
            if (r.previewing) setPreviewing(false);
          }}
        />
        <div className={'vt-load' + (ready && !err ? ' hidden' : '')}>
          <div className={'vt-spin' + (err ? ' hidden' : '')} />
          <p className="vt-loadtxt">{err || '영상 불러오는 중…'}</p>
          <button className={'vt-fallback' + (err ? '' : ' hidden')} onClick={() => finish(null)}>
            원본 그대로 보내기
          </button>
        </div>
      </div>
      <div className="vt-ctrl">
        <div className="vt-time">
          <span className="vt-s">{fmt(sel.s * dur)}</span>
          <span className="vt-dur">전체 {fmt(dur)}</span>
          <span className="vt-e">{fmt(sel.e * dur)}</span>
        </div>
        <div className="vt-bar" ref={barRef}>
          <div className="vt-range" style={ready ? { left: sel.s * 100 + '%', width: (sel.e - sel.s) * 100 + '%' } : undefined} />
          <div className="vt-play" style={head != null && dur ? { left: Math.min(1, Math.max(0, head / dur)) * 100 + '%' } : undefined} />
          <div className="vt-h vt-hs" style={ready ? { left: sel.s * barW + 'px' } : undefined} onPointerDown={drag(true)} />
          <div className="vt-h vt-he" style={ready ? { left: sel.e * barW + 'px' } : undefined} onPointerDown={drag(false)} />
        </div>
        <div className="vt-row">
          <button className="vt-prev" disabled={busy} onClick={preview}>
            {previewing ? '⏸ 멈춤' : '▶ 구간 미리보기'}
          </button>
        </div>
        <p className="muted vt-note">양 끝 손잡이를 움직여 남길 구간을 정하세요. 적용하면 그 구간만 남겨 저장해요.</p>
        <div className={'vt-prog' + (prog ? '' : ' hidden')}>
          <div className="vt-progbar">
            <i style={prog ? { width: prog.pct + '%' } : undefined} />
          </div>
          <span className="vt-progtxt">{prog ? prog.txt : '처리 중…'}</span>
        </div>
      </div>
    </>
  );
}
