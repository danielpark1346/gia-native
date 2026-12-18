import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Feed } from './Feed.jsx';

// 기존 앱에서 호출: GiaReact.renderFeed(#feed 요소, 화면 모델)
// flushSync로 즉시 그려서, 바로 뒤에 오는 기존 코드(영상 자동재생·링크 미리보기·무한스크롤 감시)가 새 DOM을 찾을 수 있게 함
const roots = new WeakMap();
export function renderFeed(container, model) {
  let root = roots.get(container);
  if (!root) { container.textContent = ''; root = createRoot(container); roots.set(container, root); }
  flushSync(() => root.render(<Feed model={model} />));
}
export const version = 'react-feed-1';
