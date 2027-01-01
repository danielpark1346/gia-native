import { useEffect, useRef, useState } from 'react';
import { useActions } from './actions.js';
import { withNeun } from './babyName.js';
import { growPlan, nowOf, monthText, feedStory, careOf, tipsOf, todayPick, tilesOf } from './grow.js';

// "이맘때" 시트: 오늘 볼 것 3개만 먼저, 나머지는 고른 갈래만 보여 줌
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
export function GrowNow({ m }) {
  const act = useActions(),
    tiles = tilesOf(m.days, m.vax.length),
    pick = todayPick(m.days, m.vax, m.today, m.label),
    care = careOf(m.days),
    [tab, setTab] = useState(tiles.some(x => x.k === m.tab) ? m.tab : null),
    box = useRef(null);
  const cur = tiles.find(x => x.k === tab);
  // 고른 내용이 화면 아래에 가려지지 않게
  useEffect(() => {
    if (tab && box.current) box.current.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [tab]);
  return (
    <>
      <div className="sheet-h">
        <h3>🌱 이맘때 {withNeun(m.name)}</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <p className="gn-age">{m.age}</p>
      <section className="gn-sec" id="gnToday">
        <h4>오늘은 이것만</h4>
        <ul>
          {pick.map(x => (
            <li key={x.tab}>
              <button type="button" className="gn-pk" onClick={() => setTab(x.tab)}>
                <span className="gn-i">{x.i}</span>
                <span className="gn-t">
                  <b>{x.t}</b>
                  <small>{x.s}</small>
                </span>
                <i>›</i>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="gn-sec" id="gnPick" ref={box}>
        <h4>궁금한 것만 골라 보세요</h4>
        <div className="gn-tiles">
          {tiles.map(x => (
            <button
              type="button"
              key={x.k}
              id={'gt-' + x.k}
              className={x.k === 'doc' ? 'doc' : ''}
              aria-pressed={tab === x.k}
              onClick={() => setTab(tab === x.k ? null : x.k)}
            >
              <span>{x.i}</span>
              {x.t}
            </button>
          ))}
        </div>
        {cur ? (
          <div className="gn-box" id={'gn-' + tab} key={tab}>
            {tab === 'feed' ? (
              <Feed d={m.days} />
            ) : tab === 'vax' ? (
              <Vax m={m} />
            ) : tab === 'grow' ? (
              <Growing m={m} />
            ) : tab === 'tips' ? (
              <Tips d={m.days} />
            ) : (
              <Care c={care.find(c => c.k === tab)} />
            )}
          </div>
        ) : null}
      </section>
    </>
  );
}
