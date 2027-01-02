import { useLayoutEffect, useEffect, useState } from 'react';
import { useActions } from './actions.js';
import { chatBottom } from './chatShared.jsx';
import { FeedPlay, StagePlay, LiveNow, useLive } from './NowLive.jsx';

// 나모(육아 비서) 방. 일반 대화방과 다르게 AI의 말은 말풍선, 숫자와 목록은 카드로 보여줌.
// 무엇을 보여줄지(숫자·글)는 앱(host/12a~12f-ai-*.js)이 계산해서 넘기고, 여기서는 그리기만 함.

/* ----- 캐릭터 얼굴 (앱의 아기 얼굴 그대로) ----- */
export function AiFace({ src, size, boy }) {
  return (
    <span className={'ai-ring' + (boy ? ' boy' : '')} style={size ? { width: size, height: size } : undefined}>
      <img src={src} alt="" />
    </span>
  );
}

const Kpis = ({ rows }) =>
  rows && rows.length ? (
    <div className="ai-kpi">
      {rows.map((k, i) => (
        <div key={i}>
          <small>{k.l}</small>
          <b>{k.v}</b>
          {k.d ? <i className={k.up ? 'up' : k.up === false ? 'down' : ''}>{k.d}</i> : null}
        </div>
      ))}
    </div>
  ) : null;

/* ----- 혜택 목록: 이름 · 어디서 주는지 · 자세히(정부 안내 페이지) ----- */
const GRP = ['우리 동네', '시·도', '전국', '공식 안내'];
function GovRows({ rows: all0, few = 3, onNo }) {
  const [all, setAll] = useState(false),
    n = (all0 || []).length,
    rows = few && !all && n > few ? all0.slice(0, few) : all0,
    rest = n - (rows || []).length;
  if (!rows || !rows.length) return null;
  let last = null;
  return (
    <div className="ai-gov">
      {rows.map((r, i) => {
        const hd = r.h != null ? r.h : GRP[r.g] || '',
          head = hd && hd !== last;
        last = hd;
        return (
          <div key={r.t + i}>
            {head ? <small className="ai-gh">{hd}</small> : null}
            {r.d && r.d.length ? (
              <Ben r={r} open={i === 0} onNo={onNo} />
            ) : r.tel ? (
              <div className="ai-gr">
                <a className="ai-gt" href={r.u} target="_blank" rel="noopener">
                  <span>
                    <b>{r.t}</b>
                    <small>{r.s}</small>
                  </span>
                </a>
                <a className="ai-tel" href={'tel:' + r.tel} aria-label={r.t + ' 전화하기'}>
                  전화
                </a>
              </div>
            ) : r.u ? (
              <a className="ai-gr" href={r.u} target="_blank" rel="noopener">
                <span>
                  <b>{r.t}</b>
                  <small>{r.s}</small>
                </span>
                <i>›</i>
              </a>
            ) : (
              <div className="ai-gr">
                <span>
                  <b>{r.t}</b>
                  <small>{r.s}</small>
                </span>
              </div>
            )}
          </div>
        );
      })}
      {rest > 0 || (all && n > few) ? (
        <button type="button" className="ai-more" onClick={() => setAll(!all)}>
          {all ? '접기' : `더 보기 (${rest}개)`}
        </button>
      ) : null}
    </div>
  );
}

/* ----- 혜택 하나: 접으면 '무엇을 받는지', 펼치면 조건·기한·신청 방법 ----- */
function BenBody({ r, onNo }) {
  return (
    <>
      <dl className="ai-bd">
        {r.d.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="ai-btns">
        {r.u ? (
          <a className="ai-btn on" href={r.u} target="_blank" rel="noopener">
            신청 안내 보기
          </a>
        ) : null}
        {onNo ? (
          <button type="button" className="ai-btn" data-govno="1" onClick={() => onNo(r)}>
            관심 없음
          </button>
        ) : null}
      </div>
    </>
  );
}
// 관심 없음으로 뺀 혜택: 접어 두고, 펼치면 하나씩 되돌리기
function GovHid({ l, onBack }) {
  const [on, setOn] = useState(false);
  return (
    <div className="ai-gov" id="govHid">
      <button type="button" className="ai-more" aria-expanded={on} onClick={() => setOn(!on)}>
        관심 없음으로 뺀 혜택 {l.length}개 {on ? '접기' : '보기'}
      </button>
      {on
        ? [...l].reverse().map(t => (
            <div className="ai-gr" key={t}>
              <span>
                <b>{t}</b>
              </span>
              <button type="button" className="ai-btn" data-govback="1" onClick={() => onBack(t)}>
                다시 보기
              </button>
            </div>
          ))
        : null}
    </div>
  );
}
function Ben({ r, open, onNo }) {
  const [on, setOn] = useState(!!open);
  return (
    <div className={'ai-ben' + (on ? ' on' : '')}>
      <button type="button" className="ai-gr" aria-expanded={on} onClick={() => setOn(!on)}>
        <span>
          <b>{r.t}</b>
          {r.b && !on ? <em>{r.b}</em> : null}
          {!on && r.s ? <small>{r.s}</small> : null}
        </span>
        <i>{on ? '⌃' : '⌄'}</i>
      </button>
      {on ? (
        <div className="ai-bb">
          <BenBody r={r} onNo={onNo} />
        </div>
      ) : null}
    </div>
  );
}

/* ----- 사는 곳(시·도 → 시·군·구)과 태어난 해 고르기 ----- */
export function GovForm({ p, load, onSave, onSkip, busy }) {
  const [reg, setReg] = useState(null),
    [sido, setSido] = useState(p.sido || ''),
    [sgg, setSgg] = useState(p.sgg || ''),
    [year, setYear] = useState(p.birth_year ? String(p.birth_year) : '');
  const [wed, setWed] = useState(p.married === true ? 'y' : p.married === false ? 'n' : ''),
    [wedOn, setWedOn] = useState(p.married_on || ''),
    [kids, setKids] = useState(p.kids != null ? String(p.kids) : ''),
    [spouse, setSpouse] = useState(p.spouse_year ? String(p.spouse_year) : '');
  useEffect(() => {
    let on = true;
    Promise.resolve(load()).then(r => {
      if (on) setReg(r || { sido: [], sgg: [] });
    });
    return () => {
      on = false;
    };
  }, []);
  if (!reg) return <p className="ai-note">지역 목록을 불러오는 중…</p>;
  if (!reg.sido.length) return <p className="ai-note">지역 목록을 아직 준비하고 있어요. 준비되면 여기서 고를 수 있어요.</p>;
  const sggs = reg.sgg.filter(x => !sido || x.sido === sido || !x.sido),
    now = new Date().getFullYear(),
    years = [];
  for (let y = now - 16; y >= now - 60; y--) years.push(y);
  return (
    <div className="ai-form">
      <label>
        <span>시·도</span>
        <select
          id="govSido"
          value={sido}
          onChange={e => {
            setSido(e.target.value);
            setSgg('');
          }}
        >
          <option value="">고르기</option>
          {reg.sido.map(x => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>시·군·구</span>
        <select id="govSgg" value={sgg} disabled={!sido} onChange={e => setSgg(e.target.value)}>
          <option value="">고르기</option>
          {sggs.map(x => (
            <option key={x.org} value={x.org}>
              {x.sido && x.org.startsWith(x.sido) ? x.org.slice(x.sido.length).trim() || x.org : x.org}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>
          내 태어난 해 <i>(선택)</i>
        </span>
        <select id="govYear" value={year} onChange={e => setYear(e.target.value)}>
          <option value="">알리지 않음</option>
          {years.map(y => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>
          배우자 태어난 해 <i>(선택)</i>
        </span>
        <select id="govSpouse" value={spouse} onChange={e => setSpouse(e.target.value)}>
          <option value="">알리지 않음</option>
          {years.map(y => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>
          혼인신고 <i>(선택)</i>
        </span>
        <select id="govWed" value={wed} onChange={e => setWed(e.target.value)}>
          <option value="">알리지 않음</option>
          <option value="y">했어요</option>
          <option value="n">아직 안 했어요</option>
        </select>
      </label>
      {wed === 'y' ? (
        <label>
          <span>혼인신고한 날{!p.married_on && p.married_year ? <i> ({p.married_year}년)</i> : null}</span>
          <input
            type="date"
            id="govWedOn"
            value={wedOn}
            max={new Date(Date.now() + 324e5).toISOString().slice(0, 10)}
            onChange={e => setWedOn(e.target.value)}
          />
        </label>
      ) : null}
      <label>
        <span>
          아이 수 <i>(뱃속 아기 포함)</i>
        </span>
        <select id="govKids" value={kids} onChange={e => setKids(e.target.value)}>
          <option value="">알리지 않음</option>
          {[1, 2, 3, 4].map(n => (
            <option key={n} value={n}>
              {n === 4 ? '4명 이상' : n + '명'}
            </option>
          ))}
        </select>
      </label>
      <div className="ai-btns">
        <button
          type="button"
          className="ai-btn on"
          id="govSave"
          disabled={busy}
          onClick={() =>
            onSave({
              sido: sido || null,
              sgg: sgg || null,
              birth_year: year ? +year : null,
              spouse_year: spouse ? +spouse : null,
              married: wed === 'y' ? true : wed === 'n' ? false : null,
              married_on: wed === 'y' && wedOn ? wedOn : null,
              married_year: wed === 'y' ? (wedOn ? +wedOn.slice(0, 4) : p.married_year || null) : null,
              kids: kids ? +kids : null,
            })
          }
        >
          저장하고 혜택 보기
        </button>
        {onSkip ? (
          <button type="button" className="ai-btn" id="govSkip" disabled={busy} onClick={() => onSkip()}>
            나중에
          </button>
        ) : null}
      </div>
    </div>
  );
}

/* ----- 앨범: 언제 사진으로 만들지 고르기 ----- */
function BookPer({ it, d }) {
  const act = useActions(),
    [a, setA] = useState(d.per[0][1]),
    [b, setB] = useState(d.per[0][2]),
    [n, setN] = useState(null),
    [go, setGo] = useState(false),
    rev = !a || !b || a > b,
    far = !rev && Date.parse(b) - Date.parse(a) > 366 * 864e5,
    bad = rev || far,
    D = k => `${+k.slice(5, 7)}월 ${+k.slice(8)}일`;
  useEffect(() => {
    setN(null);
    if (bad || d.perDone) return;
    let on = true;
    const t = setTimeout(
      () =>
        act.perCount(a, b).then(x => {
          if (on) setN(x);
        }),
      300,
    );
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [a, b, !!d.perDone]);
  if (d.perDone)
    return (
      <p className="ai-note">
        ✓ {D(d.perDone[0])}
        {d.perDone[0] === d.perDone[1] ? '' : ` ~ ${D(d.perDone[1])}`} 사진으로 골랐어요.
      </p>
    );
  return (
    <div className="ai-per">
      <div className="ai-btns">
        {d.per.map(([t, x, y]) => (
          <button
            key={t}
            type="button"
            className={'ai-btn' + (a === x && b === y ? ' on' : '')}
            data-per={t}
            aria-pressed={a === x && b === y}
            onClick={() => {
              setA(x);
              setB(y);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="ai-form">
        <label>
          <span>언제부터</span>
          <input type="date" id="bkA" max={d.max} value={a} onChange={e => setA(e.target.value)} />
        </label>
        <label>
          <span>언제까지</span>
          <input type="date" id="bkB" max={d.max} value={b} onChange={e => setB(e.target.value)} />
        </label>
      </div>
      <p className="ai-note" id="bkN">
        {rev
          ? '시작한 날이 끝난 날보다 앞이어야 해요.'
          : far
            ? '앨범 하나는 최대 1년까지 담을 수 있어요. 기간을 1년 안으로 줄여 주세요.'
            : n == null
              ? '사진을 세는 중…'
              : n
                ? n > 10
                  ? `이 기간에 찍은 사진 ${n}장 가운데 예쁜 것만 골라 담아요.`
                  : `이 기간에 찍은 사진 ${n}장으로 만들어요.`
                : '이 기간에는 찍은 사진이 없어요.'}
      </p>
      <button
        type="button"
        className="ai-btn on"
        data-ai="per"
        disabled={bad || n === 0 || go}
        onClick={() => {
          setGo(true);
          act.per(it.id, a, b);
        }}
      >
        이 기간으로 앨범 만들기
      </button>
    </div>
  );
}
/* ----- 물어볼 만한 것: 다섯 개만, 나머지는 펼치기 ----- */
function Chips({ list, busy }) {
  const act = useActions(),
    [all, setAll] = useState(false),
    few = list.length > 6 && !all;
  return (
    <>
      {(few ? list.slice(0, 5) : list).map(c => (
        <button
          key={c.k}
          type="button"
          className="ai-chip"
          data-ai={c.k}
          disabled={busy}
          onClick={() => {
            setAll(false);
            act.chip(c);
          }}
        >
          {c.t}
        </button>
      ))}
      {list.length > 6 ? (
        <button type="button" className="ai-chip more" id="aiMore" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? '접기' : '더 보기'}
        </button>
      ) : null}
    </>
  );
}
/* ----- 다른 화면으로 보내지 않고 대화방 그 자리에서 펼침 ----- */
function Unfold({ k, label }) {
  const [on, setOn] = useState(false);
  return (
    <>
      {on ? k === 'feed' ? <FeedPlay /> : <StagePlay /> : null}
      <button type="button" className="ai-btn" data-play={k} aria-expanded={on} onClick={() => setOn(!on)}>
        {on ? '접기' : label}
      </button>
    </>
  );
}
function HiLive() {
  const [x, now] = useLive();
  return <LiveNow x={x} now={now} />;
}
/* ----- 생후 시기에 맞는 한마디 ----- */
function Stage({ s }) {
  if (!s) return null;
  return (
    <div className="ai-card ai-stage">
      <b className="ai-ct">🌱 {s.t}</b>
      <p className="ai-note">
        {s.s}
        {s.soft ? ' 아기마다 속도는 달라요.' : ''}
      </p>
      {s.src ? <small className="ai-src">출처: {s.src}</small> : null}
      <Unfold k="grow" label="이맘때 이야기 더 보기" />
    </div>
  );
}
/* ----- 이맘때 수유 이야기: 브리핑마다 하나씩 ----- */
function FeedTip({ s }) {
  if (!s) return null;
  return (
    <div className="ai-card" id="aiFeedTip">
      <b className="ai-ct">🍼 {s.t}</b>
      <p className="ai-note">{s.s} 아기마다 달라요.</p>
      <small className="ai-src">출처: {s.src}</small>
      <Unfold k="feed" label="먹는 양 더 보기" />
    </div>
  );
}

/* ----- 아침 브리핑: 한마디 + 오늘 챙길 것 하나. 나머지는 눌러야 펼쳐짐 ----- */
function VaxRow({ it, v }) {
  const act = useActions();
  return (
    <div className="ai-vx">
      <span>
        <b>{v.t}</b>
        <small>{v.when}</small>
      </span>
      {v.done ? (
        <i className="ai-vd">완료로 남겼어요</i>
      ) : (
        <span className="ai-btns" style={{ marginTop: 6 }}>
          <button type="button" className="ai-btn on" data-vx={v.key} onClick={() => act.vaxDone(it.id, v.key)}>
            받았어요
          </button>
          <button type="button" className="ai-btn" data-vxadd={v.key} onClick={() => act.vaxAdd(v.key)}>
            캘린더에 넣기
          </button>
        </span>
      )}
    </div>
  );
}
function BriefTip({ it }) {
  const act = useActions(),
    t = it.tips[0];
  return (
    <div className="ai-card" id="aiTip">
      <small className="ai-gh0">🎁 이런 혜택도 있어요</small>
      <b className="ai-ct ai-tt">{t.t}</b>
      {t.b ? <p className="ai-big">{t.b}</p> : null}
      <dl className="ai-bd">
        {t.d
          .filter(x => !(x[0] === '받는 것' && t.b))
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <div className="ai-btns">
        {t.u ? (
          <a className="ai-btn on" href={t.u} target="_blank" rel="noopener">
            신청 안내 보기
          </a>
        ) : null}
        <button type="button" className="ai-btn" data-ask="gov" onClick={() => act.chip({ k: 'gov', t: '🎁 받을 수 있는 혜택' })}>
          다른 혜택 보기
        </button>
        <button type="button" className="ai-btn" data-govno="1" onClick={() => act.govNo(it.id, t)}>
          관심 없음
        </button>
      </div>
      <p className="ai-note">조건은 신청할 때 한 번 더 확인해 주세요.</p>
    </div>
  );
}
function Brief({ it }) {
  const act = useActions(),
    [on, setOn] = useState(false),
    p = it.pick,
    rest = (l, k) => (l || []).filter((x, i) => !(p && p.k === k && p.i === i)),
    vax = rest(it.vax, 'vax'),
    gov = rest(it.gov, 'gov'),
    home = rest(it.home, 'home');
  return (
    <>
      <div className="ai-say" id="aiBrief">
        {it.hello}
        {it.say.length ? '\n' + it.say.join('\n') : ''}
        {p ? '\n오늘은 이것 하나만 챙기면 돼요.' : '\n오늘은 급하게 챙길 건 없어요.'}
      </div>
      {p ? (
        <div className="ai-card" id="aiPick">
          <b className="ai-ct">
            {p.k === 'vax' ? '💉 접종·검진' : p.k === 'due' ? '📌 ' + it.dueT : p.k === 'gov' ? '🎁 새로 올라온 혜택' : '🏢 새로 올라온 청약 공고'}
          </b>
          {p.k === 'vax' ? (
            <>
              <VaxRow it={it} v={it.vax[p.i]} />
              <p className="ai-note">표준 일정으로 계산했어요. 실제 날짜는 병원과 상의해 주세요.</p>
            </>
          ) : p.k === 'due' ? (
            <div className="ai-btns">
              <button type="button" className="ai-btn on" data-ai="due" onClick={() => act.ask('due')}>
                신청 방법 보기
              </button>
            </div>
          ) : p.k === 'gov' ? (
            <>
              <GovRows rows={[it.gov[0]]} onNo={r => act.govNo(it.id, r)} />
              <p className="ai-note">대상인지는 안내에서 확인해 주세요.</p>
            </>
          ) : (
            <>
              <GovRows rows={[it.home[0]]} />
              <p className="ai-note">자격과 일정은 공고문에서 꼭 확인해 주세요.</p>
            </>
          )}
        </div>
      ) : null}
      {it.feed ? <FeedTip s={it.feed} /> : <Stage s={it.stage} />}
      <button type="button" className="ai-chip due" id="aiBriefMore" aria-expanded={on} onClick={() => setOn(!on)}>
        {on ? '접기' : it.more.length ? `더 보기 · ${it.more.join(', ')}` : '밤사이 기록 자세히'}
      </button>
      {on ? (
        <>
          {(it.cards || []).map((c, i) => (
            <div className="ai-card" key={i}>
              <b className="ai-ct">{c.title}</b>
              {c.note ? <p className="ai-note">{c.note}</p> : <Kpis rows={c.kpis} />}
            </div>
          ))}
          {it.feed ? <Stage s={it.stage} /> : null}
          {vax.length ? (
            <div className="ai-card" id="aiVax">
              <b className="ai-ct">💉 접종·검진</b>
              {vax.map(v => (
                <VaxRow key={v.key} it={it} v={v} />
              ))}
              <p className="ai-note">표준 일정으로 계산했어요. 실제 날짜는 병원과 상의해 주세요.</p>
            </div>
          ) : null}
          {it.tips ? <BriefTip it={it} /> : null}
          {gov.length ? (
            <div className="ai-card">
              <b className="ai-ct">🎁 새로 올라온 혜택</b>
              <GovRows rows={gov} onNo={r => act.govNo(it.id, r)} />
              <p className="ai-note">대상인지는 각 안내에서 확인해 주세요.</p>
            </div>
          ) : null}
          {home.length ? (
            <div className="ai-card" id="aiHome">
              <b className="ai-ct">🏢 새로 올라온 청약 공고</b>
              <GovRows rows={home} />
              <p className="ai-note">자격과 일정은 공고문에서 꼭 확인해 주세요.</p>
            </div>
          ) : null}
          {it.dueT && !(p && p.k === 'due') ? (
            <button type="button" className="ai-chip due" data-ai="due" onClick={() => act.ask('due')}>
              📌 {it.dueT}
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/* ----- AI가 보낸 것 하나 ----- */
function AiCard({ it }) {
  const act = useActions();
  const d = it.data || {};
  if (it.kind === 'hi')
    return (
      <>
        <div className="ai-say">
          {it.hello}
          <br />
          <em>{it.sub}</em>
        </div>
        <HiLive />
        <FeedTip s={it.feed} />
        <Stage s={it.stage} />
      </>
    );
  if (it.kind === 'brief') return <Brief it={it} />;
  if (it.kind === 'due')
    return (
      <div className="ai-card">
        <b className="ai-ct">📌 {it.title}</b>
        <p className="ai-note">{it.body}</p>
        <div className="ai-btns">
          <a className="ai-btn on" href={it.link} target="_blank" rel="noopener">
            복지로에서 확인
          </a>
          {it.canOff ? (
            <button type="button" className="ai-btn" data-ai="dueoff" onClick={() => act.dueOff()}>
              이미 신청했어요
            </button>
          ) : null}
        </div>
      </div>
    );
  if (it.kind === 'rec') {
    if (d.ask)
      return (
        <div className="ai-card">
          <b className="ai-ct">{it.body}</b>
          {d.why ? <p className="ai-note">{d.why}</p> : null}
          <div className="ai-btns">
            <button type="button" className="ai-btn on" data-ai="yes" onClick={() => act.confirm(it.id, true)}>
              기록하기
            </button>
            <button type="button" className="ai-btn" data-ai="no" onClick={() => act.confirm(it.id, false)}>
              취소
            </button>
          </div>
        </div>
      );
    return (
      <div className={'ai-card ai-rec' + (d.undone || d.cancel ? ' off' : '')}>
        <span className="ai-ri">{d.cancel ? '✕' : d.undone ? '↩' : '✓'}</span>
        <span className="ai-rt">
          <b>{d.undone ? '되돌렸어요' : d.cancel ? '기록하지 않았어요' : it.body}</b>
          {it.sub && !d.undone && !d.cancel ? <small>{it.sub}</small> : null}
        </span>
        {it.canUndo ? (
          <button type="button" className="ai-undo" data-ai="undo" onClick={() => act.undo(it.id)}>
            되돌리기
          </button>
        ) : null}
      </div>
    );
  }
  if (it.kind === 'stat')
    return (
      <div className="ai-card">
        <b className="ai-ct">{d.title || it.body}</b>
        <Kpis rows={d.kpis} />
        {it.chart != null ? (
          <button type="button" className="ai-chart" data-chart="1" disabled={!it.chart} onClick={() => act.chart(it.id)} aria-label="그림 크게 보기">
            {it.chart ? <img src={it.chart} alt="날마다 언제 먹고 자고 응가했는지 보여주는 그림" /> : <span>그림을 다시 그리는 중…</span>}
          </button>
        ) : null}
        {d.per ? <BookPer it={it} d={d} /> : null}
        {it.book ? (
          <div className="ai-book">
            {it.book.thumb ? (
              <img src={it.book.thumb} alt={d.book && d.book.cal ? '달력 표지' : '앨범 표지'} onClick={() => act.book(it.id)} />
            ) : null}
            <div className="ai-book-b">
              <button type="button" className="ai-btn on" data-book="1" onClick={() => act.book(it.id)}>
                {d.book && d.book.cal ? (it.book.ready ? '달력 보기' : '달력 다시 펼치기') : it.book.ready ? '앨범 보기' : '앨범 다시 펼치기'}
              </button>
              {it.book.ready ? (
                <>
                  <button type="button" className="ai-btn" data-pdf="save" onClick={() => act.book(it.id, 'save')}>
                    PDF 저장
                  </button>
                  <button type="button" className="ai-btn" data-pdf="share" onClick={() => act.book(it.id, 'share')}>
                    공유
                  </button>
                  <button type="button" className="ai-btn" data-pdf="send" onClick={() => act.book(it.id, 'send')}>
                    전달하기
                  </button>
                  <button type="button" className="ai-btn" data-theme="1" onClick={() => act.book(it.id, 'theme')}>
                    🎨 다른 테마로
                  </button>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
        {it.pics && it.pics.length ? (
          <div className={'ai-pics n' + Math.min(it.pics.length, 4)}>
            {it.pics.slice(0, 4).map((p, i) => (
              <button
                key={i}
                type="button"
                data-pic={i}
                aria-label={(p.v ? '영상 ' : '사진 ') + (i + 1) + ' 크게 보기'}
                onClick={() => act.pic(it.id, i)}
              >
                {p.src ? (
                  <img
                    src={p.src}
                    alt=""
                    loading="lazy"
                    onError={e => {
                      e.currentTarget.style.visibility = 'hidden';
                    }}
                  />
                ) : null}
                {p.v ? <i className="ai-pv">▶</i> : null}
                {i === 3 && it.pics.length > 4 ? <b>+{it.pics.length - 4}</b> : null}
              </button>
            ))}
          </div>
        ) : null}
        <GovRows rows={it.rows || d.rows} few={d.few} onNo={r => act.govNo(it.id, r)} />
        {it.hid ? <GovHid l={it.hid} onBack={act.govBack} /> : null}
        {d.note && !d.picked ? (
          <p className="ai-note" style={{ whiteSpace: 'pre-line' }}>
            {d.note}
          </p>
        ) : null}
        {d.src ? <small className="ai-src">{d.src}</small> : null}
        {d.ev ? (
          d.evAsk ? (
            <div className="ai-btns">
              <button type="button" className="ai-btn on" data-ev="yes" onClick={() => act.ev(it.id, 'yes')}>
                {d.ev.op === 'del' ? '지우기' : d.ev.op === 'move' ? '바꾸기' : '넣기'}
              </button>
              {d.ev.op === 'del' ? null : (
                <button type="button" className="ai-btn" data-ev="edit" onClick={() => act.ev(it.id, 'edit')}>
                  고치기
                </button>
              )}
              <button type="button" className="ai-btn" data-ev="no" onClick={() => act.ev(it.id, 'no')}>
                취소
              </button>
            </div>
          ) : (
            <p className="ai-note">
              {d.evDone === 'no'
                ? '취소했어요.'
                : d.evDone === 'moved'
                  ? '아래에서 고쳤어요.'
                  : d.evDone === 'form'
                    ? '일정 창에서 저장해 주세요.'
                    : '✓ 했어요.'}
            </p>
          )
        ) : null}
        {d.picked ? (
          <p className="ai-note">
            {d.cpic
              ? d.picked === 'y'
                ? 'AI가 골라요. 나모 설정에서 언제든 끌 수 있어요.'
                : '휴대폰이 스스로 골라요. 나모 설정에서 바꿀 수 있어요.'
              : d.picked === 'y'
                ? '동의했어요. 나모 설정에서 언제든 끌 수 있어요.'
                : '보내지 않았어요. 마음이 바뀌면 다시 물어봐 주세요.'}
          </p>
        ) : null}
        {d.consent ? (
          <div className="ai-btns">
            <button type="button" className="ai-btn on" data-ai="cy" onClick={() => act.consent(it.id, true)}>
              {d.cy || '동의하고 물어보기'}
            </button>
            <button type="button" className="ai-btn" data-ai="cn" onClick={() => act.consent(it.id, false)}>
              {d.cn || '괜찮아요'}
            </button>
          </div>
        ) : null}
        {d.go || d.link || d.asks ? (
          <div className="ai-btns">
            {(d.asks || []).map(a => (
              <button key={a.k} type="button" className="ai-btn" data-ask={a.k} onClick={() => act.chip(a)}>
                {a.t}
              </button>
            ))}
            {d.go === 'grow' ? (
              <Unfold k={d.play || 'grow'} label={d.play === 'feed' ? '먹는 양 더 보기' : '이맘때 이야기 더 보기'} />
            ) : d.go ? (
              <button type="button" className="ai-btn" data-ai="go" onClick={() => act.go(d.go)}>
                {d.goText || '자세히 보기'}
              </button>
            ) : null}
            {d.link && /^https:\/\//.test(d.link.u) ? (
              <a className="ai-btn" href={d.link.u} target="_blank" rel="noopener">
                {d.link.t}
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  return (
    <>
      <div className="ai-say" style={{ whiteSpace: 'pre-line' }}>
        {it.body}
      </div>
      {d.from && d.from.length ? (
        <div className="ai-from" aria-label="찾아본 곳">
          {d.from.map(x => (
            <a key={x.u} href={x.u} target="_blank" rel="noopener">
              🔎 {x.t}
            </a>
          ))}
        </div>
      ) : null}
      {d.ai ? (
        <small className="ai-by">{d.chat ? 'AI가 쓴 답이에요' : 'AI가 쓴 답이라 틀릴 수 있어요. 건강 문제는 의사와 상의해 주세요.'}</small>
      ) : null}
    </>
  );
}

/* ----- 입력 중: 점 세 개. 무엇을 하는지는 위쪽 나모 이름표에 나옴 ----- */
function Typing() {
  return (
    <div className="ai-typing" id="aiBusy" aria-hidden="true">
      <span className="ai-dots">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}
/* ----- 첫인사의 답 고르기: 질문 하나에 칸 하나. 모두 건너뛸 수 있음 ----- */
function Step({ m }) {
  const act = useActions(),
    [sel, setSel] = useState([]),
    [a, setA] = useState(''),
    [b, setB] = useState('');
  const now = new Date().getFullYear(),
    years = [];
  for (let y = now - 16; y >= now - 60; y--) years.push(y);
  const today = new Date(Date.now() + 324e5).toISOString().slice(0, 10);
  const Btn = ({ id, on, off, go, children }) => (
    <button type="button" id={id} className={'ai-btn' + (on ? ' on' : '')} disabled={off} onClick={() => act.intro(go)}>
      {children}
    </button>
  );
  const skip = (
    <button type="button" id="stSkip" className="ai-btn" onClick={() => act.intro({ say: '건너뛸게요' })}>
      건너뛰기
    </button>
  );
  let box = null;
  if (m.k === 'topics')
    box = (
      <>
        <div className="ai-topics">
          {m.topics.map(([k, ic, t]) => (
            <button
              key={k}
              type="button"
              data-tp={k}
              aria-pressed={sel.includes(k)}
              className={sel.includes(k) ? 'on' : ''}
              onClick={() => setSel(x => (x.includes(k) ? x.filter(y => y !== k) : [...x, k]))}
            >
              <b>{ic}</b>
              {t}
            </button>
          ))}
        </div>
        <div className="ai-btns">
          <Btn
            id="stGo"
            on
            off={!sel.length}
            go={{
              topics: m.topics.map(t => t[0]).filter(k => sel.includes(k)),
              say:
                m.topics
                  .filter(t => sel.includes(t[0]))
                  .map(t => t[2])
                  .join(', ') + ' 알려줘',
            }}
          >
            {sel.length ? `${sel.length}개 고르고 시작하기` : '골라 주세요'}
          </Btn>
          <Btn id="stAll" go={{ topics: m.topics.map(t => t[0]), say: '전부 알려줘' }}>
            전부 다
          </Btn>
          <Btn id="stLater" go={{ later: true, say: '나중에 할게요' }}>
            나중에
          </Btn>
        </div>
      </>
    );
  else if (m.k === 'region') {
    const r = m.regions || { sido: [], sgg: [] },
      gg = r.sgg.filter(x => x.sido === a),
      nm = x => (x.sido && x.org.startsWith(x.sido) ? x.org.slice(x.sido.length).trim() || x.org : x.org),
      g = gg.find(x => x.org === b);
    box = (
      <>
        <div className="ai-form">
          <label>
            <span>시·도</span>
            <select
              id="stSido"
              value={a}
              onChange={e => {
                setA(e.target.value);
                setB('');
              }}
            >
              <option value="">고르기</option>
              {r.sido.map(x => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>시·군·구</span>
            <select id="stSgg" value={b} disabled={!a} onChange={e => setB(e.target.value)}>
              <option value="">고르기</option>
              {gg.map(x => (
                <option key={x.org} value={x.org}>
                  {nm(x)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="ai-btns">
          <Btn id="stGo" on off={!a} go={{ patch: { sido: a, sgg: b || null }, say: [a, g && nm(g)].filter(Boolean).join(' ') + '에 살아요' }}>
            여기예요
          </Btn>
          {skip}
        </div>
      </>
    );
  } else if (m.k === 'year' || m.k === 'spouse')
    box = (
      <>
        <div className="ai-form">
          <label>
            <span>태어난 해</span>
            <select id="stYear" value={a} onChange={e => setA(e.target.value)}>
              <option value="">고르기</option>
              {years.map(y => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="ai-btns">
          <Btn
            id="stGo"
            on
            off={!a}
            go={{
              patch: { [m.k === 'year' ? 'birth_year' : 'spouse_year']: +a },
              say: m.k === 'year' ? `${a}년생이에요` : `배우자는 ${a}년생이에요`,
            }}
          >
            알려주기
          </Btn>
          {skip}
        </div>
      </>
    );
  else if (m.k === 'wed')
    box = (
      <div className="ai-btns">
        <Btn id="stYes" on go={{ more: 'wedDate' }}>
          했어요
        </Btn>
        <Btn id="stNo" go={{ patch: { married: false, married_year: null, married_on: null }, say: '아직 안 했어요' }}>
          아직 안 했어요
        </Btn>
        {skip}
      </div>
    );
  else if (m.k === 'wedDate')
    box = (
      <>
        <div className="ai-form">
          <label>
            <span>신고한 날</span>
            <input type="date" id="stDate" max={today} min="1970-01-01" value={a} onChange={e => setA(e.target.value)} />
          </label>
        </div>
        <div className="ai-btns">
          <Btn
            id="stGo"
            on
            off={!a || a > today || a < '1970'}
            go={{
              patch: { married: true, married_on: a, married_year: +a.slice(0, 4) },
              say: `${+a.slice(0, 4)}년 ${+a.slice(5, 7)}월 ${+a.slice(8)}일에 했어요`,
            }}
          >
            알려주기
          </Btn>
          <Btn id="stNoDate" go={{ patch: { married: true }, say: '했는데 날짜는 기억이 안 나요' }}>
            날짜는 몰라요
          </Btn>
        </div>
      </>
    );
  else if (m.k === 'kids')
    box = (
      <div className="ai-btns">
        {[1, 2, 3, 4].map(n => (
          <Btn
            key={n}
            id={'stK' + n}
            go={{ patch: { kids: n }, say: n === 4 ? '네 명 이상이에요' : ['', '한 명이에요', '두 명이에요', '세 명이에요'][n] }}
          >
            {n === 4 ? '4명 이상' : n + '명'}
          </Btn>
        ))}
        {skip}
      </div>
    );
  return (
    <div className="ai-card ai-step" id="aiStep" data-step={m.k}>
      {box}
      {m.k === 'topics' ? null : <p className="ai-note">맞는 소식을 고르는 데만 써요.</p>}
    </div>
  );
}
export function AiRoom({ model }) {
  useLayoutEffect(() => {
    chatBottom();
  }, [model.rev]);
  if (model.loading)
    return (
      <div className="empty" style={{ padding: '50px 10px' }}>
        <p className="muted">불러오는 중…</p>
      </div>
    );
  return (
    <div className={'ai-room' + (model.boy ? ' boy' : '')} id="aiRoom">
      <div className="ai-hello">
        <p>
          <b>{model.hello}</b>
          <br />
          {model.intro}
        </p>
      </div>
      {model.items.map(it =>
        it.sep ? (
          <div key={it.key} className="dsep">
            {it.sep}
          </div>
        ) : it.role === 'me' ? (
          <div key={it.key} className="ai-me">
            <span>{it.body}</span>
            {it.seen ? <small className="ai-seen">{it.seen}</small> : null}
          </div>
        ) : (
          <div key={it.key} className="ai-turn" data-aid={it.id}>
            <AiCard it={it} />
          </div>
        ),
      )}
      {model.step ? <Step key={model.step.k} m={model.step} /> : null}
      {model.typing ? <Typing /> : null}
      {model.step ? null : (
        <div className="ai-chips" id="aiChips">
          <Chips list={model.chips} busy={model.busy} />
        </div>
      )}
    </div>
  );
}

/* ----- ⓘ 설정: 먼저 말 걸기 · 아침 브리핑 시각 · 신청 기한 알림 · 밤에는 조용히 ----- */
const hhmm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
export function AiSettings({ m }) {
  const act = useActions();
  const [p, setP] = useState(m.prefs),
    [busy, setBusy] = useState(false),
    [edit, setEdit] = useState(!!m.edit),
    [chat, setChat] = useState(!!m.chat),
    [cd, setCd] = useState(!!m.data),
    [cp, setCp] = useState(!!m.photos);
  const set = async patch => {
    const was = p;
    setP({ ...p, ...patch });
    setBusy(true);
    const r = await act.save(patch);
    setBusy(false);
    setP(r || was);
  };
  const Row = ({ k, ic, t, d, off }) => (
    <label className="nrow" key={k} style={off ? { opacity: 0.5 } : undefined}>
      <span className="nic">{ic}</span>
      <span className="ntx">
        <b>{t}</b>
        <small>{d}</small>
      </span>
      <input type="checkbox" className="sw" data-k={k} checked={!!p[k]} disabled={busy || !!off} onChange={e => set({ [k]: e.target.checked })} />
    </label>
  );
  return (
    <>
      <div className="sheet-h">
        <h3>나모 설정</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <div className="ai-set-top">
        <AiFace src={m.av} size={72} boy={m.boy} />
        <b>육아 비서 나모</b>
        <small>{m.name}의 기록을 바탕으로 답해요. 진단이나 약 용량은 알려드리지 않아요.</small>
      </div>
      <div className="nlist">
        {Row({ k: 'talk', ic: '🔔', t: '먼저 말 걸기', d: '끄면 휴대폰이 울리지 않아요. 방에는 그대로 쌓여요.' })}
        {Row({ k: 'brief', ic: '☀️', t: '아침 브리핑', d: '밤사이 기록을 정리해서 알려드려요.' })}
        <label className="nrow" style={p.brief ? undefined : { opacity: 0.5 }}>
          <span className="nic">⏰</span>
          <span className="ntx">
            <b>브리핑 시각</b>
            <small>하루에 한 번 보내요.</small>
          </span>
          <input
            type="time"
            id="aiTime"
            className="ai-time"
            step="600"
            value={hhmm(p.brief_min)}
            disabled={busy || !p.brief}
            onChange={e => {
              const [h, mi] = String(e.target.value || '')
                .split(':')
                .map(Number);
              if (h >= 0 && mi >= 0) set({ brief_min: h * 60 + mi });
            }}
          />
        </label>
        {Row({ k: 'due', ic: '📌', t: '혜택·신청 기한 알림', d: '새로 생긴 혜택과 신청 기한을 알려드려요.' })}
        {Row({ k: 'quiet', ic: '🌙', t: '밤에는 조용히', d: '오후 10시부터 오전 8시까지는 휴대폰을 울리지 않아요.', off: !p.talk })}
      </div>
      <div className="nlist" style={{ marginTop: 12 }}>
        <label className="nrow">
          <span className="nic">💬</span>
          <span className="ntx">
            <b>
              자유롭게 묻기 <small>(선택 동의)</small>
            </b>
            <small>
              앱이 답할 수 없는 질문을 미국의 AI 회사 Anthropic에 보내 답을 받아요. 질문, 최근 대화 몇 줄, 생후 일수, 기록 요약을 보내고 이름과
              전화번호는 지워요.
            </small>
          </span>
          <input
            type="checkbox"
            className="sw"
            id="aiChatSw"
            checked={chat}
            disabled={busy}
            onChange={async e => {
              const on = e.target.checked;
              setChat(on);
              setBusy(true);
              const r = await act.consent(on);
              setBusy(false);
              setChat(r ? !!r.chat : !on);
              if (r) {
                setCd(!!r.data);
                setCp(!!r.photos);
              }
            }}
          />
        </label>
        <label className="nrow" style={chat ? undefined : { opacity: 0.5 }}>
          <span className="nic">📖</span>
          <span className="ntx">
            <b>
              일정·기록 읽고 답하기 <small>(선택 동의)</small>
            </b>
            <small>
              "언제 한가해?"처럼 내용을 읽어야 하는 질문에 필요한 만큼만 Anthropic에 보내요. 일정, 수유·잠·기저귀, 키·몸무게, 날짜별 사진 수예요.
              이름은 가리고, 사진 내용·대화·댓글·건강 기록은 보내지 않아요.
            </small>
          </span>
          <input
            type="checkbox"
            className="sw"
            id="aiDataSw"
            checked={cd}
            disabled={busy || !chat}
            onChange={async e => {
              const on = e.target.checked;
              setCd(on);
              setBusy(true);
              const r = await act.cdata(on);
              setBusy(false);
              setCd(r ? !!r.data : !on);
            }}
          />
        </label>
        <label className="nrow" style={chat ? undefined : { opacity: 0.5 }}>
          <span className="nic">📕</span>
          <span className="ntx">
            <b>
              앨범 사진 AI로 고르기 <small>(선택 동의)</small>
            </b>
            <small>
              앨범을 만들 때만, 작게 줄인 사진을 Anthropic에 보내 예쁜 사진을 골라요. 이름과 날짜는 보내지 않아요. 끄면 휴대폰이 스스로 골라요.
            </small>
          </span>
          <input
            type="checkbox"
            className="sw"
            id="aiPicSw"
            checked={cp}
            disabled={busy || !chat}
            onChange={async e => {
              const on = e.target.checked;
              setCp(on);
              setBusy(true);
              const r = await act.cpic(on);
              setBusy(false);
              setCp(r ? !!r.photos : !on);
            }}
          />
        </label>
      </div>
      <div className="ai-card" style={{ marginTop: 12 }}>
        <b className="ai-ct">✨ 알고 싶은 소식</b>
        <p className="ai-note">고른 소식 위주로 알려드려요. 하나도 안 고르면 전부 알려드려요.</p>
        <div className="ai-topics" id="setTopics" style={{ marginTop: 10 }}>
          {(m.topics || []).map(([k, ic, t]) => {
            const on = (p.topics || []).includes(k);
            return (
              <button
                key={k}
                type="button"
                data-tp={k}
                aria-pressed={on}
                className={on ? 'on' : ''}
                disabled={busy}
                onClick={() => set({ topics: on ? p.topics.filter(x => x !== k) : [...(p.topics || []), k] })}
              >
                <b>{ic}</b>
                {t}
              </button>
            );
          })}
        </div>
      </div>
      <div className="ai-card" style={{ marginTop: 12 }}>
        <b className="ai-ct">📍 우리 집 정보</b>
        <p className="ai-note" id="govSum">
          {[
            p.sgg || p.sido,
            p.birth_year ? `나 ${p.birth_year}년생` : '',
            p.spouse_year ? `배우자 ${p.spouse_year}년생` : '',
            p.married === true
              ? `혼인신고 ${p.married_on ? p.married_on.replace(/-/g, '.') : p.married_year ? p.married_year + '년' : '함'}`
              : p.married === false
                ? '혼인신고 전'
                : '',
            p.kids ? `아이 ${p.kids >= 4 ? '4명 이상' : p.kids + '명'}` : '',
          ]
            .filter(Boolean)
            .join(' · ') || '아직 알려주지 않았어요.'}{' '}
          혜택을 고르는 데만 써요.
        </p>
        {edit ? (
          <GovForm
            p={p}
            load={act.regions}
            busy={busy}
            onSave={async v => {
              await set(v);
              setEdit(false);
            }}
          />
        ) : (
          <div className="ai-btns">
            <button type="button" className="ai-btn" id="govEdit" onClick={() => setEdit(true)}>
              {p.sido ? '바꾸기' : '알려주기'}
            </button>
            {p.sido || p.birth_year || p.spouse_year || p.married != null || p.kids ? (
              <button
                type="button"
                className="ai-btn"
                id="govClear"
                disabled={busy}
                onClick={() =>
                  set({ sido: null, sgg: null, birth_year: null, spouse_year: null, married: null, married_year: null, married_on: null, kids: null })
                }
              >
                지우기
              </button>
            ) : null}
          </div>
        )}
      </div>
      <p className="muted" style={{ margin: '12px 2px 0', lineHeight: 1.5 }}>
        엄마·아빠가 각자 설정해요. 이 대화는 나만 볼 수 있어요.
      </p>
    </>
  );
}

/* ----- 나모 이용 동의(선택): 가입할 때 묻지 못한 사람에게, 나모를 처음 열 때 한 번만 ----- */
export function AiConsent({ m }) {
  const act = useActions(),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState('');
  const go = async on => {
    setBusy(true);
    setErr('');
    const ok = await act.agree(on);
    if (!ok) {
      setErr('저장하지 못했어요. 다시 눌러 주세요.');
      setBusy(false);
    }
  };
  return (
    <div id="aiAgree">
      <div className="ai-set-top">
        <AiFace src={m.av} size={72} boy={m.boy} />
        <b>나모는 이렇게 답해요</b>
        <small>처음 한 번만 알려드릴게요.</small>
      </div>
      <div className="ai-card">
        <b className="ai-ct">답을 만들 때 보내는 것</b>
        <p className="ai-note" style={{ whiteSpace: 'pre-line' }}>
          {
            '· 질문과 최근 대화 몇 줄, 아기의 생후 일수\n· 답에 필요한 캘린더 일정(병원·접종 포함)\n· 답에 필요한 수유·잠·기저귀·키·몸무게 기록과 날짜별 사진 수'
          }
        </p>
        <p className="ai-note">
          이름과 전화번호는 가리고, 미국의 AI 회사 Anthropic에 보내 답을 받아요. <b>가족 대화, 댓글, 건강 기록과 약은 보내지 않아요.</b> 사진은 앨범을
          만들 때 따로 여쭤보고, 켠 경우에만 작게 줄여 보내요.
        </p>
        <p className="ai-note">
          나모 설정(ⓘ)에서 언제든 끌 수 있어요. 꺼도 기록하기와 자료 찾기는 그대로 쓸 수 있어요.{' '}
          <span className="ag-link" onClick={() => act.legal()}>
            개인정보처리방침 보기
          </span>
        </p>
      </div>
      <div className="err">{err}</div>
      <button type="button" className="primary" id="aiAgYes" disabled={busy} onClick={() => go(true)}>
        알겠어요, 시작하기
      </button>
      <button type="button" className="lnk" id="aiAgNo" style={{ display: 'block', margin: '12px auto 0' }} disabled={busy} onClick={() => go(false)}>
        AI 답변은 끄고 쓰기
      </button>
    </div>
  );
}
