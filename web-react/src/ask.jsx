import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useBack } from './backstack.js';

/* 앱 모양에 맞춘 확인 창 (휴대폰 기본 확인 창 대신)
   ask('제목\n설명', { ok, no, bad, type }) → true(확인) · false(취소 단추) · null(바깥 누름·뒤로가기로 닫음)
   type: 이 글자를 똑같이 써야 확인 단추가 켜짐 */
const line = [];
let root = null,
  box = null,
  seq = 0;
const STOP = ['click', 'pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'keydown', 'contextmenu'];
function draw() {
  if (!root) {
    box = document.createElement('div');
    box.id = 'askBox';
    document.body.appendChild(box);
    root = createRoot(box);
    STOP.forEach(t => box.addEventListener(t, e => e.stopPropagation(), { passive: true })); // 뒤에 있는 화면이 같이 반응하지 않게
  }
  const q = line[0];
  root.render(q ? <Ask key={q.id} q={q} /> : null);
}
export function ask(msg, o = {}) {
  return new Promise(res => {
    line.push({ id: ++seq, msg: String(msg), o, res });
    if (line.length === 1) draw();
  });
}
function done(q, v) {
  if (line[0] !== q) return;
  line.shift();
  draw();
  q.res(v);
}

function Ask({ q }) {
  const { ok = '확인', no = '취소', bad, type } = q.o,
    [t, setT] = useState(''),
    card = useRef(null),
    born = useRef(Date.now());
  const cut = q.msg.indexOf('\n'),
    title = cut < 0 ? q.msg : q.msg.slice(0, cut),
    body = cut < 0 ? '' : q.msg.slice(cut).trim();
  const can = !type || t.trim() === type;
  useBack(true, 200, () => done(q, null));
  useEffect(() => {
    const was = document.activeElement;
    if (was && was.blur) was.blur();
    card.current.focus({ preventScroll: true });
    return () => {
      if (was && was.isConnected && was.focus && window.matchMedia('(pointer:fine)').matches) was.focus({ preventScroll: true });
    };
  }, []);
  const key = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      done(q, null);
    } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && !e.repeat && !e.nativeEvent.isComposing && can) {
      e.preventDefault();
      done(q, true);
    } else if (e.key === 'Tab') {
      const f = [...card.current.querySelectorAll('input,button:not(:disabled)')],
        i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  };
  return (
    <div
      className="ask"
      onKeyDown={key}
      onClick={e => {
        if (e.target === e.currentTarget && Date.now() - born.current > 350) done(q, null);
      }}
    >
      <div
        className="ask-card"
        ref={card}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="askT"
        aria-describedby={body ? 'askB' : undefined}
      >
        <b id="askT">{title}</b>
        {body ? (
          <p id="askB" className={body.includes('•') ? 'l' : undefined}>
            {body}
          </p>
        ) : null}
        {type ? (
          <input id="askIn" value={t} onChange={e => setT(e.target.value)} placeholder={type} autoComplete="off" aria-label={`"${type}" 입력`} />
        ) : null}
        <div className="ask-btns">
          <button type="button" className="ghost" id="askNo" onClick={() => done(q, false)}>
            {no}
          </button>
          <button type="button" className={'primary' + (bad ? ' bad' : '')} id="askOk" disabled={!can} onClick={() => done(q, true)}>
            {ok}
          </button>
        </div>
      </div>
    </div>
  );
}
