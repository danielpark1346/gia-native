import { useActions } from './actions.js';

// 웹 '앱 설치' 안내 화면 (예전엔 index.html의 고정 HTML + 본체가 innerHTML로 채움)
// m: { open, steps: [텍스트…], btn: 버튼글자|'', arrow }
// 단계 글의 **굵게** 부분만 굵게 표시 (HTML을 그대로 넣지 않음)
const Bold = ({ t }) => t.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p));

export function Install({ m }) {
  const act = useActions();
  return (
    <div id="install" className={'inst' + (m.open ? '' : ' hidden')}>
      <div className="gate">
        <img src="icons/gia-192.png" alt="" style={{ width: 88, height: 88, borderRadius: 22, boxShadow: 'var(--sh)' }} />
        <h1 style={{ marginTop: 12 }}>Gia 앱 설치</h1>
        <p>
          홈 화면에 설치하면 앱처럼 바로 열리고
          <br />
          수유 알림도 받을 수 있어요.
        </p>
        <div className="steps" id="instSteps">
          {m.steps.map((t, i) => (
            <div key={i}>
              <i>{i + 1}</i>
              <span>
                <Bold t={t} />
              </span>
            </div>
          ))}
        </div>
        {m.btn ? (
          <button className="primary" id="instBtn" onClick={() => act.press()}>
            {m.btn}
          </button>
        ) : null}
        <button
          className="muted"
          id="instSkip"
          style={{ marginTop: 14, padding: 10, fontSize: 'calc(14px*var(--fz,1))', textDecoration: 'underline' }}
          onClick={() => act.skip()}
        >
          설치 없이 웹에서 볼게요
        </button>
      </div>
      <div className={'arrow' + (m.arrow ? '' : ' hidden')} id="instArrow">
        ⬇️
      </div>
    </div>
  );
}
