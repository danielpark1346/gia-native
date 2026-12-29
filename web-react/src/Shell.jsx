import { useRef, useState, useLayoutEffect } from 'react';
import { useActions } from './actions.js';
import { Icon } from './Icon.jsx';

// 앱 고정 틀(상단·탭 바)에서 바뀌는 부분: 글자 한 조각, 대화 탭 안읽음 배지, 오른쪽 위 ＋ 버튼

export const Text = ({ m }) => <>{m.text}</>;

export const ChatBadge = ({ m }) => (
  <span className={'badge' + (m.n ? '' : ' hidden')} id="chatBadge">
    {m.n > 99 ? '99+' : m.n}
  </span>
);

export function AddBtn({ m }) {
  const act = useActions();
  return (
    <button
      className={'icon' + (m.hidden ? ' hidden' : '')}
      id="btnAdd"
      title={m.title}
      aria-label={m.hidden ? undefined : m.title}
      onClick={() => act.run()}
    >
      <Icon svg={m.svg} />
    </button>
  );
}

/* 상단 로고 "Gia": 개발자 번호면 1.5초 안에 5번 누르면 개발자 모드 켜기/끄기 */
export function Wordmark({ m }) {
  const act = useActions(),
    t = useRef({ n: 0, tm: 0 }).current;
  const tap = () => {
    if (!m.dev) return;
    clearTimeout(t.tm);
    t.tm = setTimeout(() => {
      t.n = 0;
    }, 1500);
    if (++t.n < 5) return;
    t.n = 0;
    act.devToggle();
  };
  return (
    <b id="babyName" className="wordmark" title={m.title} onClick={tap}>
      {m.text}
    </b>
  );
}

/* ----- 탭 바 (하단, PC는 상단) ----- */
export function Tabs({ m }) {
  const act = useActions();
  return (
    <>
      {m.tabs.map(t => (
        <button key={t.t} data-tab={t.t} className={[t.on ? 'on' : '', t.cls].filter(Boolean).join(' ') || undefined} onClick={() => act.go(t.t)}>
          <Icon svg={t.icon} />
          {t.label != null ? <span className={t.labelCls || undefined}>{t.label}</span> : null}
          {t.t === 'chat' ? (
            <span className={'badge' + (m.badge ? '' : ' hidden')} id="chatBadge">
              {m.badge > 99 ? '99+' : m.badge}
            </span>
          ) : null}
          {t.dot != null ? <i className={'tab-dot' + (t.dot ? ' on' : '')} /> : null}
        </button>
      ))}
    </>
  );
}

/* ----- 상단 오른쪽: 설정 · 알림 벨 · 내 이름 칩 · ＋ 버튼 ----- */
export function TopRight({ m }) {
  const act = useActions();
  return (
    <>
      <button className="icon" id="btnSettings" title="설정" onClick={() => act.settings()}>
        <Icon svg={m.icons.settings} />
      </button>
      <button className="icon" id="btnBell" title="알림 설정" onClick={() => act.bell()}>
        <Icon svg={m.icons.bell} />
        <span className={'bdot' + (m.bellDot ? '' : ' hidden')} id="bellDot" />
      </button>
      <button className="chip" id="btnName" title="내 프로필 · 이름 변경" onClick={() => act.me()}>
        <span id="myAv">
          {m.me.url ? <img className="av-s" src={m.me.url} alt="" /> : <span className="av-s">{m.me.initial}</span>}
          <i className="pen-badge">
            <svg viewBox="0 0 24 24">
              <path d="M4 20h4L18.5 9.5l-4-4L4 16z" />
              <path d="M14 6l4 4" />
            </svg>
          </i>
        </span>
        <span id="myName">{m.me.name}</span>
        <em className="lbl">이름 변경</em>
        <em className="pen">✏️</em>
      </button>
      <Icon svg={m.icons.grad} />
      <AddBtn m={m.add} />
    </>
  );
}

/* ----- 앨범 위쪽 줄: 피드/앨범 보기 전환 + 날짜로 보기 ----- */
// 앨범 위쪽 줄 아이콘 (예전엔 index.html에 있던 그림을 시작할 때 복사해 왔음)
const BarIc = {
  feed: (
    <svg className="i" viewBox="0 0 24 24">
      <rect x="4" y="4" width="16" height="7" rx="2" />
      <rect x="4" y="13" width="16" height="7" rx="2" />
    </svg>
  ),
  grid: (
    <svg className="i" viewBox="0 0 24 24">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  ),
  cal: (
    <svg className="i" viewBox="0 0 24 24">
      <rect x="3" y="4.5" width="18" height="16.5" rx="3.5" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </svg>
  ),
};
export function AlbumBar({ m }) {
  const act = useActions();
  return (
    <>
      <div className="seg albumseg" id="albumView">
        <button type="button" data-v="feed" className={m.view === 'feed' ? 'on' : undefined} onClick={() => act.view('feed')}>
          {BarIc.feed}피드
        </button>
        <button type="button" data-v="grid" className={m.view === 'grid' ? 'on' : undefined} onClick={() => act.view('grid')}>
          {BarIc.grid}앨범
        </button>
      </div>
      <button className="ghost" id="btnCal" title="날짜로 보기" onClick={() => act.cal()}>
        {BarIc.cal}
      </button>
    </>
  );
}

/* ----- 앨범에 한꺼번에 올리는 중 표시 (어느 탭에서나 아래에 뜸) ----- */
export function BulkBar({ m }) {
  const act = useActions(),
    b = m.b;
  if (!b) return null;
  const end = !b.running,
    bad = b.fail + b.miss,
    pct = b.total ? Math.round(((b.done + b.fail + b.miss) / b.total) * 100) : 0;
  const text = end
    ? b.fail
      ? `${b.fail}장을 못 올렸어요`
      : `${b.miss}장은 다시 골라주세요`
    : b.waiting
      ? `인터넷 연결을 기다려요 ${b.done}/${b.total}`
      : `앨범에 올리는 중 ${b.done}/${b.total}`;
  return (
    <div className="bulkbar" id="bulkBarIn">
      <div className="bb-row">
        <b>{text}</b>
        {end && b.fail ? (
          <button id="bbRetry" onClick={() => act.retry()}>
            다시 시도
          </button>
        ) : end && bad ? (
          <button id="bbAgain" onClick={() => act.again()}>
            고르기
          </button>
        ) : null}
        <button id="bbX" aria-label={end ? '닫기' : '그만 올리기'} onClick={() => act.close()}>
          {end ? '닫기' : '그만'}
        </button>
      </div>
      {end ? null : (
        <i className="bb-line">
          <i style={{ width: pct + '%' }} />
        </i>
      )}
    </div>
  );
}

/* ----- 떠 있는 ＋ 버튼 (새 게시물) ----- */
export const Fab = ({ m }) => {
  const act = useActions();
  return (
    <button className={'fab' + (m.hidden ? ' hidden' : '')} id="fab" title="사진·영상 올리기" onClick={() => act.run()}>
      ＋
    </button>
  );
};

/* ----- 탭별 화면 틀 (앨범·오늘·수유·캘린더) -----
   안쪽 내용은 처음 HTML 그대로 한 번만 넣고(이후 React가 건드리지 않음), 보이기·숨기기만 React가 정함.
   앨범 화면은 좌우로 밀면 피드↔앨범 전환 (사진 넘기기·스토리·입력칸·영상 위에서는 무시). */
export function Panes({ m }) {
  const act = useActions(),
    sw = useRef({ x0: null, y0: 0, ok: false }).current;
  const swipe = {
    onTouchStart: e => {
      if (e.touches.length !== 1) {
        sw.x0 = null;
        return;
      }
      sw.ok = !e.target.closest('.car,.stories,.story,input,textarea,video');
      sw.x0 = e.touches[0].clientX;
      sw.y0 = e.touches[0].clientY;
    },
    onTouchEnd: e => {
      if (sw.x0 == null || !sw.ok) {
        sw.x0 = null;
        return;
      }
      const t = e.changedTouches[0],
        dx = t.clientX - sw.x0,
        dy = t.clientY - sw.y0;
      sw.x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) act.swipe(dx < 0 ? 'grid' : 'feed');
    },
  };
  // 화면 스크롤: 맨 위로 / 특정 칸(날짜 머리 등)으로
  useLayoutEffect(() => {
    const s = m.scroll;
    if (!s || !s.n) return;
    if (s.top) {
      const main = document.getElementById('main');
      if (main) main.scrollTop = 0;
      return;
    }
    const el = document.querySelector(s.sel);
    if (el) el.scrollIntoView({ behavior: 'smooth', ...(s.block ? { block: s.block } : {}) });
  }, [m.scroll && m.scroll.n]);
  // 탭 안쪽 틀. 각 칸은 비어 있고 내용은 그 칸에 붙는 화면(Stories·AlbumBar·Filter·Feed, Today·Calendar·FeedTab)이 그림
  return (
    <>
      {m.panes.map(id => (
        <div key={id} className={'pane' + (id === m.tab ? '' : ' hidden')} id={'p-' + id} {...(id === 'album' ? swipe : {})}>
          {id === 'album' ? (
            <>
              <div className="stories" id="stories" />
              <div className="bar" id="albumBar" />
              <div className="filt" id="albumFilter" />
              <div id="feed" />
            </>
          ) : (
            <span id={id + 'Slot'} style={{ display: 'contents' }} />
          )}
        </div>
      ))}
    </>
  );
}

/* ----- 채팅 입력창 ----- */
const POLL_SVG = '<svg class="i" viewBox="0 0 24 24"><path d="M5.5 19.5v-7M12 19.5v-15M18.5 19.5v-10"/></svg>';
export const KB_SVG =
  '<svg class="i" viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M7 9.5h.01M10.3 9.5h.01M13.7 9.5h.01M17 9.5h.01M7 12.5h.01M10.3 12.5h.01M13.7 12.5h.01M17 12.5h.01M9 15.7h6"/></svg>';
export function ChatInput({ m }) {
  const act = useActions();
  const [text, setText] = useState('');
  const ta = useRef(null);
  useLayoutEffect(() => {
    if (m.focusN && ta.current) ta.current.focus();
  }, [m.focusN]); // 답장 시작·사진 붙여넣기 뒤 입력칸에 커서
  const fit = () => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(120, el.scrollHeight) + 'px';
  };
  const submit = async e => {
    e && e.preventDefault();
    const body = text.trim();
    if (!body && !m.pend) return;
    if (body) {
      setText('');
      if (ta.current) ta.current.style.height = '';
    }
    const ok = await act.send(body);
    if (!ok && body) setText(body); // 실패하면 글 되돌림
  };
  const files = e => act.files(e);
  const show = !!text.trim() || m.pend > 0;
  if (m.locked) return null; // 메시지 요청을 받은 방: 허용 전에는 입력창 없음
  if (m.ai)
    return (
      // 나모 방: 사진·스티커 대신 마이크(말로 기록)
      <form className="chat-f ai-f" id="chatForm" onSubmit={submit}>
        <button
          type="button"
          className="cmedia ai-mic"
          id="aiMic"
          title="말로 기록"
          onClick={() => {
            try {
              document.activeElement && document.activeElement.blur();
            } catch (_) {}
            act.mic();
          }}
        >
          <Icon svg={m.micSvg} />
        </button>
        <div className="inwrap">
          <textarea
            ref={ta}
            id="chatIn"
            rows={1}
            placeholder={m.placeholder}
            maxLength={300}
            value={text}
            onChange={e => {
              setText(e.target.value);
              fit();
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && m.desktop()) {
                e.preventDefault();
                submit();
              }
            }}
            onFocus={() => act.focused()}
          />
        </div>
        <button
          className="sendbtn"
          id="sendBtn"
          title="보내기"
          style={text.trim() ? undefined : { display: 'none' }}
          onMouseDown={e => e.preventDefault()}
        >
          <Icon svg={m.icons.send} />
        </button>
      </form>
    );
  return (
    <form className="chat-f" id="chatForm" onSubmit={submit}>
      <button
        type="button"
        className="cmedia plus"
        id="chatPlus"
        title="첨부"
        onClick={() => {
          try {
            document.activeElement && document.activeElement.blur();
          } catch (_) {}
          document.body.classList.remove('kb-open');
          if (m.ios) {
            const f = document.getElementById('chatDoc');
            if (f) f.click();
          } else act.plus();
        }}
      >
        <Icon svg={m.icons.plus} />
      </button>
      {/* 아이폰은 파일 칸을 누르면 '사진 보관함·찍기·파일' 메뉴를 스스로 띄움 → 우리 메뉴를 앞에 또 두지 않음(두 번 고르지 않게). 투표는 입력칸 안 단추로 */}
      <input type="file" id="chatFile" accept="image/*,video/*" multiple hidden onChange={files} />
      <input type="file" id="chatCam" accept="image/*" capture="environment" hidden onChange={files} />
      <input type="file" id="chatDoc" multiple hidden onChange={files} />
      <div className="inwrap">
        <textarea
          ref={ta}
          id="chatIn"
          rows={1}
          placeholder={m.placeholder}
          maxLength={10000}
          value={text}
          onChange={e => {
            setText(e.target.value);
            fit();
            if (e.target.value.trim()) act.typing();
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && m.desktop()) {
              e.preventDefault();
              submit();
            }
          }}
          onFocus={() => act.focused()}
        />
        {m.ios && !show ? (
          <button type="button" className="cmedia stk pollb" id="pollBtn" title="투표 만들기" aria-label="투표 만들기" onClick={() => act.poll()}>
            <Icon svg={POLL_SVG} />
          </button>
        ) : null}
        <button
          type="button"
          className="cmedia stk"
          id="stkBtn"
          title={m.stkOpen ? '키보드' : '스티커'}
          onClick={() => {
            if (m.stkOpen && ta.current) ta.current.focus();
            else act.stk();
          }}
        >
          <Icon svg={m.stkOpen ? KB_SVG : m.icons.stk} />
        </button>
      </div>
      <button className="sendbtn" id="sendBtn" title="보내기" style={show ? undefined : { display: 'none' }} onMouseDown={e => e.preventDefault()}>
        <Icon svg={m.icons.send} />
      </button>
    </form>
  );
}
