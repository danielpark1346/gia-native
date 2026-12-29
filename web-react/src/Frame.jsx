import { useEffect, useLayoutEffect, useRef, lazy, Suspense } from 'react';
import { useActions } from './actions.js';
import { Viewer } from './Viewer.jsx';
import { Typing, ReplyBar, StickerPanel } from './ChatBits.jsx';
// 보낼 파일 막대는 파일을 고른 뒤에만 보여서, 올리기 화면 묶음과 같이 필요할 때 받음
const PendBar = lazy(() => import('./Upload.jsx').then(m => ({ default: m.PendBar })));
import { useBack, BACK, runBack } from './backstack.js';

// 앱 틀(그릇)과 브라우저 장치: 바텀시트 틀, 사진 뷰어 틀, 채팅 아래 줄들, 알림 문구(토스트),
// 채팅 모드 표시, 그리고 화면을 그리지 않는 장치들(키보드·뒤로가기·붙여넣기·영상 하나만 재생·전화번호 하이픈)

/* ----- 바텀시트 틀: 어두운 배경 + 시트 그릇. 안쪽은 시트마다 따로 그림 ----- */
export function ModalFrame({ m }) {
  const act = useActions();
  useBack(!!m.open, BACK.modal, () => act.backdrop());
  return (
    <div
      id="modal"
      className={'modal' + (m.open ? '' : ' hidden')}
      onClick={e => {
        if (e.target === e.currentTarget) act.backdrop();
      }}
    >
      <div className={'sheet' + (m.tall ? ' tall' : '')} id="sheet" />
    </div>
  );
}

/* ----- 사진·영상 뷰어 틀 ----- */
export function ViewerFrame({ m }) {
  return (
    <div id="viewer" className={'viewer' + (m.open ? '' : ' hidden')}>
      {m.open ? <Viewer key={m.v.key} m={m.v} /> : null}
    </div>
  );
}

/* ----- 채팅 아래 줄들: 입력 중 · 답장 · 보낼 사진 · 스티커 패널 ----- */
/* 메시지 요청 줄: 받은 쪽은 허용/거절, 보낸 쪽은 '요청 보냄' */
function ReqBar({ m }) {
  const act = useActions();
  if (m.mode === 'sent')
    return (
      <div className="reqbar sent" id="reqBar">
        💌 <b>요청 보냄</b> · {m.text}
      </div>
    );
  return (
    <div className="reqbar" id="reqBar">
      <p>
        <b>{m.title}</b>
        <span>{m.text}</span>
      </p>
      <div>
        <button type="button" id="reqNo" onClick={() => act.reqAnswer(false)}>
          거절
        </button>
        <button type="button" id="reqYes" className="ok" onClick={() => act.reqAnswer(true)}>
          허용
        </button>
      </div>
    </div>
  );
}
export function ChatBars({ m }) {
  return (
    <>
      {m.req ? <ReqBar m={m.req} /> : null}
      <div className={'typing-bar' + (m.typing ? '' : ' hidden')} id="typingBar">
        {m.typing ? <Typing m={m.typing} /> : null}
      </div>
      <div className={'rbar' + (m.reply ? '' : ' hidden')} id="replyBar">
        {m.reply ? <ReplyBar m={m.reply} /> : null}
      </div>
      <div className={'pendbar' + (m.pend ? (m.pend.files.length ? '' : ' only-stk') : ' hidden')} id="pendBar">
        {m.pend ? (
          <Suspense fallback={null}>
            <PendBar m={m.pend} />
          </Suspense>
        ) : null}
      </div>
      <div className={'stkpanel' + (m.stk.open ? '' : ' hidden')} id="stkPanel">
        {m.stk.packs ? <StickerPanel m={m.stk} /> : null}
      </div>
    </>
  );
}

/* ----- 화면 아래 잠깐 뜨는 알림 문구 ----- */
export function Toasts({ m }) {
  return (
    <>
      {m.list.map(t => (
        <div key={t.id} className={'toast' + (t.act ? ' has-act' : '')}>
          {t.msg}
          {t.act ? (
            <button type="button" onClick={t.act.fn}>
              {t.act.label}
            </button>
          ) : null}
        </div>
      ))}
    </>
  );
}

/* ----- 앱 높이: 실제 보이는 영역 높이를 --app-h로 (콜드스타트·OTA 직후 100dvh 오측정, 키보드 열림 대비) ----- */
const EDIT = 'textarea,[contenteditable="true"],input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file]):not([type=range])';
const editing = () => {
  const a = document.activeElement;
  return !!(a && a.matches && a.matches(EDIT) && a.getClientRects().length);
};
function setAppH() {
  try {
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    // 글 쓰는 중이 아니면 키보드도 없음 → 줄어든 채 남은 값(키보드 있을 때 높이)을 믿지 않고 화면 전체 높이를 씀
    const h = Math.round(editing() ? vh : Math.max(vh, window.innerHeight));
    if (h > 80) document.documentElement.style.setProperty('--app-h', h + 'px');
  } catch (_) {}
}
// 키보드가 내려갔다는 신호를 놓치면 화면이 키보드 높이만큼 잘린 채 남음 → 글 쓰는 중이 아닌데 키보드 상태면 스스로 되돌림
export function healKb() {
  try {
    if (editing()) return false;
    const b = document.body,
      r = document.documentElement,
      stuck = b.classList.contains('kb-open') || b.classList.contains('kb-android') || b.classList.contains('kb-sub');
    const short = (parseFloat(r.style.getPropertyValue('--app-h')) || 0) < window.innerHeight - 4;
    if (!stuck && !short) return false;
    b.classList.remove('kb-open', 'kb-sub', 'kb-android');
    r.style.setProperty('--kb', '0px');
    setAppH();
    return true;
  } catch (_) {
    return false;
  }
}
const cmtFit = () => window.dispatchEvent(new Event('gia:cmtfit')); // 열린 댓글 시트가 스스로 맞춤(Comments.jsx)

// 주소(#...)를 화면 이동으로: #room=, #post=, #log=, #calev=, 또는 탭 이름
export function parseHash(h) {
  h = (h || '').replace(/^#/, '');
  let fam = '';
  const fm = /&fam=([0-9a-f-]{36})$/i.exec(h);
  if (fm) {
    fam = fm[1];
    h = h.slice(0, fm.index);
  }
  for (const [p, kind] of [
    ['room=', 'room'],
    ['post=', 'post'],
    ['log=', 'log'],
    ['calev=', 'calev'],
  ])
    if (h.startsWith(p)) return { kind, val: decodeURIComponent(h.slice(p.length)), ...(fam ? { fam } : {}) };
  if (['album', 'today', 'feed', 'chat', 'cal'].includes(h)) return { kind: 'tab', val: h };
  return null;
}

/* ----- 화면을 그리지 않는 장치 모음 (앱 시작 때 한 번 붙임) ----- */
export function AppEnv({ m }) {
  const act = useActions();
  const mr = useRef(m);
  mr.current = m;
  // 채팅 모드 표시: 앱 맨 바깥 틀(#s-app)과 채팅 칸(#aside)의 표시를 지금 상태에 맞춤
  useLayoutEffect(() => {
    const app = document.getElementById('s-app'),
      aside = document.getElementById('aside');
    if (app) {
      app.classList.toggle('chat-mode', m.chatMode);
      app.classList.toggle('room-mode', m.roomMode);
    }
    if (aside && m.inboxMode != null) aside.classList.toggle('inbox-mode', m.inboxMode);
  }, [m.chatMode, m.roomMode, m.inboxMode]);
  // 화면 전체 표시: 부모(is-parent) · 읽기 전용(god-view) · 개발자 모드(dev-on) · 남자아기 테마(boy)
  const bodyKey = JSON.stringify(m.body || {});
  useLayoutEffect(() => {
    const bd = m.body || {};
    [
      ['parent', 'is-parent'],
      ['god', 'god-view'],
      ['dev', 'dev-on'],
      ['boy', 'boy'],
      ['friend', 'is-friend'],
    ].forEach(([k, c]) => {
      if (bd[k] != null) document.body.classList.toggle(c, !!bd[k]);
    });
  }, [bodyKey]);
  useEffect(() => {
    const off = [],
      handles = [];
    const on = (t, ev, fn, o) => {
      t.addEventListener(ev, fn, o);
      off.push(() => t.removeEventListener(ev, fn, o));
    };
    const body = document.body,
      root = document.documentElement;
    // 전화번호 칸: 입력하면서 하이픈 자동
    on(document, 'input', e => {
      const t = e.target;
      if (!t || t.tagName !== 'INPUT' || t.type !== 'tel') return;
      const atEnd = t.selectionStart === t.value.length,
        f = act.fmtPhone(t.value);
      if (f !== t.value) {
        t.value = f;
        if (atEnd) {
          try {
            t.selectionStart = t.selectionEnd = f.length;
          } catch (_) {}
        }
      }
    });
    // 영상은 한 번에 하나만 재생
    on(
      document,
      'play',
      e => {
        if (e.target.tagName === 'VIDEO') document.querySelectorAll('video').forEach(v => v !== e.target && v.pause());
      },
      true,
    );
    // 클립보드 이미지 붙여넣기 (Ctrl+V) → 채팅 보낼 사진
    on(document, 'paste', e => {
      if (!act.inRoom()) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const imgs = [];
      for (const it of items) {
        if (it.kind === 'file' && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) imgs.push(f);
        }
      }
      if (!imgs.length) return;
      e.preventDefault();
      act.addFiles(imgs);
    });
    // PC: 채팅 칸에 파일 끌어다 놓기
    const zone = document.getElementById('aside');
    if (zone) {
      const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
      ['dragenter', 'dragover'].forEach(ev =>
        on(zone, ev, e => {
          if (!act.inRoom() || !hasFiles(e)) return;
          e.preventDefault();
          zone.classList.add('aside-drop');
        }),
      );
      ['dragleave', 'dragend'].forEach(ev =>
        on(zone, ev, e => {
          if (e.target === zone) zone.classList.remove('aside-drop');
        }),
      );
      on(zone, 'drop', e => {
        zone.classList.remove('aside-drop');
        if (!act.inRoom()) return;
        const fs = [...(e.dataTransfer?.files || [])];
        if (!fs.length) return;
        e.preventDefault();
        act.addFiles(fs.slice(0, 10));
      });
    }
    // 키보드(웹): 입력칸에 포커스가 있으면 키보드가 올라온 것으로 봄. 앱(네이티브)은 아래 키보드 플러그인이 판단
    const typingNow = () => {
      const ae = document.activeElement;
      return !!(ae && ae.closest && ae.closest('.chat-f, .cmt-f'));
    };
    // PC: 옆으로 넘기는 줄(기록 단추·스토리·태그·사진 묶음…)을 마우스로 잡고 끌어서 넘기기. 끌었으면 놓을 때 단추가 눌리지 않게 함
    if (window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches) {
      let d = null,
        noClick = false,
        tm = 0;
      const rowOf = el => {
        for (let e = el; e && e !== body && e.nodeType === 1; e = e.parentElement) {
          if (e.scrollWidth - e.clientWidth > 2 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return e;
        }
        return null;
      };
      const end = () => {
        if (!d) return;
        const { el, on: moved, v } = d;
        d = null;
        if (!moved) return;
        noClick = true;
        setTimeout(() => {
          noClick = false;
        }, 0);
        const free = () => el.classList.remove('mdrag');
        if (!el._snap) {
          if (Math.abs(v) > 0.3) el.scrollBy({ left: v * 220, behavior: 'smooth' });
          return free();
        }
        const L0 = el.getBoundingClientRect().left,
          x = el.scrollLeft + v * 260,
          max = el.scrollWidth - el.clientWidth; // 사진 묶음처럼 칸에 맞춰 멈추는 줄: 가까운 칸으로
        const stops = [...el.children].map(c => Math.min(max, c.getBoundingClientRect().left - L0 + el.scrollLeft));
        el.scrollTo({ left: stops.reduce((b, s) => (Math.abs(s - x) < Math.abs(b - x) ? s : b), stops[0] || 0), behavior: 'smooth' });
        clearTimeout(tm);
        tm = setTimeout(free, 450);
      };
      on(document, 'mousedown', e => {
        if (e.button || !e.target.closest || e.target.closest('input,textarea,select,[contenteditable],canvas,video[controls]')) return;
        const el = rowOf(e.target);
        if (!el) return;
        clearTimeout(tm);
        document.querySelectorAll('.mdrag').forEach(x => x.classList.remove('mdrag'));
        el._snap = !/^none/.test(getComputedStyle(el).scrollSnapType || 'none');
        d = { el, x: e.clientX, y: e.clientY, s: el.scrollLeft, lx: e.clientX, lt: e.timeStamp, v: 0, on: false };
      });
      on(document, 'mousemove', e => {
        if (!d) return;
        if (!(e.buttons & 1)) return end();
        const dx = e.clientX - d.x;
        if (!d.on) {
          if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
          d.on = true;
          d.el.classList.add('mdrag');
          try {
            getSelection().removeAllRanges();
          } catch (_) {}
        }
        e.preventDefault();
        d.el.scrollLeft = d.s - dx;
        const dt = e.timeStamp - d.lt;
        if (dt > 0) {
          d.v = 0.6 * d.v + (0.4 * (d.lx - e.clientX)) / dt;
          d.lx = e.clientX;
          d.lt = e.timeStamp;
        }
      });
      on(document, 'mouseup', e => {
        if (d && e.timeStamp - d.lt > 80) d.v = 0;
        end();
      });
      on(window, 'blur', end);
      on(document, 'dragstart', e => {
        if (d) e.preventDefault();
      }); // 사진·링크 끌어내기 대신 넘기기
      on(
        document,
        'click',
        e => {
          if (noClick) {
            noClick = false;
            e.preventDefault();
            e.stopPropagation();
          }
        },
        true,
      );
    }
    // 키보드가 떠 있을 때 대화방의 스크롤 안 되는 곳(입력창·머리글·짧은 대화)을 잡고 밀면 화면이 통째로 끌려가 빈 공간이 생김 → 그 밀림만 막음
    if (zone) {
      let t0 = null;
      const canY = el => {
        for (let e = el; e && e !== zone; e = e.parentElement) {
          if (e.scrollHeight - e.clientHeight > 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return true;
        }
        return false;
      };
      on(
        zone,
        'touchstart',
        e => {
          const t = e.touches[0];
          t0 = e.touches.length === 1 && body.classList.contains('kb-open') && !canY(e.target) ? { x: t.clientX, y: t.clientY } : null;
        },
        { passive: true },
      );
      on(
        zone,
        'touchmove',
        e => {
          if (!t0 || !e.cancelable) return;
          const t = e.touches[0];
          if (Math.abs(t.clientY - t0.y) >= Math.abs(t.clientX - t0.x)) e.preventDefault();
        },
        { passive: false },
      );
    }
    const vv = window.visualViewport;
    const placeProg = () => {
      try {
        window.placeUpProg && window.placeUpProg();
      } catch (_) {}
    }; // 올리는 중 바를 입력창 위로 다시 맞춤
    // 화면이 키보드만큼 줄어드는 기기(아이폰·웹): 줄어든 만큼 스티커 칸도 줄여서 입력창이 제자리에 있게 하고, 키보드가 다 뜨면 스티커를 치움
    const full = {};
    const fitStk = () => {
      if (!vv || (vv.scale || 1) > 1.05) return;
      const w = window.innerWidth,
        h = Math.round(vv.height);
      if (!(full[w] >= h)) {
        full[w] = h;
        act.fullH(h);
      }
      const gap = full[w] - h,
        kb = gap > 150 ? gap : 0;
      root.style.setProperty('--stk-gap', kb + 'px');
      if (kb && typingNow()) act.kbShown(kb);
    };
    fitStk();
    [600, 1500].forEach(t => setTimeout(fitStk, t));
    if (vv) on(vv, 'resize', fitStk);
    if (vv)
      on(vv, 'resize', () => {
        setAppH();
        placeProg();
        setTimeout(placeProg, 120);
        if (!m.native) {
          const typing = typingNow();
          body.classList.toggle('kb-open', typing);
          if (typing) act.scrollChatInRoom();
        }
      });
    on(document, 'focusin', e => {
      if (!m.native && e.target.closest && e.target.closest('.chat-f, .cmt-f')) {
        body.classList.add('kb-open');
        setTimeout(() => act.scrollChatInRoom(true), 60);
      }
    });
    on(document, 'focusout', e => {
      if (!m.native && e.target.closest && e.target.closest('.chat-f, .cmt-f'))
        setTimeout(() => {
          if (!document.querySelector('.chat-f textarea:focus, .cmt-f input:focus')) body.classList.remove('kb-open');
        }, 120);
    });
    // 키보드 상태가 남아 화면이 잘리는 것 스스로 고치기: 화면을 만질 때, 글칸에서 나왔을 때, 1초마다 가볍게
    on(document, 'pointerdown', () => setTimeout(healKb, 350), { passive: true });
    on(document, 'focusout', () => setTimeout(healKb, 450));
    const kbWatch = setInterval(() => document.visibilityState === 'visible' && healKb(), 1000);
    off.push(() => clearInterval(kbWatch));
    // 앱 높이
    ['resize', 'orientationchange', 'pageshow'].forEach(ev =>
      on(window, ev, () => {
        setAppH();
        setTimeout(setAppH, 250);
      }),
    );
    on(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        setAppH();
        setTimeout(setAppH, 250);
      }
    });
    setAppH();
    [120, 400, 900].forEach(t => setTimeout(setAppH, t));
    // PC 넓은 화면이 되면 채팅 탭은 홈으로 (넓은 화면은 채팅이 옆에 늘 보임)
    const wide = window.matchMedia && matchMedia('(min-width:901px)');
    // 폰을 가로로 돌려도 넓은 화면이 됨 → 다시 세로로 오면 보던 대화로 돌아감 (넓은 동안 다른 탭으로 옮겼으면 그대로 둠)
    let cameFromChat = false;
    if (wide)
      on(wide, 'change', e => {
        const isWide = e && typeof e.matches === 'boolean' ? e.matches : wide.matches;
        if (isWide) {
          cameFromChat = mr.current.tab === 'chat';
          if (cameFromChat) act.setTab('album');
        } else if (cameFromChat) {
          cameFromChat = false;
          if (mr.current.tab === 'album') act.setTab('chat');
        }
      });
    // 주소(#...) 바뀜 → 해당 화면으로
    on(window, 'hashchange', () => {
      const r = parseHash(location.hash);
      if (r) act.route(r);
    });
    // 뒤로가기 순서: 열린 화면(뷰어 > 편집기 글자 입력 > 댓글 > 스토리 > 편집기 > 바텀시트) → 채팅방이면 목록 → 다른 탭이면 홈 → 홈이면 앱 종료
    const leaveRoomIfIn = () => {
      const c = mr.current;
      if (c.tab === 'chat' && c.inRoom) {
        act.leaveRoom();
        return true;
      }
      return false;
    };
    on(window, 'popstate', () => {
      leaveRoomIfIn();
    }); // 브라우저 뒤로: 채팅방 → 목록
    const Cap = window.Capacitor,
      P = Cap && Cap.Plugins;
    const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
    const listen = (pl, ev, fn) => {
      try {
        const h = pl.addListener(ev, fn);
        if (h) handles.push(h);
      } catch (_) {}
    };
    if (native && P && P.App && P.App.addListener) {
      const A = P.App;
      listen(A, 'appStateChange', ({ isActive }) => {
        // 안드로이드: 글 쓰다 다른 앱으로 가면 키보드가 내려갔다는 신호가 안 오기도 함 → 나갈 때 글칸에서 빠져나와 상태를 맞춤 (쓰던 글은 그대로)
        if (!isActive && editing() && Cap.getPlatform && Cap.getPlatform() === 'android') document.activeElement.blur();
        if (isActive) [0, 500].forEach(t => setTimeout(healKb, t));
        act.appActive(!!isActive);
      }); // 복귀 시 새로고침 / 백그라운드 갈 때 아이콘 배지
      listen(A, 'backButton', () => {
        if (runBack()) return;
        if (act.stkOpen()) {
          act.stkClose();
          return;
        } // 스티커가 떠 있으면 먼저 닫기
        if (leaveRoomIfIn()) return;
        const t = mr.current.tab;
        if (t && t !== 'album') {
          act.setTab('album');
          return;
        }
        if (A.exitApp) A.exitApp();
      });
    }
    // 키보드(앱): 플러그인이 주는 정확한 높이로. 안드로이드는 웹뷰가 안 줄고 창이 밀리니 앱 높이를 보이는 영역으로 고정(kb-android)
    if (native && P && P.Keyboard && P.Keyboard.addListener) {
      const KB = P.Keyboard,
        android = !!(Cap.getPlatform && Cap.getPlatform() === 'android');
      listen(KB, 'keyboardWillShow', info => {
        if (act.stkOpen() && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return; // 스티커로 막 바꾼 뒤 늦게 온 신호
        root.style.setProperty('--kb', ((info && info.keyboardHeight) || 0) + 'px');
        body.classList.add('kb-open');
        body.classList.remove('kb-sub');
        body.classList.toggle('kb-android', android);
        if (android) act.kbShown(Math.round((info && info.keyboardHeight) || 0)); // 같은 순간에 스티커를 치움 → 입력창이 그대로 있음
        setTimeout(() => {
          setAppH();
          act.scrollChatInRoom();
          cmtFit();
          placeProg();
        }, 60);
        setTimeout(placeProg, 300);
        setTimeout(setAppH, 260);
      });
      listen(KB, 'keyboardDidShow', () => {
        act.scrollChatInRoom();
        cmtFit();
        placeProg();
      });
      listen(KB, 'keyboardWillHide', () => {
        root.style.setProperty('--kb', '0px');
        body.classList.remove('kb-open', 'kb-sub', 'kb-android');
        [0, 80, 350].forEach(t => setTimeout(setAppH, t));
        setTimeout(cmtFit, 60);
        setTimeout(placeProg, 60);
        setTimeout(placeProg, 320);
      });
    }
    return () => {
      off.forEach(f => f());
      handles.forEach(h =>
        Promise.resolve(h)
          .then(x => x && x.remove && x.remove())
          .catch(() => {}),
      );
    };
  }, []);
  return null;
}
