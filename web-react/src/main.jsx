import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Feed } from './Feed.jsx';
import { ChatRoom, Inbox } from './Chat.jsx';
import { ActionsCtx } from './actions.js';

// 기존 앱에서 호출: GiaReact.renderFeed / renderChat / renderInbox (요소, 화면 모델, 동작 함수들)
// flushSync로 즉시 그려서, 바로 뒤의 기존 코드(스크롤 맞춤·영상 자동재생·링크 미리보기)가 새 DOM을 쓸 수 있게 함
const roots = new WeakMap();
function mount(container, el, actions) {
  let root = roots.get(container);
  if (!root) { container.textContent = ''; root = createRoot(container); roots.set(container, root); }
  flushSync(() => root.render(<ActionsCtx.Provider value={actions}>{el}</ActionsCtx.Provider>));
}
export const renderFeed = (c, model, actions) => mount(c, <Feed model={model} />, actions);
export const renderChat = (c, model, actions) => mount(c, <ChatRoom model={model} />, actions);
export const renderInbox = (c, model, actions) => mount(c, <Inbox model={model} />, actions);
export const version = 'react-3';
