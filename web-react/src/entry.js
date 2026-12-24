// 시작 파일: 공통 묶음(main.jsx 등)을 불러와 window.GiaReact 로 내보내고, 채팅은 바로·다음에 열 만한 화면은 조금 뒤 미리 받아 둠.
// host.js(본체)는 <script defer>라 이 파일이 실행된 뒤에 실행됨 (모듈·defer 스크립트는 문서 순서대로 실행)
import * as G from './main.jsx';
window.GiaReact = { ...G };
const later = () => G.preloadFor('album'); // 첫 화면(앨범)에서 다음에 열 만한 것만. 다른 탭으로 가면 그 탭 기준으로 더 받음(setTab)
const soon = () =>
  window.requestIdleCallback ? requestIdleCallback(() => G.preloadChat(), { timeout: 600 }) : setTimeout(() => G.preloadChat(), 300);
soon();
if (document.readyState === 'complete') setTimeout(later, 1500);
else
  window.addEventListener(
    'load',
    () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(later, { timeout: 4000 }) : later()), 1500),
    { once: true },
  );
