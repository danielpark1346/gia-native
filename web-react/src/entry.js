// 시작 파일: 공통 묶음(main.jsx 등)을 불러와 window.GiaReact 로 내보내고, 나머지 화면은 켜고 조금 뒤 미리 받아 둠.
// host.js(본체)는 <script defer>라 이 파일이 실행된 뒤에 실행됨 (모듈·defer 스크립트는 문서 순서대로 실행)
import * as G from './main.jsx';
window.GiaReact = { ...G };
const later = () => G.preloadAll();
if (document.readyState === 'complete') setTimeout(later, 1500);
else window.addEventListener('load', () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(later, { timeout: 4000 }) : later()), 1500), { once: true });
