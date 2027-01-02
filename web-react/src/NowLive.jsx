import { useEffect, useState } from 'react';
import { useActions } from './actions.js';
import { NamoLive } from './NamoLive.jsx';
import { FEED_ROWS, feedStory, nowOf, growPlan, monthText } from './grow.js';
import { liveNow, dayFeeds } from './live.js';
import { withNeun, withIga } from './babyName.js';

// 가족이 남긴 기록을 받아 와, 기록이 바뀌거나 시간이 흐르면 바로 바뀜
export function useLive() {
  const act = useActions(),
    [x, setX] = useState(null),
    [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let dead = false,
      n = 0;
    const load = () =>
      Promise.resolve(act.live ? act.live() : null)
        .then(v => {
          if (dead || !v) return;
          setX(v);
          setNow(Date.now());
        })
        .catch(() => {});
    const see = () => document.visibilityState === 'visible' && load();
    load();
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setNow(Date.now());
      if (++n % 4 === 0) load();
    }, 15000);
    document.addEventListener('gia:logs', load);
    document.addEventListener('visibilitychange', see);
    return () => {
      dead = true;
      clearInterval(t);
      document.removeEventListener('gia:logs', load);
      document.removeEventListener('visibilitychange', see);
    };
  }, []);
  return [x, now];
}
export function LiveNow({ x, now }) {
  const v = x && liveNow(x, now);
  if (!v) return null;
  return (
    <div className={'lv ' + v.mood} id="lvNow">
      <b className="lv-h">
        <i />
        지금 {withNeun(x.name)}
      </b>
      <p>{v.say}</p>
      <div className="lv-t">
        {v.tiles.map(t => (
          <span key={t.k}>
            <em>{t.i}</em>
            <small>{t.t}</small>
            <b>{t.v}</b>
          </span>
        ))}
      </div>
      {v.today ? <small className="lv-d">{v.today}</small> : null}
    </div>
  );
}

/* ----- 대화방 안에서 펼쳐지는 먹는 이야기: 젖병 그림 · 우리 아기 기록 · 신호 맞히기 ----- */
const top = ml => +ml.split('~')[1].replace(/\D/g, '');
function Bottle({ p, on }) {
  const h = 46 * p;
  return (
    <svg viewBox="0 0 40 78" aria-hidden="true">
      <path d="M17 3q3-3 6 0l1 6h-8z" fill="#F4B8A0" />
      <rect x="11" y="9" width="18" height="7" rx="2.5" fill={on ? 'var(--accent)' : 'var(--line2)'} />
      <rect x="6" y="17" width="28" height="58" rx="9" fill="var(--bg)" stroke={on ? 'var(--accent)' : 'var(--line2)'} strokeWidth="2" />
      <rect className="fill" x="9" y={72 - h} width="22" height={h} rx="6" fill={on ? 'color-mix(in srgb,var(--accent) 42%,#fff)' : '#F1DFC4'} />
      <path d="M27 34h4M27 45h4M27 56h4" stroke="var(--line2)" strokeWidth="1.5" />
    </svg>
  );
}
const SIGN = { hungry: '😋 배고파요', full: '😌 배불러요', more: '⬆️ 늘려 주세요' };
const QUIZ = [
  ['✊', '손을 입으로 가져가요', 'hungry'],
  ['🍼', '한 병을 다 먹고도 더 찾아요', 'more'],
  ['🤐', '입을 꼭 다물어요', 'full'],
  ['👅', '입술을 핥거나 쩝쩝거려요', 'hungry'],
  ['🖐️', '꼭 쥐었던 손이 풀려요', 'full'],
  ['⏰', '평소보다 자주 배고파해요', 'more'],
  ['↩️', '먹다가 고개를 돌려요', 'full'],
  ['🤱', '젖이나 젖병 쪽으로 고개를 돌려요', 'hungry'],
];
const WHY = {
  hungry: '우는 것은 늦은 신호예요. 울기 전에 먹이면 더 편하게 먹어요.',
  full: '배부르다는 신호예요. 남은 것을 다 먹이지 않아도 돼요.',
  more: '양을 늘릴 때일 수 있어요. 한 번에 30ml씩만 늘려 보세요.',
};
function Quiz({ d, name }) {
  const [i, setI] = useState(0),
    [pick, setPick] = useState(null),
    [hit, setHit] = useState(0);
  const set = [0, 1, 2].map(n => QUIZ[(d * 3 + n) % QUIZ.length]);
  if (i >= 3)
    return (
      <div className="fp-q" id="fpDone">
        <div className="fp-nm">
          <NamoLive mood="joy" size={54} />
          <b>{hit === 3 ? `3개 다 맞혔어요! ${name} 마음을 잘 아시네요 💗` : `3개 중 ${hit}개 맞혔어요. 이제 다 아시는 거예요 💗`}</b>
        </div>
        {Object.entries(SIGN).map(([k, t]) => (
          <p key={k} className="fp-s">
            <b>{t}</b>
            {QUIZ.filter(q => q[2] === k)
              .map(q => q[1])
              .join(' · ')}
            <small>{WHY[k]}</small>
          </p>
        ))}
      </div>
    );
  const [e, t, a] = set[i];
  return (
    <div className="fp-q" id="fpQuiz">
      <small>
        {withIga(name)} 보내는 신호 맞히기 {i + 1}/3
      </small>
      <div className="fp-nm">
        <NamoLive mood={pick ? (pick === a ? 'joy' : 'talk') : 'think'} size={54} />
        <b>
          {e} {t}
        </b>
      </div>
      <div className="fp-a">
        {Object.entries(SIGN).map(([k, s]) => (
          <button
            type="button"
            key={k}
            data-q={k}
            disabled={!!pick}
            className={pick && k === a ? 'ok' : pick === k ? 'no' : ''}
            onClick={() => {
              setPick(k);
              if (k === a) setHit(hit + 1);
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {pick ? (
        <>
          <p className="fp-w">
            <b>{pick === a ? '맞아요! ' : `정답은 ${SIGN[a].replace(/^\S+ /, '')}. `}</b>
            {WHY[a]}
          </p>
          <button
            type="button"
            className="ai-btn on"
            id="fpNext"
            onClick={() => {
              setI(i + 1);
              setPick(null);
            }}
          >
            {i < 2 ? '다음 신호' : '결과 보기'}
          </button>
        </>
      ) : null}
    </div>
  );
}
export function FeedPlay() {
  const [x, now] = useLive(),
    [sel, setSel] = useState(null),
    [up, setUp] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setUp(true), 60);
    return () => clearTimeout(t);
  }, [!!x]);
  if (!x) return <p className="ai-note">{'기록을 살펴보고 있어요…'}</p>;
  const fs = feedStory(x.days);
  if (!fs) return <p className="ai-note">이제 이유식과 함께 먹는 때라 분유 양은 아기마다 많이 달라요.</p>;
  const cur = fs.rows.findIndex(r => r.on),
    k = sel == null ? cur : sel,
    r = FEED_ROWS[k],
    mine = dayFeeds(x, now),
    left = r[0] - x.days;
  return (
    <div className="fp" id="feedPlay">
      <div className={'fp-b' + (up ? ' up' : '')}>
        {FEED_ROWS.map((f, i) => (
          <button type="button" key={f[2]} className={i === k ? 'on' : ''} aria-pressed={i === k} onClick={() => setSel(i)}>
            {i === cur ? <i>{x.name}</i> : null}
            <Bottle p={top(f[3]) / 240} on={i === k} />
            <small>{f[2].replace('쯤', '')}</small>
          </button>
        ))}
      </div>
      <div className="fp-v" key={k}>
        <small>
          {k === cur ? `이맘때 아기는 한 번에` : left > 0 ? `${withNeun(x.name)} ${left}일 뒤에 만나요` : `${withIga(x.name)} 지나온 때예요`}
        </small>
        <b>{r[3]}</b>
        <small>분유 기준 · {r[4]}</small>
      </div>
      {mine ? (
        <p className="fp-m">
          <b>{x.name}의 하루</b>
          지난 24시간 동안 {mine.n}번 먹었어요.
          {mine.ml ? ` 젖병으로는 한 번에 평균 ${mine.ml}ml예요.` : ' 모유는 양보다 횟수를 봐요. 하루 8~12번쯤이 흔해요.'}
        </p>
      ) : null}
      <Quiz d={x.days} name={x.name} />
      <small className="ai-src">건강하게 태어난 아기의 일반 정보예요. 우리 아기에게 맞는 양은 소아청소년과와 상의하세요. 출처: {fs.src}</small>
    </div>
  );
}
/* ----- 이맘때 이야기도 그 자리에서: 보기 · 듣기 · 자기 · 곧 만날 모습을 눌러서 ----- */
export function StagePlay() {
  const [x] = useLive(),
    [k, setK] = useState(0);
  if (!x) return <p className="ai-note">{'이야기를 꺼내고 있어요…'}</p>;
  const nx = growPlan(x.days, x.done || {}).soon[0],
    l = nowOf(x.days).map(n => ({ i: n.h.split(' ')[0], t: n.h.split(' ')[1], s: n.s, src: n.src }));
  if (nx) l.push({ i: '🔜', t: '곧 만나요', when: `${monthText(nx.m)}이면 많은 아기가 해요`, rows: nx.rows, src: 'CDC' });
  const c = l[Math.min(k, l.length - 1)];
  if (!c) return <p className="ai-note">{withNeun(x.name)} 이제 하루하루 새로운 걸 해내는 때예요.</p>;
  return (
    <div className="fp" id="stagePlay">
      <div className="sp-t">
        {l.map((y, i) => (
          <button type="button" key={y.t} aria-pressed={y === c} onClick={() => setK(i)}>
            <span>{y.i}</span>
            {y.t}
          </button>
        ))}
      </div>
      <div className="sp-c" key={c.t}>
        <NamoLive mood="talk" size={54} />
        <div>
          {c.s ? <p>{c.s}</p> : <small>{c.when}</small>}
          {(c.rows || []).map(r => (
            <p key={r.k}>
              {r.i} {r.t}
            </p>
          ))}
        </div>
      </div>
      <small className="ai-src">아기마다 속도는 달라요. 출처: {c.src}</small>
    </div>
  );
}
