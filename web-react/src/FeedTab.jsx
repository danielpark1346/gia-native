import { useState, useEffect, Fragment } from 'react';
import { useActions } from './actions.js';
import { useTopic } from './store.js';
import { R as RADIO, stop as radioStop } from './radio.js';

// 수유 탭: 아기 캐릭터(배부름) · 수유 타이머(좌·우·젖병) · 수면 타이머 · 자장가 · 라디오 버튼 · 일주일 수유 정리표 · 수유 가이드
// + 바텀시트: 수유 기록하기(고르기) · 젖병 먹이기. 시간 계산·저장은 앱이, 그리기·누르기는 여기서.

const Head = ({ children }) => {
  const act = useActions();
  return (
    <div className="sheet-h">
      <h3>{children}</h3>
      <button data-close="" onClick={() => act.close()}>
        ✕
      </button>
    </div>
  );
};

/* 라디오 줄: 누르면 라디오 창, 나오는 중이면 옆에 끄기 */
function RadioBtn({ open }) {
  useTopic('radio');
  const st = RADIO.st;
  return (
    <div className="rd-open">
      <button type="button" className="ghost" id="radioBtn" onClick={open}>
        📻{' '}
        {st ? (
          <>
            <b>{st.name}</b>{' '}
            <small className="muted">
              {RADIO.s === 'on' ? '나오는 중' : RADIO.s === 'load' ? '여는 중' : RADIO.s === 'pause' ? '멈춤' : '안 나와요'}
            </small>
          </>
        ) : (
          <>
            라디오 듣기 <small className="muted">KBS·MBC·SBS·클래식·빗소리</small>
          </>
        )}
      </button>
      {st ? (
        <button type="button" className="ghost" id="radioOff" aria-label="라디오 끄기" onClick={() => radioStop()}>
          ■ 끄기
        </button>
      ) : null}
    </div>
  );
}

/* ----- 아기 캐릭터 그림 (표정별) ----- */
const EYES = {
  happy: <path d="M78 112q8-9 16 0M126 112q8-9 16 0" className="ln" />,
  smile: (
    <>
      <circle cx="86" cy="112" r="5.5" className="ey" />
      <circle cx="134" cy="112" r="5.5" className="ey" />
      <circle cx="88" cy="110" r="1.8" fill="#fff" />
      <circle cx="136" cy="110" r="1.8" fill="#fff" />
    </>
  ),
  eat: <path d="M78 112q8-9 16 0M126 112q8-9 16 0" className="ln" />,
  hmm: (
    <>
      <path d="M76 104l14-5M144 104l-14-5" className="ln" />
      <circle cx="86" cy="114" r="5" className="ey" />
      <circle cx="134" cy="114" r="5" className="ey" />
    </>
  ),
  cry: (
    <>
      <path d="M76 108q10 8 20 0M124 108q10 8 20 0" className="ln" />
      <path d="M76 102l16-6M144 102l-16-6" className="ln" />
    </>
  ),
  sleep: <path d="M78 112q8 7 16 0M126 112q8 7 16 0" className="ln" />,
};
const MOUTH = {
  happy: (
    <>
      <path d="M96 128q14 16 28 0z" fill="#E2506F" />
      <path d="M103 133q7 5 14 0" fill="#FF9AAE" />
    </>
  ),
  smile: <path d="M100 130q10 9 20 0" className="ln" />,
  eat: <ellipse cx="110" cy="132" rx="7" ry="6" fill="#E2506F" />,
  hmm: <ellipse cx="110" cy="134" rx="5" ry="4" fill="#C9466A" />,
  cry: (
    <>
      <path d="M94 140q16-22 32 0z" fill="#C9466A" />
      <path d="M100 138q10-6 20 0" fill="#FF8EA5" />
    </>
  ),
  sleep: <path d="M104 132q6 3 12 0" className="ln" />,
};
const EXTRA = {
  eat: (
    <g className="bottle">
      <rect x="122" y="118" width="30" height="16" rx="6" fill="#fff" transform="rotate(-20 137 126)" />
      <rect x="146" y="113" width="10" height="12" rx="3" fill="#FFB3C7" transform="rotate(-20 151 119)" />
      <rect x="126" y="122" width="16" height="8" rx="3" fill="#FFF2C4" transform="rotate(-20 134 126)" />
    </g>
  ),
  cry: (
    <>
      <path className="tear t1" d="M80 118q-4 10 0 14q4-4 0-14z" fill="#8FD3FF" />
      <path className="tear t2" d="M140 118q-4 10 0 14q4-4 0-14z" fill="#8FD3FF" />
    </>
  ),
  hmm: <path className="sweat" d="M156 84q-6 10 0 14q6-4 0-14z" fill="#8FD3FF" />,
};
function PetSVG({ face }) {
  return (
    <svg viewBox="0 0 220 210" className="pet-svg" aria-hidden="true">
      <defs>
        <radialGradient id="pg" cx="50%" cy="40%" r="60%">
          <stop offset="0" stopColor="var(--baby-g1)" />
          <stop offset="1" stopColor="var(--baby-g2)" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="200" rx="62" ry="7" fill="rgba(0,0,0,.35)" className="shadow" />
      <g className="body">
        <circle cx="46" cy="52" r="26" fill="url(#pg)" />
        <circle cx="46" cy="52" r="13" fill="var(--baby-ear)" />
        <circle cx="174" cy="52" r="26" fill="url(#pg)" />
        <circle cx="174" cy="52" r="13" fill="var(--baby-ear)" />
        <ellipse cx="110" cy="168" rx="60" ry="32" fill="url(#pg)" />
        <circle cx="110" cy="106" r="84" fill="url(#pg)" />
        <ellipse cx="110" cy="118" rx="60" ry="56" fill="#FFE7DE" />
        <path d="M58 92q20-44 64-38q24 4 40 30q-30-14-52-2q-10-18-26 4q-12-6-26 6z" fill="#5B3A36" />
        <ellipse cx="74" cy="128" rx="11" ry="7" fill="var(--baby-cheek)" opacity=".75" />
        <ellipse cx="146" cy="128" rx="11" ry="7" fill="var(--baby-cheek)" opacity=".75" />
        {EYES[face]}
        {MOUTH[face]}
        {EXTRA[face] || null}
        <circle cx="58" cy="176" r="15" fill="#FFE7DE" />
        <circle cx="162" cy="176" r="15" fill="#FFE7DE" />
      </g>
    </svg>
  );
}

/* ----- 아기 캐릭터: 쓰다듬으면 말풍선·하트 ----- */
let popId = 0;
function Pet({ p }) {
  const [say, setSay] = useState(null),
    [poke, setPoke] = useState(0),
    [pops, setPops] = useState([]);
  useEffect(() => {
    setSay(null);
  }, [p.say, p.st]); // 상태가 바뀌어 새 말을 받으면 쓰다듬은 말은 지움
  const tap = () => {
    const lines =
      p.st === 'hungry'
        ? ['응애~ 맘마!!', '쓰다듬어도 배고파요 😭']
        : p.st === 'sleeping'
          ? ['쉿… 자고 있어요 🤫', '음냐음냐…']
          : ['까꿍! 👶', '헤헤 간지러워요', `${p.meName} 좋아요 💕`, '안아주세요~', '꺄르르~'];
    setSay(lines[Math.floor(Math.random() * lines.length)]);
    setPoke(0);
    requestAnimationFrame(() => setPoke(n => n + 1)); // 같은 효과를 다시 재생
    const add = Array.from({ length: 4 }, (_, i) => ({
      id: ++popId,
      ch: p.st === 'sleeping' ? 'z' : '♥',
      left: 35 + Math.random() * 30 + '%',
      delay: i * 0.12 + 's',
    }));
    setPops(a => [...a, ...add]);
    setTimeout(() => setPops(a => a.filter(x => !add.includes(x))), 1600);
    navigator.vibrate?.(12);
  };
  return (
    <div className={`pet st-${p.st}` + (p.full < 25 ? ' low' : '')} id="pet">
      <div className="pet-stage">
        <div className="bubble">{say ?? p.say}</div>
        <div className="fx">
          {p.fx === 'zzz' ? (
            <>
              <i>Z</i>
              <i>z</i>
              <i>z</i>
            </>
          ) : p.fx === 'hearts' ? (
            <>
              <i>♥</i>
              <i>♥</i>
              <i>♥</i>
            </>
          ) : null}
          {pops.map(x => (
            <i key={x.id} className="pop" style={{ left: x.left, animationDelay: x.delay }}>
              {x.ch}
            </i>
          ))}
        </div>
        <button className={'pet-char' + (poke ? ' poke' : '')} id="petTap" title={`${p.name} 쓰다듬기`} onClick={tap}>
          <PetSVG face={p.face} />
        </button>
      </div>
      <div className="pet-info">
        <div className="pet-name">
          <b>{p.name}</b>
          <span className="mood">{p.mood}</span>
        </div>
        <div className="gauge">
          <span>🍼 배부름</span>
          <i>
            <b id="petFull" style={{ width: p.full + '%' }} />
          </i>
          <em id="petFullN">{p.full + '%'}</em>
        </div>
        <div className="pet-sub" id="petSub">
          <span>{p.last}</span>
          {p.next ? <span className="nx">{p.next}</span> : null}
        </div>
      </div>
    </div>
  );
}

/* ----- 일주일 수유 정리표 (막대·꺾은선 + 표) ----- */
function FeedWeekBody({ w, parent, wd }) {
  const [show, setShow] = useState({ formula: true, pumped: true, breast: true, count: true });
  if (!w.feedsN)
    return (
      <p className="muted" style={{ textAlign: 'center', padding: 24 }}>
        이 주엔 수유 기록이 없어요.
      </p>
    );
  // 막대 위 숫자는 켜 둔 지표 수만큼 줄이 쌓임 → 그만큼 위쪽을 비워 안 잘리게
  const lines = ['formula', 'pumped', 'breast'].filter(k => show[k]).length;
  const data = w.data,
    W = 340,
    PL = 8,
    PR = 8,
    PT = 12 + lines * 10,
    H = 172 + PT,
    PB = 34,
    pw = W - PL - PR,
    ph = H - PT - PB,
    bw = pw / 7,
    yBase = PT + ph;
  const maxMl = Math.max(1, ...data.map(d => Math.max(d.fMl, d.pMl))),
    maxBr = Math.max(1, ...data.map(d => d.brMin)),
    maxCnt = Math.max(1, ...data.map(d => d.cnt));
  const METRICS = [
    { key: 'formula', color: '#FFB86B', val: d => d.fMl, max: maxMl, u: '㎖' },
    { key: 'pumped', color: '#F5C84C', val: d => d.pMl, max: maxMl, u: '㎖' },
    { key: 'breast', color: '#FF8FA3', val: d => d.brMin, max: maxBr, u: '분' },
  ];
  const barM = METRICS.filter(m => show[m.key]);
  const n = Math.max(1, barM.length),
    tw = Math.min(9, (bw - 8) / n),
    gap = 2,
    grpW = tw * n + gap * (n - 1);
  const cxOf = i => PL + bw * i + bw / 2,
    yCnt = c => yBase - (c / maxCnt) * (ph * 0.85);
  const leg = (k, color, name, line) => (
    <button className={'fw-leg' + (show[k] ? '' : ' off')} data-k={k} onClick={() => setShow(s => ({ ...s, [k]: !s[k] }))}>
      <b style={{ color }}>{line ? '─●' : '■'}</b>
      {' ' + name}
    </button>
  );
  const row = (label, vals, cls) => (
    <tr>
      <th>{label}</th>
      {vals.map((v, i) => (
        <td key={i} className={cls || undefined}>
          {v}
        </td>
      ))}
    </tr>
  );
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <line x1={PL} y1={PT + ph} x2={W - PR} y2={PT + ph} stroke="var(--line)" />
        {data.map((d, i) => {
          const cx = cxOf(i);
          const active = barM.map(m => ({ m, v: m.val(d) })).filter(x => x.v);
          const tallest = Math.max(0, ...active.map(x => (x.v / x.m.max) * ph));
          return (
            <Fragment key={d.dk}>
              {active.map((x, k) => (
                <text
                  key={'v' + k}
                  x={cx}
                  y={(yBase - tallest - 4 - (active.length - 1 - k) * 10).toFixed(1)}
                  fontSize="8"
                  fill={x.m.color}
                  textAnchor="middle"
                  fontWeight="700"
                >
                  {x.v + x.m.u}
                </text>
              ))}
              {barM.map((m, j) => {
                const v = m.val(d);
                if (!v) return null;
                const bh = (v / m.max) * ph,
                  x = cx - grpW / 2 + j * (tw + gap);
                return (
                  <rect
                    key={'b' + j}
                    x={x.toFixed(1)}
                    y={(yBase - bh).toFixed(1)}
                    width={tw.toFixed(1)}
                    height={bh.toFixed(1)}
                    fill={m.color}
                    rx="1.5"
                  />
                );
              })}
              <text x={cx} y={H - 19} fontSize="9.5" fill="var(--sub)" textAnchor="middle">
                {d.lbl}
              </text>
              <text x={cx} y={H - 6} fontSize="9.5" fill="#7C6CF0" textAnchor="middle" fontWeight="700">
                {d.cnt + '회'}
              </text>
            </Fragment>
          );
        })}
        {show.count ? (
          <>
            <path
              d={'M' + data.map((d, i) => cxOf(i).toFixed(1) + ' ' + yCnt(d.cnt).toFixed(1)).join(' L')}
              fill="none"
              stroke="#7C6CF0"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {data.map((d, i) => (
              <circle key={'c' + i} cx={cxOf(i).toFixed(1)} cy={yCnt(d.cnt).toFixed(1)} r="2.6" fill="#7C6CF0" />
            ))}
          </>
        ) : null}
      </svg>
      <div className="fw-legs">
        {leg('formula', '#FFB86B', '분유')}
        {leg('pumped', '#F5C84C', '유축')}
        {leg('breast', '#FF8FA3', '모유 시간')}
        {leg('count', '#7C6CF0', '수유 횟수', true)}
      </div>
      <p className="muted" style={{ textAlign: 'center', fontSize: 'calc(10.5px*var(--fz,1))', margin: '2px 0 8px' }}>
        지표를 눌러 켜고 끄며 비교하세요 · 분유·유축은 ㎖, 모유 시간은 분 기준
      </p>
      <div className="fwtable-wrap">
        <table className="fwtable">
          <thead>
            <tr>
              <th />
              {data.map(d => (
                <th key={d.dk}>
                  {d.date}
                  <small>{wd[d.dow]}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row(
              '수유',
              data.map(d => (d.cnt ? d.cnt + '회' : '—')),
            )}
            {row(
              '🌙 밤',
              data.map(d => (d.cnt ? d.nCnt + '회' : '—')),
              'muted',
            )}
            {row(
              '☀️ 낮',
              data.map(d => (d.cnt ? d.dCnt + '회' : '—')),
              'muted',
            )}
            {row(
              '🍼 분유',
              data.map(d => (d.fMl ? d.fMl + '㎖' : '—')),
            )}
            {row(
              '🥛 유축',
              data.map(d => (d.pMl ? d.pMl + '㎖' : '—')),
            )}
            {row(
              '🤱 모유',
              data.map(d => (d.brN ? d.brN + '회' : '—')),
            )}
            {row(
              '모유 합계',
              data.map(d => (d.brMin ? d.brMin + '분' : '—')),
            )}
            {parent
              ? row(
                  '└ 좌',
                  data.map(d => (d.lMin ? d.lMin + '분' : '—')),
                  'muted',
                )
              : null}
            {parent
              ? row(
                  '└ 우',
                  data.map(d => (d.rMin ? d.rMin + '분' : '—')),
                  'muted',
                )
              : null}
          </tbody>
        </table>
      </div>
      {parent ? (
        <p className="muted" style={{ textAlign: 'center', fontSize: 'calc(10.5px*var(--fz,1))', margin: '8px 0 2px' }}>
          🔒 모유 좌·우 시간은 엄마·아빠에게만 보여요
        </p>
      ) : null}
    </>
  );
}

/* ===== 수유 탭 ===== */
const LULLABIES = [
  ['brahms', '🎵', '브람스'],
  ['twinkle', '⭐', '반짝반짝'],
  ['mozart', '🎼', '모차르트'],
  ['beethoven', '🎻', '베토벤'],
  ['furelise', '🎹', '엘리제를 위하여'],
  ['canon', '🎶', '캐논'],
  ['minuet', '🎼', '미뉴에트'],
  ['white', '🌊', '백색소음'],
  ['rain', '🌧️', '빗소리'],
  ['shush', '💗', '쉬~ 소리'],
];
export function FeedTab({ m }) {
  const act = useActions();
  const fo = m.canFeed === false ? ' hidden' : '',
    nfo = m.canFeed === true ? ' hidden' : '',
    po = m.parent === false ? ' hidden' : '',
    to = m.canTimer === false ? ' hidden' : '';
  const where = k =>
    k === 'none' ? (
      <p className="muted tmwhere">⏱ 시간만 재요. 기록은 어디에도 남지 않아요.</p>
    ) : k === 'home' && m.home ? (
      <p className="muted tmwhere">
        여기에는 남지 않고 <b>{m.home.name}</b>에게 기록돼요.
        {m.home.many ? (
          <>
            {' '}
            <button type="button" className="lnk" onClick={() => act.homeNext()}>
              아기 바꾸기
            </button>
          </>
        ) : null}
      </p>
    ) : null;
  const side = (s, cls, label) => {
    const x = m.sides ? m.sides[s] : null;
    return (
      <button className={cls + (x && x.run ? ' run' : '')} id={'side' + s} onClick={() => act.side(s)}>
        <b>{label}</b>
        <span className="t">{x ? x.t : '00:00'}</span>
        <small>{x ? x.sub : s === 'B' ? '탭해서 시작 · 분유·ml 선택' : '탭해서 시작'}</small>
      </button>
    );
  };
  const t = m.timer;
  return (
    <>
      <div className="feed-h">
        <div>
          <b className={'feed-only' + fo}>🍼 오늘의 수유를 기록하세요</b>
          <b className={'nofeed-only' + nfo}>
            🍼 <span className="js-baby">{m.babyName}</span>의 오늘 맘마 기록
          </b>
          <small className={'muted feed-only' + fo}>위쪽 ⊕ 버튼이나 아래 타이머로 기록해요</small>
        </div>
        {m.alarm ? (
          <button type="button" className={'feed-alarm' + (m.alarm.on ? '' : ' off')} id="feedAlarmBtn" onClick={() => act.alarm()}>
            <span>{m.alarm.on ? '⏰' : '🔕'}</span>
            {m.alarm.on ? `${m.alarm.t}마다` : '알림 꺼짐'}
          </button>
        ) : null}
      </div>
      {m.pet ? <Pet p={m.pet} /> : <div className="pet" id="pet" />}
      <div className={'box' + to} id="feedBox">
        <h3>🍼 수유 타이머</h3>
        {where(m.to)}
        <div className={'hint' + (m.hint ? '' : ' hidden')} id="sideHint">
          {m.hint || ''}
        </div>
        <div className="sides">
          {side('L', 'side', '왼쪽')}
          {side('R', 'side', '오른쪽')}
        </div>
        {side('B', 'side side-rect', '🍼 젖병')}
        <div className="muted" id="botInfo" style={{ textAlign: 'center', margin: '6px 0 0' }}>
          {m.bot ? (
            <>
              젖병: <b style={{ color: 'var(--ink)' }}>{m.bot}</b>{' '}
              <button type="button" id="botEdit" className="lnk" onClick={() => act.bottle()}>
                수정
              </button>
            </>
          ) : null}
        </div>
        <div className={'feed1h' + (t && t.f1 ? (t.f1.over ? ' over' : '') : ' hidden')} id="feed1h">
          {t && t.f1 ? (
            t.f1.over ? (
              <>
                ⚠️ 수유 시작 후 <b>1시간 지났어요</b>
                {` (${t.f1.el}) — 분유는 지금 바로 먹여주세요`}
              </>
            ) : (
              <>
                ⏱ 수유 시작 후 <b>{t.f1.el}</b> · 분유 먹일 수 있는 1시간까지 <b>{t.f1.remain}</b> 남음
              </>
            )
          ) : null}
        </div>
        <div className="muted" style={{ textAlign: 'center', margin: '12px 0 10px' }} id="bfTotal">
          {!t ? (
            '왼쪽·오른쪽·젖병 중 아무거나 누르면 전체 수유 시간이 흘러가요'
          ) : t.start ? (
            <>
              {`${t.startAt} 시작 · 전체 경과 `}
              <b style={{ color: 'var(--ink)' }}>{t.el}</b>
              {t.bf ? ` · 모유 시간 ${t.bf}` : ''}
              <br />
              <small>모유·젖병 모두 이 시간 안에 기록돼요 · '수유 완료·저장'을 누르면 끝나요</small>
            </>
          ) : (
            '모유 좌/우 또는 젖병을 누르면 전체 수유 시간이 흘러가요'
          )}
        </div>
        <button
          className="primary"
          id="feedStart"
          style={{ width: '100%', ...(t && t.start ? { display: 'none' } : {}) }}
          onClick={() => act.start()}
        >
          ▶ 수유 시작하기
        </button>
        <div className="row" id="feedRunBtns" style={t && t.start ? undefined : { display: 'none' }}>
          <button className="ghost" id="bfReset" onClick={() => act.reset()}>
            취소
          </button>
          <button className="primary" id="bfSave" onClick={() => act.save()}>
            {m.to === 'none' ? '수유 끝내기' : '수유 완료 · 저장'}
          </button>
        </div>
        {m.canFeed === false ? null : (
          <button className="ghost" id="feedManual" style={{ width: '100%', marginTop: 8 }} onClick={() => act.manual()}>
            ✍️ 시간·양 직접 입력
          </button>
        )}
      </div>
      <div className={'box' + to} id="sleepBox">
        <h3>😴 수면 타이머</h3>
        {where(m.sleepTo)}
        <div className="row">
          <div>
            <div className="status">
              <span className="big" id="sleepT">
                {m.sleep ? m.sleep.t : '—'}
              </span>
            </div>
            <div className="muted" id="sleepSub">
              {m.sleep ? m.sleep.sub : '아기가 잠들면 눌러주세요'}
            </div>
          </div>
          <button className="primary" id="sleepBtn" style={{ flex: '0 0 46%' }} onClick={() => act.sleep()}>
            {m.sleep ? (m.sleepTo === 'none' ? m.sleep.btn.replace(' · 저장', '') : m.sleep.btn) : '잠들었어요'}
          </button>
        </div>
        {m.parent === false ? null : (
          <button className="ghost" id="sleepManual" style={{ width: '100%', marginTop: 8 }} onClick={() => act.sleepManual()}>
            ✍️ 시간 직접 입력
          </button>
        )}
        <div className="lulla">
          <div className="lulla-h">
            🎵 자장가 <small className="muted">재우기 전에 틀어주세요 · 누르면 꺼져요</small>
          </div>
          <div className="lulla-grid" id="lullaGrid">
            {LULLABIES.map(([id, em, nm]) => (
              <button key={id} type="button" data-l={id} className={m.lullaby === id ? 'on' : undefined} onClick={() => act.lullaby(id)}>
                <span className="em">{m.lullaby === id ? '⏸' : em}</span>
                {nm}
              </button>
            ))}
          </div>
          <RadioBtn open={() => act.radio()} />
        </div>
      </div>
      <div className="box">
        <h3>📊 일주일 수유 정리표</h3>
        <div className="fw-nav">
          <button id="fwPrev" aria-label="이전 주" onClick={() => act.week(-7)}>
            ‹
          </button>
          <b id="fwRange">{m.week ? m.week.range : ''}</b>
          <button id="fwNext" aria-label="다음 주" disabled={m.week ? m.week.atToday : undefined} onClick={() => act.week(7)}>
            ›
          </button>
        </div>
        <div id="fwBody">{m.week ? <FeedWeekBody w={m.week} parent={m.week.parent} wd={m.wd} /> : null}</div>
      </div>
      <div className={'box guide parent-only' + po} id="guide">
        {m.guide
          ? (() => {
              const g = m.guide;
              return (
                <>
                  <h3>{`📖 ${g.name} 수유 가이드 · ${g.week}주차`}</h3>
                  <ul style={{ paddingLeft: 18, margin: 0 }}>
                    <li>
                      <b>{g.g[0]}</b>: 하루 <b>{g.g[1]}</b>, 약 <b>{g.g[2]}</b>
                      {` 간격이 일반적이에요. (오늘 ${g.today}회)`}
                    </li>
                    {g.tips.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                    <li>
                      시간표보다 <b>배고픔 신호</b>(입 벌리기, 손 빨기, 고개 돌리기)에 맞춰 주세요.
                    </li>
                  </ul>
                  <p
                    className="muted"
                    style={{ marginBottom: 0 }}
                  >{`일반 참고 정보예요. 걱정되는 점은 담당 소아청소년과와 상담하세요. 알림 간격(현재 ${g.interval})은 설정에서 바꿀 수 있어요.`}</p>
                </>
              );
            })()
          : null}
      </div>
    </>
  );
}

/* ===== 수유 기록하기 (모유는 타이머로, 나머지는 바로 입력) ===== */
/* 수유 알림 간격 (아기 프로필의 '수유 알림'과 같은 값 — 여기서 바꾸면 프로필에도 그대로) */
export function FeedAlarm({ m }) {
  const act = useActions();
  return (
    <>
      <Head>⏰ {m.name} 수유 알림</Head>
      <p className="muted" style={{ margin: '0 2px 12px' }}>
        마지막 수유 후 이 시간이 지나면 엄마·아빠에게 알림을 보내요.
        <br />
        아기 프로필 설정과 같은 값이에요.
      </p>
      <div className="fa-grid" id="faGrid">
        {m.opts.map(o => (
          <button key={o.v} type="button" data-v={o.v} className={o.v === m.cur ? 'on' : undefined} onClick={() => act.pick(+o.v)}>
            {o.v === '0' ? '🔕 ' : ''}
            {o.t}
          </button>
        ))}
      </div>
    </>
  );
}

export function FeedPicker() {
  const act = useActions();
  const b = (f, t) => (
    <button data-f={f} onClick={() => act.pick(f)}>
      {t}
    </button>
  );
  return (
    <>
      <Head>🍼 수유 기록하기</Head>
      <div className="amenu" style={{ margin: '0 -18px' }}>
        {b('timer', '🤱 모유수유 — 타이머로 재기')}
        {b('breast', '🤱 모유수유 — 시간 직접 입력')}
        {b('formula', '🍼 분유')}
        {b('pumped', '🥛 유축 모유 (젖병)')}
        {b('pump', '💧 유축하기')}
      </div>
    </>
  );
}

/* ===== 젖병 먹이기: 종류·양 ===== */
export function Bottle({ m }) {
  const act = useActions();
  const [kind, setKind] = useState(m.kind),
    [ml, setMl] = useState(m.ml);
  return (
    <>
      <Head>🍼 젖병 먹이기</Head>
      <label>종류</label>
      <div className="seg" id="bmKind">
        {[
          ['formula', '분유'],
          ['pumped', '유축 모유'],
        ].map(([k, t]) => (
          <button key={k} type="button" data-k={k} className={kind === k ? 'on' : undefined} onClick={() => setKind(k)}>
            {t}
          </button>
        ))}
      </div>
      <label style={{ marginTop: 10 }}>양 (ml)</label>
      <div className="stepper">
        <button id="bmMinus" onClick={() => setMl(v => Math.max(0, v - 10))}>
          −
        </button>
        <b id="bmVal">{ml + 'ml'}</b>
        <button id="bmPlus" onClick={() => setMl(v => Math.min(300, v + 10))}>
          +
        </button>
      </div>
      <div className="chips" id="bmChips">
        {[40, 60, 80, 100, 120, 150].map(v => (
          <button key={v} type="button" data-v={v} onClick={() => setMl(v)}>
            {v + 'ml'}
          </button>
        ))}
      </div>
      <button className="primary" id="bmStart" style={{ marginTop: 14 }} onClick={() => act.go(kind, ml)}>
        {m.running ? '저장' : '▶ 젖병 수유 시작'}
      </button>
    </>
  );
}
