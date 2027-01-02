import { useEffect, useRef, useState } from 'react';
import { useActions } from './actions.js';
import { NamoLive } from './NamoLive.jsx';
import { LiveNow, useLive } from './NowLive.jsx';
import { withNeun } from './babyName.js';
import { growPlan, nowOf, monthText, feedStory, careOf, tipsOf, rowsOf, namoSay } from './grow.js';

// "이맘때" 시트: 갈래마다 핵심 한 줄이 바로 보이고, 누르면 그 자리에서 펼쳐짐
function Row({ x, m, open, setOpen }) {
  const act = useActions(),
    [day, setDay] = useState(m.today),
    [busy, setBusy] = useState(false),
    on = open === x.k;
  const save = async () => {
    setBusy(true);
    const ok = await act.did(x.k, day);
    setBusy(false);
    if (ok) setOpen(null);
  };
  return (
    <li className="gn-row">
      <span className="gn-i">{x.i}</span>
      <span className="gn-t">{x.t}</span>
      {m.can ? (
        <button type="button" className="gn-do" data-k={x.k} aria-expanded={on} onClick={() => setOpen(on ? null : x.k)}>
          {on ? '닫기' : '했어요'}
        </button>
      ) : null}
      {on ? (
        <div className="gn-day">
          <label>
            언제였나요?
            <input type="date" value={day} min={m.birth} max={m.today} onChange={e => setDay(e.target.value)} />
          </label>
          <button type="button" className="gn-save" disabled={busy || !day} onClick={save}>
            {busy ? '남기는 중' : '남기기'}
          </button>
        </div>
      ) : null}
    </li>
  );
}
function More({ n, label, children }) {
  const [on, setOn] = useState(false);
  if (!n) return null;
  return (
    <>
      {on ? children : null}
      <button type="button" className="gn-more" aria-expanded={on} onClick={() => setOn(!on)}>
        {on ? '접기 ▴' : `${label} ▾`}
      </button>
    </>
  );
}
function Feed({ d }) {
  const fs = feedStory(d),
    now = fs.rows.find(r => r.on),
    part = x => (
      <div className="gn-now" key={x.t}>
        <b>{x.t}</b>
        {x.l.length ? (
          <ul>
            {x.l.map(y => (
              <li key={y}>{y}</li>
            ))}
          </ul>
        ) : null}
        <p>{x.s}</p>
      </div>
    );
  return (
    <>
      <div className="gn-big">
        <small>{now.w}, 분유 한 번에</small>
        <b>{now.ml}</b>
        <small>{now.often}</small>
      </div>
      {part(fs.parts[0])}
      <More n={1} label="배고픈 신호, 나이별 양 더 보기">
        {fs.parts.slice(1).map(part)}
        <ul className="gn-mls">
          {fs.rows.map(r => (
            <li key={r.w} className={'gn-ml' + (r.on ? ' on' : '')}>
              <span>{r.w}</span>
              <b>{r.ml}</b>
              <small>{r.often}</small>
            </li>
          ))}
        </ul>
      </More>
      <small className="gn-src">건강하게 태어난 아기의 일반 정보예요. 우리 아기에게 맞는 양은 소아청소년과와 상의하세요. 출처: {fs.src}</small>
    </>
  );
}
function Vax({ m }) {
  const act = useActions(),
    [busy, setBusy] = useState(null),
    mark = async k => {
      setBusy(k);
      await act.vaxDone(k);
      setBusy(null);
    },
    li = v => (
      <li key={v.key}>
        <b>{v.t}</b>
        <small>{v.when}</small>
        {v.info ? <p>{v.info}</p> : null}
        {m.can && v.k <= m.today ? (
          <button type="button" className="gn-do" data-vax={v.key} disabled={!!busy} onClick={() => mark(v.key)}>
            {busy === v.key ? '남기는 중' : '✓ 이미 받았어요'}
          </button>
        ) : null}
      </li>
    );
  return (
    <>
      <ul className="gn-list">{m.vax.slice(0, 3).map(li)}</ul>
      <More n={m.vax.length - 3 > 0 ? 1 : 0} label={`${m.vax.length - 3}개 더 보기`}>
        <ul className="gn-list">{m.vax.slice(3).map(li)}</ul>
      </More>
      <button type="button" className="gn-pic" onClick={() => act.cal()}>
        📅 캘린더에서 보기
      </button>
      <small className="gn-src">표준 일정으로 계산했어요. 실제 날짜는 병원과 상의해 주세요. 출처: 질병관리청, 국민건강보험공단</small>
    </>
  );
}
function Care({ c }) {
  return (
    <>
      <ul className="gn-dots">
        {c.rows.map(x => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      {c.k === 'doc' ? (
        <p className="gn-119">
          🚨 입술이 파랗거나, 숨쉬기 힘들어하거나, 축 늘어져 깨워도 깨지 않으면 <b>바로 119</b>에 전화하세요.
        </p>
      ) : null}
      <small className="gn-src">출처: {c.src}</small>
    </>
  );
}
function Tips({ d }) {
  const l = tipsOf(d),
    li = x => (
      <li key={x.t}>
        <b>{x.t}</b>
        <p>{x.s}</p>
        {x.src ? <small>출처: {x.src}</small> : null}
      </li>
    );
  return (
    <>
      <ul className="gn-list">{l.slice(0, 3).map(li)}</ul>
      <More n={l.length > 3 ? 1 : 0} label={`${l.length - 3}개 더 보기`}>
        <ul className="gn-list">{l.slice(3).map(li)}</ul>
      </More>
    </>
  );
}
function Growing({ m }) {
  const act = useActions(),
    [open, setOpen] = useState(null),
    [more, setMore] = useState(false);
  const p = growPlan(m.days, m.done),
    rowP = { m, open, setOpen };
  return (
    <>
      {nowOf(m.days).map(x => (
        <div className="gn-now" key={x.h}>
          <b>{x.h}</b>
          <p>{x.s}</p>
          <small>출처: {x.src}</small>
        </div>
      ))}
      {p.soon.map((g, i) => (
        <section className="gn-sec" key={g.m}>
          <h4>
            {i ? '그다음' : '곧 만날 모습'} <small>{monthText(g.m)}이면 많은 아기가 해요</small>
          </h4>
          <ul>
            {g.rows.map(x => (
              <Row key={x.k} x={x} {...rowP} />
            ))}
          </ul>
        </section>
      ))}
      {p.did.length ? (
        <section className="gn-sec" id="gnDid">
          <h4>💗 {m.name}의 처음</h4>
          <ul>
            {p.did.map(x => (
              <li className="gn-row" key={x.k}>
                <span className="gn-i">{x.i}</span>
                <span className="gn-t">
                  {x.did}
                  <small>{m.done[x.k].label}</small>
                </span>
                {m.done[x.k].mine ? (
                  <button type="button" className="gn-del" aria-label={x.did + ' 지우기'} onClick={() => act.undo(x.k)}>
                    지우기
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {m.can ? (
            <button type="button" className="gn-pic" onClick={() => act.photo()}>
              📷 그날 사진도 올리기
            </button>
          ) : null}
        </section>
      ) : null}
      {m.can && p.past.length ? (
        <section className="gn-sec">
          <button type="button" className="gn-more" aria-expanded={more} onClick={() => setMore(!more)}>
            지나온 모습도 남기기 {more ? '▴' : '▾'}
          </button>
          {more ? (
            <ul>
              {p.past.map(x => (
                <Row key={x.k} x={x} {...rowP} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
      <small className="gn-src">
        아기마다 속도가 달라요. 걱정되는 점이 있거나 하던 것을 안 하게 되면 소아청소년과에 물어보세요. 출처: 미국 질병통제예방센터(CDC)
      </small>
    </>
  );
}
// 나모가 먼저 말해 줌: 눌러서 찾지 않아도 지금 알아야 할 것이 보임
function Say({ m }) {
  const act = useActions(),
    [busy, setBusy] = useState(false),
    [mood, setMood] = useState('hi'),
    s = namoSay(m, m.label),
    [x, now] = useLive();
  useEffect(() => {
    const t = setTimeout(() => setMood('talk'), 1400),
      u = setTimeout(() => setMood(''), 4200);
    return () => {
      clearTimeout(t);
      clearTimeout(u);
    };
  }, []);
  if (!s) return null;
  const mark = async () => {
    setBusy(true);
    await (s.must.key === 'apply' ? act.applied() : act.vaxDone(s.must.key, true));
    setBusy(false);
  };
  return (
    <section className="gn-say" id="gnSay">
      <div className="gn-who">
        <NamoLive mood={mood} size={52} />
        <b>Namo</b>
      </div>
      <div className="gn-talk">
        <LiveNow x={x} now={now} />
        {s.now ? (
          <p>
            <b>이맘때 아기는</b>
            {s.now}
          </p>
        ) : null}
        {s.soon ? (
          <p id="gnSoon">
            <b>곧 만나요 · {s.soon.when}</b>
            {s.soon.rows.map(x => (
              <span key={x}>{x}</span>
            ))}
          </p>
        ) : null}
        {s.must ? (
          <p className="must">
            <b>꼭 챙겨 주세요</b>
            {s.must.s}
            {s.must.key && m.can ? (
              <button type="button" className="gn-do" id="gnMust" disabled={busy} onClick={mark}>
                {busy ? '남기는 중' : s.must.key === 'apply' ? '✓ 이미 신청했어요' : '✓ 이미 받았어요'}
              </button>
            ) : null}
          </p>
        ) : null}
        {s.today ? (
          <p>
            <b>오늘 알아두면 좋아요</b>
            {s.today}
          </p>
        ) : null}
      </div>
    </section>
  );
}
export function GrowNow({ m }) {
  const act = useActions(),
    rows = rowsOf(m, m.label),
    care = careOf(m.days),
    [on, setOn] = useState(m.tab ? { [m.tab]: true } : {}),
    first = useRef(null);
  // 나모에서 '먹는 양 더 보기'처럼 한 갈래를 골라 들어온 경우
  useEffect(() => {
    if (m.tab && first.current) first.current.scrollIntoView({ block: 'start' });
  }, [m.tab]);
  return (
    <>
      <div className="sheet-h">
        <h3>🌱 지금 {withNeun(m.name)}</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <p className="gn-age">{m.age}</p>
      <Say m={m} />
      <h4 className="gn-h">더 알고 싶은 것을 눌러 보세요</h4>
      <div className="gn-list2">
        {rows.map(x => (
          <section key={x.k} className={'gn-it' + (x.k === 'doc' ? ' doc' : '')} ref={x.k === m.tab ? first : null}>
            <button type="button" id={'gt-' + x.k} className="gn-pk" aria-expanded={!!on[x.k]} onClick={() => setOn({ ...on, [x.k]: !on[x.k] })}>
              <span className="gn-i">{x.i}</span>
              <span className="gn-t">
                <small>{x.t}</small>
                <b className={x.hot ? 'hot' : ''}>{x.s}</b>
              </span>
              <i>▾</i>
            </button>
            {on[x.k] ? (
              <div className="gn-box" id={'gn-' + x.k}>
                {x.k === 'feed' ? (
                  <Feed d={m.days} />
                ) : x.k === 'vax' ? (
                  <Vax m={m} />
                ) : x.k === 'grow' ? (
                  <Growing m={m} />
                ) : x.k === 'tips' ? (
                  <Tips d={m.days} />
                ) : (
                  <Care c={care.find(c => c.k === x.k)} />
                )}
              </div>
            ) : null}
          </section>
        ))}
      </div>
    </>
  );
}
