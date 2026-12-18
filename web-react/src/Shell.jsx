import { useRef } from 'react';
import { useActions } from './actions.js';
import { Icon } from './Icon.jsx';

// 앱 고정 틀(상단·탭 바)에서 바뀌는 부분: 글자 한 조각, 대화 탭 안읽음 배지, 오른쪽 위 ＋ 버튼

export const Text = ({ m }) => <>{m.text}</>;

export const ChatBadge = ({ m }) => <span className={'badge' + (m.n ? '' : ' hidden')} id="chatBadge">{m.n > 99 ? '99+' : m.n}</span>;

export function AddBtn({ m }) {
  const act = useActions();
  return (
    <button className={'icon' + (m.hidden ? ' hidden' : '')} id="btnAdd" title={m.title} aria-label={m.hidden ? undefined : m.title} onClick={() => act.run()}>
      <Icon svg={m.svg} />
    </button>
  );
}

/* 상단 로고 "Gia": 개발자 번호면 1.5초 안에 5번 누르면 개발자 모드 켜기/끄기 */
export function Wordmark({ m }) {
  const act = useActions(), t = useRef({ n: 0, tm: 0 }).current;
  const tap = () => {
    if (!m.dev) return;
    clearTimeout(t.tm); t.tm = setTimeout(() => { t.n = 0; }, 1500);
    if (++t.n < 5) return; t.n = 0; act.devToggle();
  };
  return <b id="babyName" className="wordmark" title={m.title} onClick={tap}>{m.text}</b>;
}

/* ----- 탭 바 (하단, PC는 상단) ----- */
export function Tabs({ m }) {
  const act = useActions();
  return <>{m.tabs.map(t => (
    <button key={t.t} data-tab={t.t} className={[t.on ? 'on' : '', t.cls].filter(Boolean).join(' ') || undefined} onClick={() => act.go(t.t)}>
      <Icon svg={t.icon} />{t.label != null ? <span className={t.labelCls || undefined}>{t.label}</span> : null}
      {t.t === 'chat' ? <span className={'badge' + (m.badge ? '' : ' hidden')} id="chatBadge">{m.badge > 99 ? '99+' : m.badge}</span> : null}
      {t.dot != null ? <i className={'tab-dot' + (t.dot ? ' on' : '')} /> : null}
    </button>))}</>;
}

/* ----- 상단 오른쪽: 설정 · 알림 벨 · 내 이름 칩 · ＋ 버튼 ----- */
export function TopRight({ m }) {
  const act = useActions();
  return (
    <>
      <button className="icon" id="btnSettings" title="설정" onClick={() => act.settings()}><Icon svg={m.icons.settings} /></button>
      <button className="icon" id="btnBell" title="알림 설정" onClick={() => act.bell()}><Icon svg={m.icons.bell} /><span className={'bdot' + (m.bellDot ? '' : ' hidden')} id="bellDot" /></button>
      <button className="chip" id="btnName" title="내 프로필 · 이름 변경" onClick={() => act.me()}>
        <span id="myAv">{m.me.url ? <img className="av-s" src={m.me.url} alt="" /> : <span className="av-s">{m.me.initial}</span>}
          <i className="pen-badge"><svg viewBox="0 0 24 24"><path d="M4 20h4L18.5 9.5l-4-4L4 16z" /><path d="M14 6l4 4" /></svg></i></span>
        <span id="myName">{m.me.name}</span><em className="lbl">이름 변경</em><em className="pen">✏️</em>
      </button>
      <Icon svg={m.icons.grad} />
      <AddBtn m={m.add} />
    </>
  );
}

/* ----- 앨범 위쪽 줄: 피드/앨범 보기 전환 + 날짜로 보기 ----- */
export function AlbumBar({ m }) {
  const act = useActions();
  return (
    <>
      <div className="seg albumseg" id="albumView">
        <button type="button" data-v="feed" className={m.view === 'feed' ? 'on' : undefined} onClick={() => act.view('feed')}><Icon svg={m.icons.feed} />피드</button>
        <button type="button" data-v="grid" className={m.view === 'grid' ? 'on' : undefined} onClick={() => act.view('grid')}><Icon svg={m.icons.grid} />앨범</button>
      </div>
      <button className="ghost" id="btnCal" title="날짜로 보기" onClick={() => act.cal()}><Icon svg={m.icons.cal} /></button>
    </>
  );
}

/* ----- 떠 있는 ＋ 버튼 (새 게시물) ----- */
export const Fab = ({ m }) => { const act = useActions(); return <button className={'fab' + (m.hidden ? ' hidden' : '')} id="fab" title="사진·영상 올리기" onClick={() => act.run()}>＋</button>; };
