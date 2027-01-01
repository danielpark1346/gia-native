import { useState, useEffect, useRef, Fragment } from 'react';
import { useActions } from './actions.js';
import { VisPicker, Foot, Fold, visTag, withVis } from './Forms.jsx';
import { babyName } from './babyName.js';
import { looksDone, joinFollowUp } from './voicelog.js';
import { breastStats, breastBars, feedNews } from './breast.js';
import { speechKind, listen, speechErrorText } from './speech.js';

// 오늘(아기의 하루) 탭 + 바텀시트들: 날짜별 달력, 성장 곡선, 키·몸무게 기록, 주간 생활 패턴, 기록 입력, 기록 고르기.
// 계산은 앱이 모델로 넘기고(날짜·요약·타임라인), 그리기·누르기·차트는 여기서.

const Head = ({ children, h3Style }) => {
  const act = useActions();
  return (
    <div className="sheet-h">
      <h3 style={h3Style}>{children}</h3>
      <button data-close="" onClick={() => act.close()}>
        ✕
      </button>
    </div>
  );
};
const Badge = ({ b }) => (b ? <span className={'vbadge ' + b.cls}>{b.text}</span> : null);
const CAL_SVG = (
  <svg className="i" viewBox="0 0 24 24">
    <rect x="3" y="4.5" width="18" height="16.5" rx="3.5" />
    <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
  </svg>
);

/* ===== 오늘 탭 ===== */
export function TodayTab({ m }) {
  const act = useActions();
  const d = m.day;
  // 알림으로 들어온 기록 강조: 그 날 기록이 그려지면 그 줄로 이동하고 잠깐 테두리
  const [hl, setHl] = useState(null),
    done = useRef(0);
  useEffect(() => {
    if (!m.hl || done.current === m.hl.n || !m.tl || !m.tl.some(l => String(l.id) === String(m.hl.id))) return;
    done.current = m.hl.n;
    const id = String(m.hl.id);
    const t1 = setTimeout(() => {
      setHl({ id, on: true });
      const el = document.querySelector(`#dayTl .it[data-id="${id}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    const t2 = setTimeout(() => setHl(h => (h && h.id === id ? { id, on: false } : h)), 1950);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [m.hl && m.hl.n, m.tl]);
  const hlStyle = id =>
    hl && hl.id === String(id)
      ? hl.on
        ? { transition: 'box-shadow .3s', boxShadow: '0 0 0 3px var(--accent2)' }
        : { transition: 'box-shadow .3s' }
      : undefined;
  return (
    <>
      <div className="datenav">
        <button id="dPrev" onClick={() => act.prev()}>
          ‹
        </button>
        <b id="dLabel">
          {d ? (
            <>
              {d.label}
              {d.age ? (
                <>
                  <br />
                  <small style={{ color: 'var(--accent)', fontSize: 'calc(12px*var(--fz,1))' }}>{d.age}</small>
                </>
              ) : null}
            </>
          ) : null}
        </b>
        <button id="dNext" disabled={d ? d.isToday : undefined} style={d ? { opacity: d.isToday ? 0.3 : 1 } : undefined} onClick={() => act.next()}>
          ›
        </button>
        <button className="ghost" id="dCal" title="날짜별 보기" onClick={() => act.cal()}>
          {CAL_SVG}
        </button>
        <button className="ghost" id="dToday" onClick={() => act.today()}>
          오늘
        </button>
      </div>
      <div className="grow-top" id="growthTop">
        {m.growth
          ? (() => {
              const g = m.growth;
              return (
                <div className={'gt-card' + (g.canRec ? ' click' : '')} onClick={() => act.growthTap()}>
                  <div className="gt-item">
                    <span>
                      <i>📏 </i>키
                    </span>
                    <b>{g.h}</b>
                  </div>
                  <div className="gt-item">
                    <span>
                      <i>⚖️ </i>몸무게
                    </span>
                    <b>{g.w}</b>
                  </div>
                  {g.none ? <div className="gt-tap">{g.tap}</div> : null}
                  <span className="gt-btns">
                    {g.born ? (
                      <button
                        className="gt-log"
                        id="dGrow"
                        title="이맘때 아기 이야기와 처음 해낸 날"
                        onClick={e => {
                          e.stopPropagation();
                          act.growNow();
                        }}
                      >
                        🌱 이맘때
                      </button>
                    ) : null}
                    <button
                      className="gt-log"
                      id="gtLogBtn"
                      onClick={e => {
                        e.stopPropagation();
                        act.growthLog();
                      }}
                    >
                      📈 성장일지
                    </button>
                  </span>
                </div>
              );
            })()
          : null}
      </div>
      <div className="sum" id="daySum">
        {m.sum
          ? (() => {
              const s = m.sum;
              return (
                <>
                  <div>
                    <b>{s.feeds}회</b>
                    <small>
                      {`수유${s.ml ? ` · ${s.ml}ml` : ''}`}
                      {s.extra ? (
                        <>
                          <br />
                          {s.extra}
                        </>
                      ) : null}
                    </small>
                  </div>
                  <div>
                    <b>{s.sleep}</b>
                    <small>수면</small>
                  </div>
                  {s.diaper ? (
                    <div>
                      <b>{s.diaper.n}회</b>
                      <small>
                        기저귀
                        <br />
                        {`소변 ${s.diaper.pee} · 대변 ${s.diaper.poo}`}
                      </small>
                    </div>
                  ) : (
                    <div>
                      <b>-</b>
                      <small>
                        기저귀
                        <br />
                        비공개
                      </small>
                    </div>
                  )}
                  <div>
                    <b>{s.notes}</b>
                    <small>메모·일기</small>
                  </div>
                </>
              );
            })()
          : null}
      </div>
      <div className="day-head">
        <b>하루 흐름</b>
        <span className="day-pats">
          {m.parent !== false ? (
            <button className="ghost" id="dBreast" title="수유 패턴 보기" onClick={() => act.bfPattern()}>
              🍼 수유 패턴
            </button>
          ) : null}
          <button className="ghost" id="dPattern" title="주간 생활 패턴 비교" onClick={() => act.pattern()}>
            📊 주간 패턴
          </button>
        </span>
      </div>
      <div className="strip" id="dayStrip">
        {(m.strip || []).map((x, i) => (
          <i key={i} title={x.title} style={{ left: x.left + '%', width: x.width + '%', background: x.bg }} />
        ))}
      </div>
      <div className="strip-l">
        <span>0시</span>
        <span>6시</span>
        <span>12시</span>
        <span>18시</span>
        <span>24시</span>
      </div>
      <div className={'shortcuts parent-only' + (m.parent === false ? ' hidden' : '')} id="todayShort">
        {m.day ? (
          <button className="mic" data-k="voice" onClick={() => act.voice()}>
            <span>🎤</span>말로 기록
          </button>
        ) : null}
        {m.day
          ? m.kinds.map(k => (
              <button key={k.k} data-k={k.k} onClick={() => act.shortcut(k.k)}>
                <span>{k.icon}</span>
                {k.short}
              </button>
            ))
          : null}
      </div>
      <div className={'tl' + (m.tl && m.tl.length ? ' has' : '')} id="dayTl">
        {m.tl ? (
          m.tl.length ? (
            m.tl.map(l => (
              <div
                key={l.id}
                className={'it' + (l.editable ? ' click' : '') + (l.note ? ' note-card' : '')}
                data-id={l.id}
                style={hlStyle(l.id)}
                onClick={() => act.tlTap(l.id)}
              >
                <div className="tcol">
                  <div className="tm">{l.tm}</div>
                  {l.tm2 ? <div className="tm2">{'~' + l.tm2}</div> : null}
                </div>
                <i className="dot" style={{ background: l.color }} />
                <div className="mid">
                  <div className="ti">{`${l.name} ${l.icon}`}</div>
                  {l.lines.map((x, i) => (
                    <div key={i} className="de">
                      {x}
                    </div>
                  ))}
                  {l.memo ? <div className="de memo">{`“${l.memo}”`}</div> : null}
                  {l.badge ? (
                    <div className="de vis">
                      <Badge b={l.badge} />
                    </div>
                  ) : null}
                </div>
                <div className="rcol">
                  <span className="by">{l.by}</span>
                  {l.editable ? <span className="chev">›</span> : null}
                </div>
              </div>
            ))
          ) : (
            <div className="empty">
              <div className="big">🌼</div>
              {m.empty.parent ? (
                `위 숏컷으로 ${m.empty.name}의 하루를 기록해보세요.`
              ) : (
                <>
                  아직 기록이 없어요.
                  <br />
                  엄마가 기록하면 여기서 볼 수 있어요.
                </>
              )}
            </div>
          )
        ) : null}
      </div>
    </>
  );
}

/* ===== 날짜별 달력 (기록 있는 날 표시) ===== */
export function TodayCal({ m }) {
  const act = useActions();
  const [ym, setYm] = useState(m.month);
  const [data, setData] = useState(null); // { ym, byDay } — 새 달을 불러오는 동안은 이전 달을 그대로 보여줌
  useEffect(() => {
    let dead = false;
    act.load(ym).then(byDay => {
      if (!dead) setData({ ym, byDay: byDay || {} });
    });
    return () => {
      dead = true;
    };
  }, [ym]);
  if (!data) return <div id="tcBox" />;
  const [y, mo] = data.ym.split('-').map(Number);
  const first = new Date(y, mo - 1, 1).getDay(),
    days = new Date(y, mo, 0).getDate();
  const go = dm => {
    let mm = mo - 1 + dm,
      yy = y;
    if (mm < 0) {
      mm = 11;
      yy--;
    }
    if (mm > 11) {
      mm = 0;
      yy++;
    }
    setYm(`${yy}-${String(mm + 1).padStart(2, '0')}`);
  };
  const cells = [];
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      n = data.byDay[k] || 0;
    cells.push(
      <div
        key={k}
        className={['d', n ? 'has' : '', k === m.today ? 'today' : '', k === m.sel ? 'sel' : ''].filter(Boolean).join(' ')}
        data-k={k}
        {...(n ? { 'data-n': n + '건' } : {})}
        onClick={() => act.pick(k)}
      >
        {d}
      </div>,
    );
  }
  return (
    <div id="tcBox">
      <Head>📋 오늘의 {babyName()} · 날짜별</Head>
      <div className="cal-h">
        <button id="tcPrev" onClick={() => go(-1)}>
          ‹
        </button>
        <b>{`${y}년 ${mo}월`}</b>
        <button id="tcNext" onClick={() => go(1)}>
          ›
        </button>
      </div>
      <div className="cal">
        {m.wd.map((w, i) => (
          <div key={'w' + i} className="wd">
            {w}
          </div>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <div key={'b' + i} className="d blank" />
        ))}
        {cells}
      </div>
      <p className="muted" style={{ textAlign: 'center' }}>
        기록이 있는 날을 누르면 그 날로 이동해요
      </p>
    </div>
  );
}

/* ===== 성장 곡선 (한국 표준 평균선과 함께) ===== */
function GrowthChart({ c }) {
  if (c.empty)
    return (
      <p className="muted" style={{ textAlign: 'center', padding: '16px 10px' }}>
        {c.empty}
      </p>
    );
  const { W, H, PL, PR, PT, ph } = c;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {c.ticks.map(t => (
          <Fragment key={t.x}>
            <line x1={t.x} y1={PT} x2={t.x} y2={PT + ph} stroke="var(--line)" strokeWidth="1" opacity=".5" />
            <text x={t.x} y={H - 10} fontSize="10" fill="var(--sub)" textAnchor="middle">
              {t.label}
            </text>
          </Fragment>
        ))}
        <path d={c.whoH} fill="none" stroke="#5b9dff" strokeWidth="1.4" strokeDasharray="4 3" opacity=".45" />
        <path d={c.whoW} fill="none" stroke="#2ecc71" strokeWidth="1.4" strokeDasharray="4 3" opacity=".45" />
        <path d={c.pathH} fill="none" stroke="#5b9dff" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        <path d={c.pathW} fill="none" stroke="#2ecc71" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {c.dotsH.map((p, i) => (
          <circle key={'h' + i} cx={p[0]} cy={p[1]} r="3" fill="#5b9dff" />
        ))}
        {c.dotsW.map((p, i) => (
          <circle key={'w' + i} cx={p[0]} cy={p[1]} r="3" fill="#2ecc71" />
        ))}
        <text x={PL} y={PT - 2} fontSize="10" fill="#5b9dff" fontWeight="700">
          키(cm)
        </text>
        <text x={W - PR} y={PT - 2} fontSize="10" fill="#2ecc71" fontWeight="700" textAnchor="end">
          몸무게(kg)
        </text>
        <text x="4" y={PT + 8} fontSize="9" fill="#5b9dff">
          {c.hMax}
        </text>
        <text x="4" y={PT + ph} fontSize="9" fill="#5b9dff">
          {c.hMin}
        </text>
        <text x={W - 4} y={PT + 8} fontSize="9" fill="#2ecc71" textAnchor="end">
          {c.wMax}
        </text>
        <text x={W - 4} y={PT + ph} fontSize="9" fill="#2ecc71" textAnchor="end">
          0
        </text>
        <text x={W / 2} y={H - 1} fontSize="9" fill="var(--sub)" textAnchor="middle">
          {c.unit}
        </text>
      </svg>
      <div style={{ display: 'flex', gap: 14, justifyContent: 'center', fontSize: 'calc(11px*var(--fz,1))', color: 'var(--sub)', marginTop: 2 }}>
        <span>
          <b style={{ color: '#5b9dff' }}>●</b> 키
        </span>
        <span>
          <b style={{ color: '#2ecc71' }}>●</b> 몸무게
        </span>
        <span style={{ opacity: 0.6 }}>{`┈ 한국 표준 ${c.gender} 평균(2017 성장도표)`}</span>
      </div>
    </>
  );
}
export function GrowthHistory({ m }) {
  const act = useActions();
  return (
    <>
      <Head>📈 성장 곡선</Head>
      <div className="gchart">
        <GrowthChart c={m.chart} />
      </div>
      <div className="gh-hd">
        <b>기록 내역</b>
        {m.canRec ? (
          <button className="ghost" id="ghAdd" style={{ padding: '7px 12px' }} onClick={() => act.add()}>
            ＋ 새 기록
          </button>
        ) : null}
      </div>
      <div className="ghlist">
        {m.rows.length ? (
          m.rows.map(r => (
            <div
              key={r.id}
              className={'gh-row' + (m.canRec ? ' click' : '')}
              data-id={r.id}
              onClick={() => {
                if (m.canRec) act.edit(r.id);
              }}
            >
              <div className="gh-d">
                <b>{r.date}</b>
                {r.age != null ? <small>{`생후 ${r.age}일`}</small> : null}
              </div>
              <div className="gh-v">{r.v}</div>
              {m.canRec ? <span className="gh-chev">›</span> : null}
            </div>
          ))
        ) : (
          <p className="muted" style={{ textAlign: 'center', padding: 20 }}>
            아직 기록이 없어요.
          </p>
        )}
      </div>
    </>
  );
}
export function GrowthForm({ m }) {
  const act = useActions();
  const [d, setD] = useState(m.date),
    [h, setH] = useState(m.h),
    [w, setW] = useState(m.w);
  return (
    <>
      <Head>📏 키·몸무게 기록</Head>
      <label>측정일</label>
      <input type="date" id="gDate" value={d} onChange={e => setD(e.target.value)} />
      <label>키 (cm)</label>
      <input type="number" id="gH" step="0.1" inputMode="decimal" placeholder="예: 52" value={h} onChange={e => setH(e.target.value)} />
      <label>몸무게 (kg)</label>
      <input type="number" id="gW" step="0.01" inputMode="decimal" placeholder="예: 3.5" value={w} onChange={e => setW(e.target.value)} />
      {m.edit ? (
        <button className="danger" id="gDel" style={{ width: '100%', marginTop: 14, padding: 10 }} onClick={() => act.del()}>
          이 기록 삭제
        </button>
      ) : null}
      <Foot>
        <button className="primary" id="gSave" onClick={() => act.save({ date: d, h, w })}>
          {m.edit ? '수정' : '저장'}
        </button>
      </Foot>
    </>
  );
}

/* ===== 주간 생활 패턴: 7일을 24시간 세로 막대로 ===== */
function PatternChart({ days, logs, strip, todayK }) {
  if (!logs.length)
    return (
      <p className="muted" style={{ textAlign: 'center', padding: 24 }}>
        이 주엔 기록이 없어요.
      </p>
    );
  const W = 352,
    H = 470,
    PT = 10,
    PB = 26,
    PL = 4,
    PR = 30,
    pw = W - PL - PR,
    ph = H - PT - PB;
  const colW = pw / 7,
    bw = Math.min(42, colW - 5),
    yFor = f => PT + f * ph;
  const grid = [];
  for (let h = 0; h <= 24; h += 3) {
    const y = yFor(h / 24);
    grid.push(
      <line key={'l' + h} x1={PL} y1={y.toFixed(1)} x2={W - PR} y2={y.toFixed(1)} stroke="var(--line)" strokeWidth="1" opacity=".4" />,
      <text key={'t' + h} x={W - PR + 4} y={(y + 3).toFixed(1)} fontSize="9" fill="var(--sub)">
        {String(h).padStart(2, '0')}
      </text>,
    );
  }
  const dur = ['sleep', 'bath', 'breast', 'pump'],
    cols = [],
    marks = [];
  days.forEach((dk, di) => {
    const day0 = dk.t0,
      x = PL + colW * di + (colW - bw) / 2;
    cols.push(<rect key={'c' + di} x={x.toFixed(1)} y={PT} width={bw} height={ph} fill="var(--s1)" rx="4" />);
    logs
      .filter(l => l.dk === dk.k)
      .forEach((l, li) => {
        const fs = Math.max(0, Math.min(1, (l.s - day0) / 864e5)),
          fe = l.e ? Math.max(0, Math.min(1, (l.e - day0) / 864e5)) : null,
          col = strip[l.kind] || '#ccc';
        if (dur.includes(l.kind) && fe && fe > fs)
          cols.push(
            <rect
              key={`r${di}-${li}`}
              x={x.toFixed(1)}
              y={yFor(fs).toFixed(1)}
              width={bw}
              height={Math.max(2, (fe - fs) * ph).toFixed(1)}
              fill={col}
            />,
          );
        else {
          const hh = Math.max(2.5, 0.006 * ph);
          cols.push(<rect key={`r${di}-${li}`} x={x.toFixed(1)} y={(yFor(fs) - hh / 2).toFixed(1)} width={bw} height={hh.toFixed(1)} fill={col} />);
        }
        if (l.kind === 'diaper' && (l.detail === 'poo' || l.detail === 'both'))
          marks.push(
            <text key={`p${di}-${li}`} x={(x + bw / 2).toFixed(1)} y={(yFor(fs) + 4).toFixed(1)} fontSize="12" textAnchor="middle">
              💩
            </text>,
          );
        if (l.kind === 'med')
          marks.push(
            <text key={`m${di}-${li}`} x={(x + bw / 2).toFixed(1)} y={(yFor(fs) + 4).toFixed(1)} fontSize="11" textAnchor="middle">
              💊
            </text>,
          );
      });
    const isT = dk.k === todayK;
    cols.push(
      <text
        key={'d' + di}
        x={(x + bw / 2).toFixed(1)}
        y={H - 9}
        fontSize="10"
        fill={isT ? 'var(--accent)' : 'var(--sub)'}
        textAnchor="middle"
        fontWeight={isT ? '700' : '400'}
      >
        {dk.day + '일'}
      </text>,
    );
  });
  const LG = [
    ['sleep', '수면'],
    ['breast', '모유'],
    ['formula', '분유'],
    ['pumped', '유축'],
    ['pump', '유축기'],
    ['solid', '이유식'],
    ['diaper', '기저귀'],
    ['bath', '목욕'],
    ['temp', '체온'],
    ['med', '투약'],
  ];
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {grid}
        {cols}
        {marks}
      </svg>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '7px 12px',
          justifyContent: 'center',
          fontSize: 'calc(11px*var(--fz,1))',
          color: 'var(--sub)',
          marginTop: 10,
        }}
      >
        {LG.map(([k, n]) => (
          <span key={k}>
            <b style={{ color: strip[k] }}>■</b>
            {' ' + n}
          </span>
        ))}
      </div>
    </>
  );
}
export function WeekPattern({ m }) {
  const act = useActions();
  const [end, setEnd] = useState(m.end),
    [wk, setWk] = useState(null);
  useEffect(() => {
    let dead = false;
    act.load(end).then(r => {
      if (!dead && r) setWk(r);
    });
    return () => {
      dead = true;
    };
  }, [end]);
  const shift = n => setEnd(e => act.shift(e, n));
  return (
    <>
      <Head>📊 주간 생활 패턴</Head>
      <p className="muted" style={{ margin: '0 2px 8px' }}>
        하루를 24시간으로 비교해요. 세로축이 시간(0~24시)이에요.
      </p>
      <div className="fw-nav">
        <button id="pwPrev" aria-label="이전 주" onClick={() => shift(-7)}>
          ‹
        </button>
        <b id="pwRange">{wk ? wk.range : ''}</b>
        <button id="pwNext" aria-label="다음 주" disabled={wk ? wk.atToday : undefined} onClick={() => shift(7)}>
          ›
        </button>
      </div>
      <div id="pwBody">{wk ? <PatternChart days={wk.days} logs={wk.logs} strip={m.strip} todayK={m.today} /> : null}</div>
    </>
  );
}

/* ===== 수유 패턴: 7일 모유·분유·유축 (횟수·간격·비율·좌우·시간대) ===== */
const BL = '#FF8FA3',
  BR = '#7C6CF0',
  MIX = { breast: ['모유', BL], formula: ['분유', '#F59A3C'], pumped: ['유축', '#E3BE2E'] };
const hmT = min => {
  const t = Math.round(min),
    h = Math.floor(t / 60);
  return h ? `${h}시간${t % 60 ? ` ${t % 60}분` : ''}` : `${t}분`;
};
const clock = t => {
  const d = new Date(t),
    h = d.getHours();
  return `${h < 6 ? '새벽' : h < 12 ? '오전' : h < 18 ? '오후' : '밤'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
};
// 그림에 무엇을 보일지: 처음엔 모유만(모유 기록이 없는 주는 젖병). 누른 것만 이 폰에 기억
const fpSaved = () => {
  try {
    return JSON.parse(localStorage.getItem('gia_fp_show') || '{}') || {};
  } catch (_) {
    return {};
  }
};
function BreastDays({ wk, todayK, show }) {
  const W = 352,
    H = 380,
    PT = 8,
    PB = 24,
    PR = 28,
    cw = (W - PR) / 7,
    bw = Math.min(40, cw - 6),
    ph = H - PT - PB,
    y = f => PT + f * ph,
    x = d => cw * d + (cw - bw) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="7일 동안 수유한 시각" style={{ width: '100%', height: 'auto', display: 'block' }}>
      {wk.days.map((d, i) => (
        <rect key={d.k} x={x(i)} y={PT} width={bw} height={ph} rx="4" fill="var(--s1)" />
      ))}
      {[0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => (
        <Fragment key={h}>
          <line x1="0" x2={W - PR} y1={y(h / 24)} y2={y(h / 24)} stroke="var(--line)" opacity=".4" />
          <text x={W - PR + 5} y={y(h / 24) + 3} fontSize="9" fill="var(--sub)">
            {String(h).padStart(2, '0')}
          </text>
        </Fragment>
      ))}
      {breastBars(wk.logs, wk.from).map((b, i) => {
        const h = Math.max(3, (b.b - b.a) * ph),
          lw = b.l == null ? bw : bw * b.l;
        if (b.k !== 'breast' && !show[b.k]) return null;
        if (b.k !== 'breast') return <rect key={i} x={x(b.d)} y={y(b.a)} width={bw} height={h} fill={MIX[b.k][1]} />;
        return (
          <g key={i}>
            {lw > 0 && (show.l || (b.l == null && show.r)) ? <rect x={x(b.d)} y={y(b.a)} width={lw} height={h} fill={BL} /> : null}
            {lw < bw && show.r ? <rect x={x(b.d) + lw} y={y(b.a)} width={bw - lw} height={h} fill={BR} /> : null}
          </g>
        );
      })}
      {wk.days.map((d, i) => (
        <text
          key={'t' + d.k}
          x={x(i) + bw / 2}
          y={H - 7}
          fontSize="10"
          textAnchor="middle"
          fill={d.k === todayK ? 'var(--accent)' : 'var(--sub)'}
          fontWeight={d.k === todayK ? 700 : 400}
        >
          {d.day}일
        </text>
      ))}
    </svg>
  );
}
function BreastBody({ wk, todayK }) {
  const [saved, setSaved] = useState(fpSaved);
  const st = breastStats(wk.logs, wk.from, wk.from + 7 * 864e5, wk.now),
    pv = breastStats(wk.logs, wk.from - 7 * 864e5, wk.from, wk.now);
  if (!st.n) return <p className="muted bp-none">이 주엔 수유 기록이 없어요.</p>;
  const hasBf = st.mix[0].n > 0,
    show = { l: true, r: true, formula: !hasBf, pumped: !hasBf, ...saved };
  const flip = k => {
    const n = { ...saved, [k]: !show[k] };
    setSaved(n);
    try {
      localStorage.setItem('gia_fp_show', JSON.stringify(n));
    } catch (_) {}
  };
  // 지난주 기록이 사흘은 있어야 비교함
  const cmp = (a, b, f, tiny) => {
    if (a == null || b == null || pv.days < 3) return null;
    const d = a - b;
    return Math.abs(d) < tiny ? '지난주와 비슷' : `지난주보다 ${f(Math.abs(d))} ${d > 0 ? '늘었어요' : '줄었어요'}`;
  };
  const n1 = v => (Math.round(v * 10) / 10).toString();
  const ml = v => Math.round(v) + 'ml';
  const tiles = [
    ['하루 평균', n1(st.perDay) + '회', cmp(st.perDay, pv.perDay, v => n1(v) + '회', 0.3)],
    ['평균 간격', st.gap == null ? '—' : hmT(st.gap), cmp(st.gap, pv.gap, hmT, 5)],
    st.each != null && st.eachMl != null
      ? ['한 번에', `${hmT(st.each)} · ${ml(st.eachMl)}`, '모유 · 젖병']
      : st.eachMl != null
        ? ['한 번에', ml(st.eachMl), cmp(st.eachMl, pv.eachMl, ml, 5)]
        : ['한 번에', st.each == null ? '—' : hmT(st.each), cmp(st.each, pv.each, hmT, 1)],
  ];
  const news = feedNews(st, pv, hmT),
    mix = st.mix.filter(x => x.n),
    mixN = mix.reduce((a, x) => a + x.n, 0),
    pmix = pv.mix.filter(x => x.n),
    pvN = pv.mix.reduce((a, x) => a + x.n, 0),
    pct = (list, n) => Math.round((list[0].n / n) * 100),
    old = pv.days >= 3,
    nOld = old && pv.nights.length >= 3,
    restTop = Math.max(1, ...st.nights.map(x => x.rest));
  // 비율이 지난주에서 어떻게 달라졌는지 한 줄로
  const was = (name, a, b) => (
    <p className="bp-was">
      지난주 {name} {a}% → <b>{b}%</b>
      {a === b ? ' 그대로예요' : ` ${Math.abs(b - a)}%p ${b > a ? '늘었어요 ▲' : '줄었어요 ▼'}`}
    </p>
  );
  return (
    <>
      <p className="bp-news">
        {news.length ? (
          <>
            <b>{news[0]}</b>
            <small>{news[1] ? news[1] + ' · ' : ''}지난주와 비교</small>
          </>
        ) : old ? (
          <b>지난주와 비슷하게 먹고 있어요</b>
        ) : (
          <b>
            하루 {n1(st.perDay)}번{st.gap == null ? '' : `, ${hmT(st.gap)}마다`} 먹었어요
          </b>
        )}
      </p>
      <div className="bp-tiles">
        {tiles.map(([k, v, c]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
            {c ? <i>{c}</i> : null}
          </div>
        ))}
      </div>
      {mix.length > 1 || (old && pmix.some(x => !mix.find(y => y.k === x.k))) ? (
        <section className="bp-sec">
          <h4>모유 · 젖병 비율 (먹은 횟수)</h4>
          <div className="bp-lr" aria-hidden="true">
            {mix.map(x => (
              <i key={x.k} style={{ flex: x.n, background: MIX[x.k][1] }} />
            ))}
          </div>
          <div className="bp-lrt">
            {mix.map(x => (
              <span key={x.k}>
                <b style={{ color: MIX[x.k][1] }}>■</b> {MIX[x.k][0]} {Math.round((x.n / mixN) * 100)}% · {x.n}회{x.ml ? ` ${x.ml}ml` : ''}
              </span>
            ))}
          </div>
          {old && (hasBf || pv.mix[0].n) ? was('모유', pct(pv.mix, pvN), pct(st.mix, mixN)) : null}
        </section>
      ) : null}
      {st.lPct != null ? (
        <section className="bp-sec">
          <h4>모유 왼쪽 · 오른쪽</h4>
          <div className="bp-lr" aria-hidden="true">
            {st.lPct > 0 ? <i style={{ flex: st.lPct, background: BL }} /> : null}
            {st.lPct < 100 ? <i style={{ flex: 100 - st.lPct, background: BR }} /> : null}
          </div>
          <div className="bp-lrt">
            <span>
              <b style={{ color: BL }}>■</b> 왼쪽 {st.lPct}% · {hmT(st.lMin)}
            </span>
            <span>
              <b style={{ color: BR }}>■</b> 오른쪽 {100 - st.lPct}% · {hmT(st.rMin)}
            </span>
          </div>
          {old && pv.lPct != null ? was('왼쪽', pv.lPct, st.lPct) : null}
        </section>
      ) : null}
      <section className="bp-sec">
        <h4>
          언제 먹었나요 <small className="bp-tip">눌러서 골라 보세요</small>
        </h4>
        <div className="fw-legs bp-key">
          {[
            ...(hasBf
              ? [
                  ['l', '왼쪽', BL],
                  ['r', '오른쪽', BR],
                ]
              : []),
            ...mix.filter(x => x.k !== 'breast').map(x => [x.k, ...MIX[x.k]]),
          ].map(([k, name, color]) => (
            <button key={k} type="button" className={'fw-leg' + (show[k] ? '' : ' off')} aria-pressed={!!show[k]} data-k={k} onClick={() => flip(k)}>
              <b style={{ color }}>■</b> {name}
            </button>
          ))}
        </div>
        <BreastDays wk={wk} todayK={todayK} show={show} />
      </section>
      {st.nights.length ? (
        <section className="bp-sec">
          <h4>
            🌙 밤에 가장 길게 쉰 시간 <small className="bp-tip">밤 9시~아침 7시</small>
          </h4>
          <div className="bp-nights">
            {wk.days.map((d, i) => {
              const n = st.nights.find(x => x.d === i);
              return (
                <div key={d.k} title={n ? `${clock(n.a)} → ${clock(n.b)}` : undefined}>
                  {n ? (
                    <em>
                      {Math.floor(Math.round(n.rest) / 60)}시간
                      <br />
                      {Math.round(n.rest) % 60}분
                    </em>
                  ) : (
                    <em>–</em>
                  )}
                  <i style={{ height: n ? Math.max(3, (n.rest / restTop) * 76) : 2, opacity: n ? 1 : 0.25 }} />
                  <small className={d.k === todayK ? 'on' : undefined}>{d.day}일</small>
                </div>
              );
            })}
          </div>
          <div className="bp-nsum">
            <span>
              쉰 시간 평균 <b>{hmT(st.nightRest)}</b>
              {nOld ? <small>지난주 {hmT(pv.nightRest)}</small> : null}
            </span>
            <span>
              밤 수유 하루 <b>{n1(st.nightN)}번</b>
              {nOld ? <small>지난주 {n1(pv.nightN)}번</small> : null}
            </span>
          </div>
        </section>
      ) : null}
      <p className="muted bp-note">
        하루 평균은 끝난 날 {st.days}일 기준이에요. 간격은 먹기 시작한 때부터 다음에 먹기 시작한 때까지예요. 20분 안에 이어 먹인 건 한 끼로 보고,
        12시간 넘게 빈 곳은 뺐어요. 밤은 그날 아침에 끝난 밤이에요. 기록이 빠지면 쉰 시간이 실제보다 길게 나올 수 있어요.
        <br />
        🔒 엄마·아빠에게만 보여요
      </p>
    </>
  );
}
export function BreastPattern({ m }) {
  const act = useActions();
  const [end, setEnd] = useState(m.end),
    [wk, setWk] = useState(null);
  useEffect(() => {
    let dead = false;
    act.load(end).then(r => {
      if (!dead && r) setWk(r);
    });
    return () => {
      dead = true;
    };
  }, [end]);
  return (
    <>
      <Head>🍼 수유 패턴</Head>
      <div className="fw-nav">
        <button aria-label="이전 주" onClick={() => setEnd(e => act.shift(e, -7))}>
          ‹
        </button>
        <b>{wk ? wk.range : ''}</b>
        <button aria-label="다음 주" disabled={end >= m.today} onClick={() => setEnd(e => act.shift(e, 7))}>
          ›
        </button>
      </div>
      {wk ? (
        wk.err ? (
          <p className="muted bp-none">기록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
        ) : (
          <BreastBody wk={wk} todayK={m.today} />
        )
      ) : null}
    </>
  );
}

/* ===== 이유식 칸: 먹은 재료(여러 개) · 양(ml/g, ± 버튼) · 먹인 시간 · 반응 ===== */
function SolidFields({ m, f, set }) {
  const [txt, setTxt] = useState('');
  const has = x => f.foods.includes(x);
  const toggle = x => set({ foods: has(x) ? f.foods.filter(y => y !== x) : [...f.foods, x] });
  const addTxt = () => {
    const add = txt
      .split(/[,·]\s*/)
      .map(s => s.trim())
      .filter(Boolean)
      .filter(x => !has(x));
    if (add.length) set({ foods: [...f.foods, ...add] });
    setTxt('');
  };
  const bump = d => set({ ml: String(Math.max(0, (+f.ml || 0) + d)) });
  const pick = [...new Set([...f.foods, ...m.pick])];
  return (
    <>
      <label>
        무엇을 먹었나요? <span className="muted">(여러 개 고를 수 있어요)</span>
      </label>
      <div className="chips" id="sdFoods">
        {pick.map(x => (
          <button key={x} type="button" className={has(x) ? 'on' : undefined} onClick={() => toggle(x)}>
            {has(x) ? '✓ ' : ''}
            {x}
          </button>
        ))}
      </div>
      <div className="row" style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
        <input
          id="sdTxt"
          placeholder="다른 재료 직접 입력 (예: 연어, 비트)"
          value={txt}
          onChange={e => setTxt(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTxt();
            }
          }}
          style={{ flex: 1 }}
        />
        <button type="button" className="cm-add" id="sdAdd" style={{ marginLeft: 0 }} onClick={addTxt}>
          추가
        </button>
      </div>
      <label>먹은 양</label>
      <div className="sd-amt">
        <input id="lMl" type="number" min="0" step="5" inputMode="numeric" placeholder="0" value={f.ml} onChange={e => set({ ml: e.target.value })} />
        <div className="seg" id="sdUnit">
          {['ml', 'g'].map(u => (
            <button key={u} type="button" className={f.unit === u ? 'on' : undefined} onClick={() => set({ unit: u })}>
              {u}
            </button>
          ))}
        </div>
      </div>
      <div className="sd-bump">
        {[-20, -10, -5, 5, 10, 20].map(d => (
          <button key={d} type="button" onClick={() => bump(d)}>
            {d > 0 ? '+' + d : d}
          </button>
        ))}
      </div>
      <label>
        먹인 시간 (분) <span className="muted">(선택)</span>
      </label>
      <div className="chips" id="sdDur">
        {[5, 10, 15, 20, 30].map(v => (
          <button
            key={v}
            type="button"
            className={String(v) === String(f.dur) ? 'on' : undefined}
            onClick={() => set({ dur: String(v) === String(f.dur) ? '' : String(v) })}
          >
            {v}분
          </button>
        ))}
      </div>
      <label>
        어땠나요? <span className="muted">(선택)</span>
      </label>
      <div className="seg" id="sdReact">
        {m.reacts.map(([v, t]) => (
          <button key={v} type="button" className={f.react === v ? 'on' : undefined} onClick={() => set({ react: f.react === v ? '' : v })}>
            {t}
          </button>
        ))}
      </div>
    </>
  );
}

/* ===== 기록 입력 (종류마다 칸이 다름) ===== */
export function LogForm({ m }) {
  const act = useActions();
  const [f, setF] = useState({
    start: m.start,
    end: m.end,
    L: m.L,
    R: m.R,
    ml: m.ml,
    dur: m.dur,
    dia: m.dia,
    val: m.val,
    det: m.det,
    memo: m.memo,
    foods: m.solid ? m.solid.foods : [],
    unit: m.solid ? m.solid.unit : 'ml',
    react: m.solid ? m.solid.react : '',
  });
  const set = o => setF(s => ({ ...s, ...o }));
  const [vis, setVis] = useState(() =>
    m.vis ? { max_chon: m.vis.max, vis_side: m.vis.max === 0 || m.vis.max === -1 ? null : m.vis.side || null } : null,
  );
  const [err, setErr] = useState('');
  const k = m.kind,
    has = list => list.includes(k);
  const inp = (id, key, extra) => <input id={id} value={f[key]} onChange={e => set({ [key]: e.target.value })} {...extra} />;
  return (
    <>
      <Head>{`${m.icon} ${m.name} ${m.edit ? '수정' : '기록'}`}</Head>
      <label>{has(['sleep', 'bath', 'pump', 'formula', 'pumped']) ? '시작 시간' : k === 'solid' ? '먹은 시간' : '시간'}</label>
      {inp('lStart', 'start', { type: 'datetime-local' })}
      {has(['sleep', 'bath', 'pump']) ? (
        <>
          <label>{`끝난 시간 ${k === 'sleep' ? '(비워두면 자는 중)' : ''}`}</label>
          {inp('lEnd', 'end', { type: 'datetime-local' })}
        </>
      ) : null}
      {k === 'breast' ? (
        <div className="row">
          <div>
            <label>왼쪽 (분)</label>
            {inp('lL', 'L', { type: 'number', min: '0' })}
          </div>
          <div>
            <label>오른쪽 (분)</label>
            {inp('lR', 'R', { type: 'number', min: '0' })}
          </div>
        </div>
      ) : null}
      {has(['formula', 'pumped', 'pump']) ? (
        <>
          <label>양 (ml)</label>
          {inp('lMl', 'ml', { type: 'number', min: '0', step: '5' })}
          <div className="chips" id="mlChips">
            {[20, 40, 60, 80, 100, 120, 150].map(v => (
              <button key={v} type="button" onClick={() => set({ ml: String(v) })}>
                {v}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {has(['formula', 'pumped']) ? (
        <>
          <label>먹인 시간 (분)</label>
          {inp('lDur', 'dur', { type: 'number', min: '0', step: '1', placeholder: '예: 15' })}
          <div className="chips" id="durChips">
            {[5, 10, 15, 20, 30].map(v => (
              <button key={v} type="button" onClick={() => set({ dur: String(v) })}>
                {v}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {has(['breast', 'formula', 'pumped']) ? (
        <>
          <label>끝난 시간 (비워두면 자동 계산)</label>
          {inp('lEnd', 'end', { type: 'datetime-local' })}
        </>
      ) : null}
      {k === 'solid' ? <SolidFields m={m.solid} f={f} set={set} /> : null}
      {k === 'diaper' ? (
        <>
          <label>종류</label>
          <div className="seg" id="lDia">
            {m.diaper.map(([v, t]) => (
              <button key={v} type="button" data-v={v} className={f.dia === v ? 'on' : undefined} onClick={() => set({ dia: v })}>
                {t}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {k === 'temp' ? (
        <>
          <label>체온 (℃)</label>
          {inp('lVal', 'val', { type: 'number', step: '0.1', min: '34', max: '42' })}
        </>
      ) : null}
      {k === 'med' ? (
        <>
          <label>약 이름</label>
          {inp('lDet', 'det', { placeholder: '예: 비타민D 1방울' })}
        </>
      ) : null}
      <label>{k === 'note' ? `오늘 ${m.babyName}는...` : '메모'}</label>
      <textarea
        id="lMemo"
        maxLength={2000}
        placeholder={
          k === 'note' ? '처음으로 눈 맞춤을 했어요 🥹' : k === 'solid' ? '예: 처음 먹어봤는데 잘 먹었어요, 알레르기 반응 없음' : '특이사항 (선택)'
        }
        value={f.memo}
        onChange={e => set({ memo: e.target.value })}
      />
      {m.feedAll ? (
        <p className="muted" style={{ margin: '4px 2px 0' }}>
          👪 가족 모두에게 보여요. 모유 좌·우 시간은 엄마·아빠만 봐요.
        </p>
      ) : (
        <>
          <label>누가 볼 수 있나요?</label>
          <VisPicker id="l" env={m.visEnv} max={m.vis.max} side={m.vis.side} opt={{ self: true }} onChange={setVis} />
          <Fold id="lWho" text={act.who(vis.max_chon, vis.vis_side)} />
        </>
      )}
      {m.edit ? (
        <button className="danger" id="lDel" style={{ width: '100%', marginTop: 14, padding: 10 }} onClick={() => act.del()}>
          이 기록 삭제
        </button>
      ) : null}
      <Foot errId="lErr" err={err}>
        <button
          className="primary"
          id="lSave"
          onClick={async () => {
            const e = await act.save({ ...f, vis });
            if (e) setErr(e);
          }}
        >
          {withVis(m.edit ? '수정 완료' : '저장', m.feedAll ? '' : visTag(m.visEnv, vis))}
        </button>
      </Foot>
    </>
  );
}

/* ===== 말로 기록: 마이크로 듣거나(speech.js) 글로 쓴 문장을 규칙으로 읽어(voicelog.js) 바로 기록 =====
   마이크가 되는 곳(새 앱 빌드·브라우저)은 큰 마이크 단추, 안 되는 곳은 글 입력 칸. 헷갈리는 말은 되묻고, 이어서 말하면 앞말에 붙여서 다시 읽음.
   규칙이 못 읽은 말은 다 말한 뒤(마이크 결과·Enter·단추)에만 2단계(배운 규칙·AI)로 넘김(act.final). AI가 읽은 것 중 분명한 건 바로, 셈·추측이 섞인 건 확인받고 기록 */
const vlPref = v => {
  try {
    if (v) localStorage.setItem('gia_vl_mode', v);
    return localStorage.getItem('gia_vl_mode');
  } catch (_) {
    return null;
  }
};
const VL_STATE = { ask: '마이크를 준비하고 있어요…', listening: '듣고 있어요. 말해 주세요', speaking: '듣고 있어요…', thinking: '알아듣는 중…' };
export function VoiceLog({ m }) {
  const act = useActions();
  const [kind] = useState(() => speechKind()); // 'native' | 'web' | null
  const [mode, setMode] = useState(() => {
    const pf = vlPref();
    return kind && (m.mic || pf !== 'type') && (m.mic || kind === 'native' || m.touch || pf === 'mic') ? 'mic' : 'type';
  }); // 지난번에 고른 쪽부터. 처음이면 휴대폰은 마이크, PC 브라우저는 글 입력 칸
  const [t, setT] = useState(''),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false),
    [hold, setHold] = useState(false); // hold: 예문을 눌렀거나 고치는 중이면 자동 기록 안 함
  const [st, setSt] = useState('idle'),
    [live, setLive] = useState(''),
    [micMsg, setMicMsg] = useState(''),
    [fromMic, setFromMic] = useState(false);
  const [look, setLook] = useState(false),
    [, setAiN] = useState(0),
    [alt, setAlt] = useState(false); // alt: 음성 인식의 첫 번째 후보가 아닌 문장을 골랐음 → 바로 저장하지 않고 확인받음   // look: 2단계(AI)가 살펴보는 중
  const [upd, setUpd] = useState(() => (!kind && act.update ? act.update() : null)); // 예전 앱 빌드인데 스토어에 새 버전이 있으면 { url }
  const ref = useRef(null),
    timer = useRef(0),
    alive = useRef(true),
    ctl = useRef(null),
    cur = useRef({});
  const r = t.trim() ? act.parse(t) : null;
  const ok = !!(r && r.items.length && !r.fails.length);
  cur.current = { t, r };
  const more = !!(r && !ok && r.aiOk); // 규칙이 못 읽었지만 2단계가 살펴볼 만한 말
  const auto = ok && !r.confirm && !alt && !busy && !err && !hold && !look && st === 'idle' && (fromMic || looksDone(t));
  const final = async text => {
    if (!act.final || !String(text || '').trim()) return;
    setLook(true);
    let again = false;
    try {
      again = await act.final(text);
    } catch (_) {}
    if (!alive.current) return;
    setLook(false);
    if (again) setAiN(n => n + 1);
  };
  const save = async text => {
    const x = typeof text === 'string' ? text : t;
    if (busy || look) return;
    if (!ok && typeof text !== 'string') {
      if (r) final(t);
      return;
    }
    clearTimeout(timer.current);
    setBusy(true);
    const e = await act.save(x);
    if (!alive.current) return;
    setBusy(false);
    if (e) setErr(e);
  };
  const heard = alts => {
    const solo = act.parseAlts(alts),
      good = x => !!(x && x.items.length && !x.fails.length),
      { t: pt, r: pr } = cur.current;
    let text = solo.text || alts[0];
    if (!good(solo) && pt.trim() && pr && pr.fails.length) {
      const both = joinFollowUp(pt, alts[0]);
      if (good(act.parse(both)) || pr.asked) text = both;
    } // 되물음에 이어서 답한 말 (AI가 되물은 것이면 붙여서 다시 살펴봄)
    setT(text);
    setAlt(good(solo) && text === solo.text && String(alts[0] || '').trim() !== text);
    setHold(false);
    setFromMic(true);
    setErr('');
    final(text);
  };
  const start = () => {
    if (ctl.current || busy) return;
    clearTimeout(timer.current);
    setMicMsg('');
    setLive('');
    setErr('');
    setSt('ask');
    const c = listen({
      onPartial: x => {
        if (alive.current && ctl.current === c) setLive(x);
      },
      onState: x => {
        if (alive.current && ctl.current === c) setSt(x);
      },
    });
    ctl.current = c;
    c.done.then(res => {
      if (ctl.current !== c) return;
      ctl.current = null;
      if (!alive.current) return;
      setSt('idle');
      setLive('');
      if (res.error) {
        if (res.error !== 'cancel') setMicMsg(speechErrorText(res.error, kind));
        if (res.error === 'denied' || res.error === 'unavailable') {
          toType();
          if (res.error === 'unavailable') vlPref('type');
        }
        return;
      }
      heard(res.alts);
    });
  };
  const micTap = () => {
    if (ctl.current) ctl.current.stop();
    else start();
  };
  const toType = () => {
    if (ctl.current) {
      ctl.current.cancel();
      ctl.current = null;
    }
    setSt('idle');
    setLive('');
    setMode('type');
    setHold(true);
    setFromMic(false);
    setTimeout(() => {
      try {
        ref.current && ref.current.focus();
      } catch (_) {}
    }, 80);
  };
  const toMic = () => {
    setMode('mic');
    setMicMsg('');
    try {
      document.activeElement && document.activeElement.blur();
    } catch (_) {}
    start();
  };
  useEffect(() => {
    clearTimeout(timer.current);
    if (auto) timer.current = setTimeout(save, m.autoMs);
    return () => clearTimeout(timer.current);
  }, [t, auto]);
  useEffect(() => {
    alive.current = true;
    const id = setTimeout(() => {
      if (kind === 'native' && mode === 'mic') start();
      else if (!kind || mode === 'type') {
        try {
          ref.current && ref.current.focus();
        } catch (_) {}
      }
    }, 150); // 앱은 열자마자 듣기 (브라우저는 단추를 눌러야 마이크를 쓸 수 있음)
    const u2 = setTimeout(() => {
      if (alive.current && !kind && act.update) setUpd(act.update());
    }, 1200); // 스토어 안내 설정을 방금 받아 왔을 수 있음
    const hide = () => {
      if (document.hidden && ctl.current) {
        ctl.current.cancel();
        ctl.current = null;
        setSt('idle');
        setLive('');
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      alive.current = false;
      clearTimeout(id);
      clearTimeout(u2);
      document.removeEventListener('visibilitychange', hide);
      if (ctl.current) {
        ctl.current.cancel();
        ctl.current = null;
      }
    };
  }, []);
  const on = st !== 'idle',
    shown = live || t;
  return (
    <>
      <Head>🎤 말로 기록</Head>
      {upd ? (
        <div className="vl-upd" id="vlUpd">
          <b>말로 기록하려면 앱 업데이트가 필요해요</b>
          <small>업데이트하면 마이크 단추를 눌러 바로 말할 수 있어요. 업데이트 전에는 아래에 글로 써서 기록할 수 있어요.</small>
          <button type="button" className="primary" id="vlUpdGo" onClick={() => act.goUpdate()}>
            업데이트하러 가기
          </button>
        </div>
      ) : null}
      {mode === 'mic' ? (
        <div className="vl-mic">
          <button type="button" id="vlMic" className={'vl-btn ' + st} disabled={busy} aria-label={on ? '그만 듣기' : '말하기'} onClick={micTap}>
            <span>{st === 'thinking' ? '…' : '🎤'}</span>
          </button>
          <p id="vlState" className={on || look ? 'on' : ''}>
            {on
              ? VL_STATE[st]
              : look
                ? '조금 더 살펴보고 있어요…'
                : micMsg || (r && r.fails.length ? '마이크를 누르고 이어서 말해 주세요' : t ? '' : '마이크를 누르고 말해 주세요')}
          </p>
          {shown ? (
            <button type="button" className="vl-heard" id="vlHeard" disabled={on} onClick={toType}>
              <b>“{shown}”</b>
              {on ? null : <small>고치기</small>}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {micMsg ? (
            <p className="vl-msg" id="vlMsg">
              {micMsg}
            </p>
          ) : null}
          <textarea
            id="vlText"
            ref={ref}
            rows={2}
            autoFocus={!kind}
            maxLength={300}
            enterKeyHint="done"
            placeholder={`예: 분유 120 먹었어`}
            value={t}
            onChange={e => {
              setT(e.target.value);
              setErr('');
              setHold(false);
              setFromMic(false);
              setAlt(false);
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                save();
              }
            }}
          />
        </>
      )}
      {on ? null : (
        <p className="muted" id="vlHint" style={{ margin: '6px 2px 0' }}>
          {mode === 'mic' ? '' : !m.touch ? '문장으로 쓰고 Enter를 누르세요. ' : kind ? '' : '키보드의 마이크(🎤)를 누르고 말하거나 글로 써 주세요. '}
          시간을 말하지 않으면 지금 시간으로 기록해요.
          {r && r.items.some(it => it.note || it.kind === 'note') ? null : (
            <>
              <br />
              뒤에 덧붙인 말(“변이 좀 묽어”)은 특이사항에 같이 적혀요.
            </>
          )}
        </p>
      )}
      {on ? null : r ? (
        <div className="vl-list" id="vlList">
          {r.who && r.items.length ? (
            <div className="vl-it soft" id="vlWho">
              <span>👶</span>
              <b>{r.who} 기록이에요.</b>
            </div>
          ) : null}
          {r.items.map((it, i) => (
            <div key={i} className="vl-it">
              <span>{it.icon}</span>
              <b>
                {it.label}
                {it.note || (it.kind === 'note' && it.memo) ? (
                  <i>
                    {it.kind === 'note' ? '' : '특이사항 · '}
                    {it.note || it.memo}
                  </i>
                ) : null}
              </b>
              <small>{it.when}</small>
            </div>
          ))}
          {(r.skipped || []).length && ok ? (
            <div className="vl-it soft" id="vlSkip">
              <span>↩︎</span>
              <b>하지 않은 일·아직 안 한 일은 빼고 기록해요.</b>
            </div>
          ) : null}
          {look ? (
            <div className="vl-it soft" id="vlLook">
              <span>🔎</span>
              <b>조금 더 살펴보고 있어요…</b>
            </div>
          ) : (
            r.fails.map((f, i) => (
              <div key={'f' + i} className="vl-it bad">
                <span>🤔</span>
                <b>{f}</b>
              </div>
            ))
          )}
          {ok && r.src === 'ai' ? (
            <div className="vl-it soft" id="vlAi">
              <span>✨</span>
              <b>{r.confirm ? (r.why ? r.why + ' ' : '') + 'AI가 이렇게 읽었어요. 맞으면 ‘기록하기’를 눌러 주세요.' : 'AI가 읽었어요.'}</b>
            </div>
          ) : ok && (r.confirm || alt) ? (
            <div className="vl-it soft" id="vlAi">
              <span>✨</span>
              <b>{r.why || (alt ? '다르게 들렸을 수도 있어요.' : '이렇게 읽었어요.')} 맞으면 ‘기록하기’를 눌러 주세요.</b>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="chips" id="vlEx">
          {m.examples.map(x => (
            <button
              key={x}
              type="button"
              onClick={() => {
                setT(x);
                setErr('');
                setHold(true);
                setFromMic(false);
                setAlt(false);
                setMicMsg('');
                if (mode === 'type') {
                  try {
                    ref.current.focus();
                  } catch (_) {}
                }
              }}
            >
              {x}
            </button>
          ))}
        </div>
      )}
      {!on && !look && r && r.noteOffer && !r.items.length ? (
        <button type="button" className="ghost" id="vlNote" disabled={busy} style={{ marginTop: 8 }} onClick={() => save('메모 ' + r.noteOffer)}>
          📝 메모로 남기기
        </button>
      ) : null}
      {auto ? (
        <div className="vl-auto" id="vlAuto">
          <i key={t} style={{ animationDuration: m.autoMs + 'ms' }} />
        </div>
      ) : null}
      <div className="err" id="vlErr">
        {err}
      </div>
      {on ? null : (
        <button className="primary" id="vlSave" disabled={!(ok || more) || busy || look} style={{ marginTop: 6 }} onClick={save}>
          {busy ? '기록 중…' : look ? '살펴보는 중…' : auto ? '곧 자동으로 기록돼요 · 지금 기록' : '기록하기'}
        </button>
      )}
      {kind && !on ? (
        <button
          type="button"
          className="vl-swap"
          id="vlSwap"
          onClick={() => {
            if (mode === 'mic') {
              vlPref('type');
              toType();
            } else {
              vlPref('mic');
              toMic();
            }
          }}
        >
          {mode === 'mic' ? '⌨️ 글로 쓰기' : '🎤 말로 하기'}
        </button>
      ) : null}
    </>
  );
}

/* ===== 무엇을 기록할까요? ===== */
export function LogPicker({ m }) {
  const act = useActions();
  return (
    <>
      <Head>무엇을 기록할까요?</Head>
      <div className="quick" id="lpGrid" style={{ margin: '8px 0 4px' }}>
        {m.kinds.map(k => (
          <button key={k.k} data-k={k.k} onClick={() => act.pick(k.k)}>
            <span>{k.icon}</span>
            {k.short}
          </button>
        ))}
      </div>
    </>
  );
}
