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
