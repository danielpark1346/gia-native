import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Feed } from './Feed.jsx';
import { ActionsCtx } from './actions.js';

// 기존 앱에서 호출: GiaReact.renderFeed(#feed 요소, 화면 모델, 동작 함수들)
const roots = new WeakMap();
export function renderFeed(container, model, actions) {
  let root = roots.get(container);
  if (!root) { container.textContent = ''; root = createRoot(container); roots.set(container, root); }
  flushSync(() => root.render(<ActionsCtx.Provider value={actions}><Feed model={model} /></ActionsCtx.Provider>));
}
export const version = 'react-feed-2';
