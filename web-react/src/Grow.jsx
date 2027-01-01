import { useState } from 'react';
import { useActions } from './actions.js';
import { withNeun } from './babyName.js';
import { growPlan, nowOf, monthText, feedStory } from './grow.js';

// "지금 지아는" 시트: 이맘때 이야기 · 곧 만날 모습 · 우리 아기의 처음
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
export function GrowNow({ m }) {
  const act = useActions(),
    [open, setOpen] = useState(null),
    [more, setMore] = useState(false);
  const now = nowOf(m.days),
    fs = feedStory(m.days),
    p = growPlan(m.days, m.done),
    rowP = { m, open, setOpen };
  return (
    <>
      <div className="sheet-h">
        <h3>🌱 이맘때 {withNeun(m.name)}</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <p className="gn-age">{m.age}</p>
      {now.length ? (
        <section className="gn-sec">
          <h4>이맘때는</h4>
          {now.map(x => (
            <div className="gn-now" key={x.h}>
              <b>{x.h}</b>
              <p>{x.s}</p>
              <small>출처: {x.src}</small>
            </div>
          ))}
        </section>
      ) : null}
      {fs ? (
        <section className="gn-sec" id="gnFeed">
          <h4>
            🍼 먹는 양은 이렇게 늘어요 <small>분유 기준, 한 번에</small>
          </h4>
          <ul>
            {fs.rows.map(r => (
              <li key={r.w} className={'gn-ml' + (r.on ? ' on' : '')}>
                <span>{r.w}</span>
                <b>{r.ml}</b>
                <small>{r.often}</small>
              </li>
            ))}
          </ul>
          {fs.parts.map(x => (
            <div className="gn-now gn-sig" key={x.t}>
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
          ))}
          <small className="gn-src">출처: {fs.src}</small>
        </section>
      ) : null}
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
      <p className="muted gn-note">
        아기마다 속도가 달라요. 걱정되는 점이 있거나 하던 것을 안 하게 되면 소아청소년과에 물어보세요.
        <br />
        먹는 양은 건강하게 태어난 아기의 일반 정보예요. 우리 아기에게 맞는 양은 소아청소년과와 상의하세요.
        <br />
        ‘곧 만날 모습’ 출처: 미국 질병통제예방센터(CDC)
      </p>
    </>
  );
}
