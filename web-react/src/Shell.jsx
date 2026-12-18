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
