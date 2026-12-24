import { useActions } from './actions.js';
import terms from '../site/terms.html?raw';
import privacy from '../site/privacy.html?raw';
/* 약관 · 개인정보처리방침 (바텀시트). 웹의 terms.html·privacy.html 과 같은 글 하나를 씀 */
const bodyOf = h => h.slice(h.indexOf('<div class="date">'), h.indexOf('<div class="foot">'));
export function Legal({ m }) {
  const act = useActions(),
    p = m.which === 'privacy';
  return (
    <>
      <div className="sheet-h">
        <h3>{p ? '개인정보처리방침' : '이용약관'}</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <div className="sec legaltx" dangerouslySetInnerHTML={{ __html: bodyOf(p ? privacy : terms) }} />
    </>
  );
}
