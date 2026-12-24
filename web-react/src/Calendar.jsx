import { useState, useEffect, useRef, Fragment } from 'react';
import { useActions } from './actions.js';
import { VisPicker, Foot, Fold, visTag, withVis } from './Forms.jsx';
import { Avatar } from './Feed.jsx';

// 캘린더 탭 전체: 캘린더 / 할일 / 건강기록 화면 + 일정·할일·건강기록 바텀시트들.
// 데이터 계산(날짜·접종 시기·권한)은 앱이 모델로 넘겨주고, 화면·누르기·밀기·길게 누르기는 여기서.

// 공개범위 처음 값: '엄마·아빠만'·'나만'이면 쪽은 없음 (기존 readVis와 같게)
const vis0 = v => ({ max_chon: v.max, vis_side: v.max === 0 || v.max === -1 ? null : v.side || null });
const Badge = ({ b }) => (b ? <span className={'vbadge ' + b.cls}>{b.text}</span> : null);
const VIEWS = [
  ['cal', '📅 캘린더'],
  ['todo', '📋 할일'],
  ['health', '🏥 건강기록'],
];
const ORDER = ['cal', 'todo', 'health'];

/* ----- 일정 한 줄 (선택한 날·다가오는 일정 공용) ----- */
function Item({ x, hl }) {
  if (x.type === 'ms')
    return (
      <div className="evr ms">
        <span className="ei">{x.i}</span>
        <div>
          <b>{x.text}</b>
        </div>
      </div>
    );
  if (x.type === 'vx')
    return (
      <div className="evr vx" data-vx={x.key}>
        <span className="ei">{x.ic}</span>
        <div>
          <b>{x.t}</b>
          <small>권장 · {x.note}</small>
        </div>
        <button className="ghost sm" data-vxadd={x.key}>
          일정 추가
        </button>
      </div>
    );
  return (
    <div className={'evr' + (x.done ? ' done' : '')} data-ev={x.id} ref={hl ? hl.ref : undefined} style={hl ? hl.style : undefined}>
      <span className="ei" style={{ background: x.bg }}>
        {x.i}
      </span>
      <div>
        <b>{x.title}</b>
        <small>
          {x.pre}
          {x.badge ? (
            <>
              {' '}
              · <Badge b={x.badge} />
            </>
          ) : null}
          {x.post}
        </small>
      </div>
      {x.done ? <span className="st done">완료</span> : null}
    </div>
  );
}

/* ----- 할 일 체크박스: 누르면 바로 바꾸고, 실패하면 되돌림 ----- */
function TodoCheck({ t, cls, pend, setPend }) {
  const act = useActions();
  const p = pend[t.id];
  return (
    <input
      type="checkbox"
      className={cls}
      data-td={t.id}
      checked={p ? p.v : t.done}
      disabled={!!p}
      onChange={async e => {
        const v = e.target.checked;
        setPend(s => ({ ...s, [t.id]: { v } }));
        const ok = await act.todoDone(t.id, v);
        if (!ok)
          setPend(s => {
            const n = { ...s };
            delete n[t.id];
            return n;
          });
      }}
    />
  );
}

/* ----- 접종·검진 상자 ----- */
function VaxBox({ v }) {
  const [all, setAll] = useState(false);
  if (v.noBirth)
    return (
      <>
        <h3>💉 예방접종 · 건강검진</h3>
        <p className="muted">
          {v.due
            ? `출산 예정일: ${v.due}. 태어난 뒤 생년월일을 넣으면 접종·검진 날짜를 알려드려요.`
            : '설정에서 아기 생일을 넣으면 개월수에 맞춰 알려드려요.'}
        </p>
      </>
    );
  const BADGE = { done: ['done', '완료'], plan: ['plan', '예정'], now: ['now', '지금'], miss: ['past', '지남'] };
  const row = (r, i) => (
    <div key={r.key + ':' + i} className={'vxr ' + r.grp} {...(r.evId ? { 'data-ev': r.evId } : { 'data-vx': r.key })}>
      <span className="vx-ic">{r.ic}</span>
      <div>
        <b>{r.t}</b>
        <small>
          {r.note} · {r.when}
        </small>
        {r.info ? <em className="vx-info">{r.info}</em> : null}
      </div>
      {BADGE[r.grp] ? <span className={'st ' + BADGE[r.grp][0]}>{BADGE[r.grp][1]}</span> : null}
      {r.evId ? null : (
        <button className="ghost sm" data-vxadd={r.key}>
          일정 추가
        </button>
      )}
    </div>
  );
  const g = k => v.rows.filter(r => r.grp === k);
  const now = [...g('now'), ...g('plan').filter(r => r.planSoon)],
    soon = g('soon'),
    miss = g('miss'),
    done = g('done');
  const sec = (title, list, cls = '') =>
    list.length ? (
      <div className={'vx-sec' + (cls ? ' ' + cls : '')}>
        <div className="vx-sh">
          {typeof title === 'string' ? title + ' ' : title}
          <small>{list.length}</small>
        </div>
        {list.map(row)}
      </div>
    ) : null;
  return (
    <>
      <h3>💉 예방접종 · 건강검진</h3>
      <div className="vx-age">
        {`👶 ${v.name} ${v.age.main}${v.age.small ? ' ' : ''}`}
        {v.age.small ? <small>{v.age.small}</small> : null}
      </div>
      {now.length ? (
        sec('지금 챙길 것', now, 'hot')
      ) : (
        <p className="muted" style={{ margin: '6px 0 10px' }}>
          지금 시기에 맞을 접종·검진은 없어요. 👍
        </p>
      )}
      {sec(
        <>
          곧 다가와요 <span className="muted">· 3개월 안</span>
        </>,
        soon,
      )}
      {miss.length ? (
        <>
          {sec('놓친 것 같아요', miss, 'miss')}
          <p className="muted vx-tip">
            이미 맞았다면 일정에 기록해 두세요. 늦었어도 처음부터 다시 맞지 않고 남은 차수만 이어서 맞으면 돼요. 소아청소년과와 상담하세요.
          </p>
        </>
      ) : null}
      <button type="button" className="ghost sm vx-all" id="vxAllBtn" onClick={() => setAll(a => !a)}>
        {all ? (
          '전체 일정 접기 ▴'
        ) : (
          <>
            전체 일정 보기 ▾{' '}
            <small className="muted">
              완료 {done.length} · 전체 {v.rows.length}
            </small>
          </>
        )}
      </button>
      {all ? <div className="vx-sec">{v.rows.map(row)}</div> : null}
      <p className="muted" style={{ margin: '10px 0 0', lineHeight: 1.5, fontSize: 'calc(11.5px*var(--fz,1))' }}>
        질병관리청 2026 표준예방접종일정·국민건강보험공단 영유아 건강검진 기준 참고용이에요. 국가예방접종과 영유아검진은 무료예요. 정확한 날짜는
        소아청소년과와{' '}
        <a href="https://nip.kdca.go.kr" target="_blank" rel="noopener" style={{ color: 'var(--accent2)' }}>
          예방접종도우미
        </a>
        에서 확인하세요.
      </p>
    </>
  );
}

/* ----- 건강기록 카드: 누르면 서류, 왼쪽으로 밀거나 길게 누르면 편집 ----- */
function HrCard({ e }) {
  const act = useActions();
  const st = useRef({ t: null, x0: null, y0: 0, sw: false }).current;
  const edit = () => act.healthEdit(e.t, e.id);
  const h = e.canHold
    ? {
        onPointerDown: () => {
          st.t = setTimeout(() => {
            st.t = 'done';
            edit();
          }, 550);
        },
        onPointerUp: () => {
          if (st.t && st.t !== 'done') clearTimeout(st.t);
        },
        onPointerLeave: () => {
          if (st.t && st.t !== 'done') clearTimeout(st.t);
        },
        onPointerCancel: () => {
          if (st.t && st.t !== 'done') clearTimeout(st.t);
        },
        onPointerMove: ev => {
          if (Math.abs(ev.movementY) < 4) return;
          if (st.t && st.t !== 'done') clearTimeout(st.t);
        },
        onTouchStart: ev => {
          st.x0 = ev.touches[0].clientX;
          st.y0 = ev.touches[0].clientY;
        },
        onTouchEnd: ev => {
          if (st.x0 == null) return;
          const t = ev.changedTouches[0],
            dx = t.clientX - st.x0,
            dy = Math.abs(t.clientY - st.y0);
          st.x0 = null;
          if (dx < -60 && dy < 40) {
            st.sw = true;
            setTimeout(() => {
              st.sw = false;
            }, 400);
            edit();
          }
        },
        onClickCapture: ev => {
          if (st.sw || st.t === 'done') {
            ev.stopPropagation();
            ev.preventDefault();
            if (st.t === 'done') st.t = null;
          }
        },
        onContextMenu: ev => ev.preventDefault(),
      }
    : {};
  return (
    <div className={'hr-card' + (e.t === 'ev' ? ' hr-ev' : '')} {...(e.t === 'ev' ? { 'data-ev': e.id } : { 'data-id': e.id })}>
      <button type="button" className="hr-open" {...h} onClick={() => act.healthOpen(e.t, e.id)}>
        <span className="hr-ic">{e.i}</span>
        <span className="hr-tx">
          <b>{e.title}</b>
          <small>{e.sub}</small>
          {e.memo ? <em>{e.memo}</em> : null}
        </span>
        <span className="hr-go">{e.clip ? '📎' : ''}›</span>
      </button>
    </div>
  );
}

export function CalTab({ m }) {
  const act = useActions();
  const [pend, setPend] = useState({});
  useEffect(() => {
    setPend({});
  }, [m.rev]);
  const first = useRef(null);
  // 좌우로 밀어 캘린더 ↔ 할일 ↔ 건강기록
  const view = useRef(m.view);
  view.current = m.view;
  useEffect(() => {
    const el = first.current && first.current.closest('#p-cal');
    if (!el) return;
    let x0 = null,
      y0 = null,
      ok = false;
    const ts = e => {
      if (e.touches.length !== 1) {
        x0 = null;
        return;
      }
      ok = !e.target.closest('.hr-card,input,textarea,select,video,.seg-scroll');
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    };
    const te = e => {
      if (x0 == null || !ok) {
        x0 = null;
        return;
      }
      const t = e.changedTouches[0],
        dx = t.clientX - x0,
        dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) {
        const i = ORDER.indexOf(view.current || 'cal'),
          j = i + (dx < 0 ? 1 : -1);
        if (j >= 0 && j < ORDER.length) act.setView(ORDER[j], true);
      }
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchend', te, { passive: true });
    return () => {
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchend', te);
    };
  }, []);
  // 알림으로 들어온 일정 강조 (선택한 날에 있으면 거기, 없으면 다가오는 일정에서)
  const [hl, setHl] = useState(null); // { id, where, on }
  const hlRef = useRef(null);
  useEffect(() => {
    if (!m.hl) return;
    const where =
      m.cal && m.cal.day.items.some(x => x.type === 'ev' && String(x.id) === String(m.hl.id))
        ? 'day'
        : m.cal && m.cal.upcoming.some(u => u.item.type === 'ev' && String(u.item.id) === String(m.hl.id))
          ? 'up'
          : null;
    if (!where) return;
    const t1 = setTimeout(() => {
      setHl({ id: String(m.hl.id), where, on: true });
      requestAnimationFrame(() => hlRef.current && hlRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }, 150);
    const t2 = setTimeout(() => setHl(h => h && { ...h, on: false }), 1950);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [m.hl && m.hl.n]);
  const hlFor = (x, where) =>
    hl && x.type === 'ev' && String(x.id) === hl.id && hl.where === where
      ? { ref: hlRef, style: hl.on ? { transition: 'box-shadow .3s', boxShadow: '0 0 0 3px var(--accent2)' } : { transition: 'box-shadow .3s' } }
      : null;

  // 탭 안 아무 곳 누르기: 일정 추가 버튼 / 할 일 행 / 일정 행 → 상세
  const onPaneClick = e => {
    const add = e.target.closest('[data-vxadd]');
    if (add) return act.addVx(add.dataset.vxadd);
    if (e.target.closest('input,button')) return;
    const td = e.target.closest('.todo[data-td]');
    if (td) return act.detail(td.dataset.td);
    const r = e.target.closest('[data-ev]');
    if (r && !r.closest('.hr-card')) act.detail(r.dataset.ev);
  };
  const c = m.cal,
    calHidden = m.view !== 'cal';
  const todoRow = (t, done) => (
    <div key={t.id} className={'todo' + (done ? ' done' : '')} data-td={t.id}>
      <TodoCheck t={{ ...t, done }} cls={done ? 'tdck-done' : 'tdck'} pend={pend} setPend={setPend} />
      {done ? (
        <span className="ttx">
          <b style={{ textDecoration: 'line-through', opacity: 0.55 }}>{t.title}</b>
        </span>
      ) : (
        <span className="ttx">
          <b>{t.title}</b>
          {t.memo ? <small className="td-memo">{t.memo}</small> : null}
          {t.badge ? (
            <small className="vis">
              <Badge b={t.badge} />
            </small>
          ) : null}
        </span>
      )}
      {done ? (
        t.canDel ? (
          <button className="td-del" data-tddel={t.id} onClick={() => act.todoDel(t.id)}>
            🗑
          </button>
        ) : null
      ) : (
        <span className="td-edit" aria-hidden="true">
          ›
        </span>
      )}
    </div>
  );
  return (
    <div style={{ display: 'contents' }} onClick={onPaneClick}>
      <div className="seg calviewseg" id="calView" ref={first}>
        {VIEWS.map(([v, t]) => (
          <button key={v} type="button" data-v={v} className={v === m.view ? 'on' : undefined} onClick={() => act.setView(v)}>
            {t}
          </button>
        ))}
      </div>
      <div className={'cal2-h' + (calHidden ? ' hidden' : '')} id="cmHead">
        <button id="cmPrev" onClick={() => act.month(-1)}>
          ‹
        </button>
        <b id="cmLabel">{c ? c.label : ''}</b>
        <button id="cmNext" onClick={() => act.month(1)}>
          ›
        </button>
        <button className="ghost" id="cmToday" onClick={() => act.today()}>
          오늘
        </button>
      </div>
      <div className={'cal2' + (calHidden ? ' hidden' : '')} id="cmGrid">
        {c ? (
          <>
            {c.wd.map((w, i) => (
              <div key={'w' + i} className={'cw' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '')}>
                {w}
              </div>
            ))}
            {Array.from({ length: c.blanks }, (_, i) => (
              <div key={'b' + i} className="cd blank" />
            ))}
            {c.cells.map(d => (
              <button
                key={d.k}
                className={['cd', d.today && 'today', d.sel && 'sel', d.dow === 0 ? 'sun' : d.dow === 6 ? 'sat' : ''].filter(Boolean).join(' ')}
                data-k={d.k}
                onClick={() => act.select(d.k)}
              >
                <span className="n">{d.d}</span>
                {d.ms ? <span className="ms">{d.ms}</span> : null}
                <span className="dots">
                  {d.dots.map((x, i) =>
                    x.vx ? <i key={i} className="vx" /> : <i key={i} style={{ background: x.c, ...(x.faded ? { opacity: 0.35 } : {}) }} />,
                  )}
                </span>
              </button>
            ))}
          </>
        ) : null}
      </div>
      <div className={'box cm-day' + (calHidden ? ' hidden' : '')} id="cmDay">
        {c
          ? (() => {
              const d = c.day;
              const evs = d.items.length ? (
                d.items.map((x, i) => <Item key={i} x={x} hl={hlFor(x, 'day')} />)
              ) : (
                <p className="muted" style={{ padding: '6px 2px' }}>
                  이 날은 일정이 없어요.
                </p>
              );
              const todos = d.todos.length ? (
                <div className="todos">
                  <div className="todos-h">
                    📋 할 일 <small>{d.todos.length}</small>
                  </div>
                  {d.todos.map(t => todoRow(t, false))}
                </div>
              ) : null;
              return (
                <>
                  <div className="cm-dh">
                    <b>{d.date}</b>
                    {d.age ? <small>{d.age}</small> : null}
                    <span className="cm-adds">
                      <button className="cm-add" id="cmTodo" onClick={() => act.addTodo()}>
                        ＋ 할일
                      </button>
                      <button className="cm-add" id="cmAdd" onClick={() => act.addEvent(d.k)}>
                        ＋ 일정
                      </button>
                    </span>
                  </div>
                  {d.items.length ? (
                    <>
                      {evs}
                      {todos}
                    </>
                  ) : (
                    <>
                      {todos}
                      {evs}
                    </>
                  )}
                  {d.done.length ? (
                    <details className="done-todos">
                      <summary>✓ 완료한 할 일 {d.done.length}개</summary>
                      {d.done.map(t => todoRow(t, true))}
                    </details>
                  ) : null}
                </>
              );
            })()
          : null}
      </div>
      <div className={'box cm-day' + (m.view === 'todo' ? '' : ' hidden')} id="cmTodoView">
        {m.todo ? (
          <>
            <div className="cm-dh">
              <b>📋 할 일 목록</b>
              <span className="cm-adds">
                <button className="cm-add" id="tvAdd" onClick={() => act.addTodo()}>
                  ＋ 할일
                </button>
              </span>
            </div>
            {m.todo.open.length ? (
              <div className="todos" style={{ marginBottom: 10 }}>
                <div className="todos-h">
                  진행 중 <small>{m.todo.open.length}</small>
                </div>
                {m.todo.open.map(t => (
                  <TvRow key={t.id} t={t} pend={pend} setPend={setPend} />
                ))}
              </div>
            ) : (
              <p className="muted" style={{ padding: '6px 2px' }}>
                진행 중인 할 일이 없어요.
              </p>
            )}
            {m.todo.done.length ? (
              <div className="todos">
                <div className="todos-h">
                  완료 <small>{m.todo.done.length}</small>
                </div>
                {m.todo.done.map(t => (
                  <TvRow key={t.id} t={t} pend={pend} setPend={setPend} />
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
      <div className={'box cm-day' + (m.view === 'health' ? '' : ' hidden')} id="cmHealth">
        {m.health ? (
          m.health.loading ? (
            <p className="muted" style={{ padding: '20px 2px' }}>
              불러오는 중…
            </p>
          ) : (
            <>
              <div className="hr-h">
                <b>🏥 건강기록</b>
                {m.health.canAdd ? (
                  <button type="button" className="hr-add" id="hrAdd" onClick={() => act.healthAdd()}>
                    ＋ 기록 추가
                  </button>
                ) : null}
              </div>
              <p className="muted" style={{ fontSize: 'calc(12.5px*var(--fz,1))', margin: '-4px 0 12px' }}>
                캘린더의 병원·접종·검진 일정이 자동으로 여기 나타나요. 탭하면 서류를 보고, 왼쪽으로 밀거나 길게 누르면 편집해요.
              </p>
              {m.health.entries.length ? (
                m.health.entries.map(e => <HrCard key={e.t + e.id} e={e} />)
              ) : (
                <div className="empty" style={{ padding: '30px 10px' }}>
                  <div className="big">🗂️</div>아직 건강기록이 없어요.
                  <br />
                  <small className="muted">캘린더에 병원·접종 일정을 넣거나 위 버튼으로 등록해 보세요.</small>
                </div>
              )}
            </>
          )
        ) : null}
      </div>
      <div className={'box' + (calHidden ? ' hidden' : '')} id="cmUpcoming">
        {c ? (
          <>
            <h3>
              📅 다가오는 일정 <small className="muted">60일</small>
            </h3>
            {c.upcoming.length ? (
              c.upcoming.map((u, i) => (
                <Fragment key={i}>
                  <div className="up-d">{u.label}</div>
                  <Item x={u.item} hl={hlFor(u.item, 'up')} />
                </Fragment>
              ))
            ) : (
              <p className="muted">60일 안에 일정이 없어요.</p>
            )}
          </>
        ) : null}
      </div>
      <div className={'box' + (calHidden ? ' hidden' : '')} id="cmVax">
        {c ? <VaxBox v={c.vax} /> : null}
      </div>
    </div>
  );
}

function TvRow({ t, pend, setPend }) {
  return (
    <div className={'todo' + (t.done ? ' done' : '')} data-td={t.id}>
      <TodoCheck t={t} cls={t.done ? 'tvck-done' : 'tvck'} pend={pend} setPend={setPend} />
      <span className="ttx">
        <b style={t.done ? { textDecoration: 'line-through', opacity: 0.55 } : undefined}>{t.title}</b>
        <small>
          {t.sub}
          {t.badge ? (
            <>
              {' '}
              · <Badge b={t.badge} />
            </>
          ) : null}
        </small>
        {t.memo ? <small className="td-memo">{t.memo}</small> : null}
      </span>
      <span className="td-edit" aria-hidden="true">
        ›
      </span>
    </div>
  );
}

/* ===== 바텀시트들 ===== */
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

/* ----- 할 일 추가·수정 ----- */
export function TodoForm({ m }) {
  const act = useActions();
  const [title, setTitle] = useState(m.title || ''),
    [memo, setMemo] = useState(m.memo || '');
  const [vis, setVis] = useState(() => vis0(m.vis));
  const [err, setErr] = useState('');
  return (
    <>
      <Head>{m.editing ? '할 일 수정' : '할 일 추가'}</Head>
      <label>할 일</label>
      <input id="tdT" maxLength={60} value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 예방접종 예약, 기저귀 주문" />
      <label>메모 (선택)</label>
      <textarea id="tdM" maxLength={500} placeholder="자세한 내용" value={memo} onChange={e => setMemo(e.target.value)} />
      <label>공개 범위</label>
      <VisPicker id="td" env={m.visEnv} max={m.vis.max} side={m.vis.side} opt={{ self: true }} onChange={setVis} />
      <Fold id="tdWho" text={act.who(vis.max_chon, vis.vis_side)} />
      {m.editing ? (
        <button className="ghost danger" id="tdDel" style={{ width: '100%', marginTop: 14 }} onClick={() => act.del()}>
          삭제
        </button>
      ) : null}
      <Foot errId="tdErr" err={err}>
        {' '}
        <button
          className="primary"
          id="tdSave"
          onClick={async () => {
            const t = title.trim();
            if (!t) {
              setErr('할 일을 입력해주세요');
              return;
            }
            const e = await act.save({ title: t, memo: memo.trim() || null, vis_chon: vis.max_chon, vis_side: vis.vis_side });
            if (e) setErr(e);
          }}
        >
          {withVis(m.editing ? '수정 완료' : '추가', visTag(m.visEnv, vis))}
        </button>
      </Foot>
    </>
  );
}

/* ----- 서류 묶음 (사진·PDF): 누르면 크게 보기/열기, ✕로 삭제 ----- */
function DocGrid({ files, canDel, onDel, id, style }) {
  const act = useActions();
  const [urls, setUrls] = useState({});
  useEffect(() => {
    let dead = false;
    files.forEach((f, i) => {
      if (f.type === 'pdf') return;
      act.sign(f.path).then(u => {
        if (!dead && u) setUrls(s => ({ ...s, [f.path]: u }));
      });
    });
    return () => {
      dead = true;
    };
  }, [files.map(f => f.path).join('|')]);
  return (
    <div className="hd-grid" id={id} style={style}>
      {files.map((f, i) => {
        const x =
          canDel && canDel(i) ? (
            <span className="hd-x" data-hx={i} role="button" aria-label="삭제">
              ✕
            </span>
          ) : null;
        const click = e => {
          if (e.target.closest('[data-hx]')) {
            e.stopPropagation();
            return onDel && onDel(i);
          }
          act.openDoc(files, i, urls);
        };
        return f.type === 'pdf' ? (
          <button key={f.path + i} type="button" className="hd-it pdf" data-hi={i} onClick={click}>
            <span>📄</span>
            <small>{f.name || 'PDF'}</small>
            {x}
          </button>
        ) : (
          <button key={f.path + i} type="button" className={'hd-it img' + (urls[f.path] ? '' : ' shim')} data-hi={i} onClick={click}>
            <img alt="" data-p={f.path} src={urls[f.path] || undefined} />
            {x}
          </button>
        );
      })}
    </div>
  );
}

/* ----- 일정·할일 상세 ----- */
export function EventDetail({ m }) {
  const act = useActions();
  const [docs, setDocs] = useState(null); // [{ path, name, type, canDel }] — 불러오기 전 null
  useEffect(() => {
    if (!m.hasDocs) return;
    let dead = false;
    act.loadDocs().then(d => {
      if (!dead && d) setDocs(d);
    });
    return () => {
      dead = true;
    };
  }, []);
  const canDelAt = i => !!docs && !!docs[i] && docs[i].canDel;
  const anyDel = !!docs && docs.some(d => d.canDel);
  return (
    <>
      <Head>{`${m.icon} ${m.kindName}`}</Head>
      <div className="evd" style={{ '--ec': m.color }}>
        <div className={'evd-title' + (m.done ? ' done' : '')}>{m.title}</div>
        <div className="evd-rows">
          {m.rows.map((r, i) => (
            <div key={i} className="evd-row">
              <span className="evd-ic">{r.ic}</span>
              <span className="evd-l">{r.l}</span>
              <span className="evd-v">{r.v}</span>
            </div>
          ))}
        </div>
      </div>
      {m.hasDocs ? (
        <>
          {docs && !docs.length ? (
            <div className="hd-grid" id="evdFiles" style={{ marginTop: 12, display: 'none' }} />
          ) : (
            <DocGrid
              id="evdFiles"
              style={{ marginTop: 12 }}
              files={docs || []}
              canDel={canDelAt}
              onDel={
                anyDel
                  ? async i => {
                      const ok = await act.delDoc(docs[i]);
                      if (ok) setDocs(d => d.filter((_, j) => j !== i));
                    }
                  : null
              }
            />
          )}
          <button type="button" className="ghost" id="evdAddDoc" style={{ width: '100%', marginTop: 12 }} onClick={() => act.addDoc()}>
            ＋ 사진·PDF 추가
          </button>
        </>
      ) : null}
      <div className="row" style={{ marginTop: 14, gap: 8 }}>
        {m.canEdit ? (
          <button className="ghost" id="evdEdit" style={{ flex: '0 0 32%' }} onClick={() => act.edit()}>
            ✏️ 수정
          </button>
        ) : null}
        <button className="primary" id="evdDone" style={{ flex: 1 }} onClick={() => act.toggleDone()}>
          {m.doneLabel}
        </button>
      </div>
      {m.canEdit ? (
        <button className="ghost" id="evdDel" style={{ width: '100%', marginTop: 8, color: 'var(--danger)' }} onClick={() => act.del()}>
          🗑 삭제
        </button>
      ) : null}
    </>
  );
}

/* ----- 일정 추가·수정 (수정 권한 없으면 보기만) ----- */
export function EventForm({ m }) {
  if (m.ro)
    return (
      <>
        <Head>{`${m.icon} ${m.title}`}</Head>
        <p>{m.when}</p>
        {m.memo ? (
          <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>
            {m.memo}
          </p>
        ) : null}
        <p className="muted">{m.owner}님이 등록한 일정이에요. 수정은 등록한 사람과 엄마·아빠만 할 수 있어요.</p>
      </>
    );
  return <EventFormEdit m={m} />;
}
function EventFormEdit({ m }) {
  const act = useActions();
  const [f, setF] = useState({
    title: m.title,
    kind: m.kind,
    day: m.day,
    time: m.time,
    allDay: m.allDay,
    remind: m.remind0,
    scope: m.scope,
    picked: m.picked,
    memo: m.memo,
    done: !!m.done,
  });
  const set = o => setF(s => ({ ...s, ...o }));
  const [vis, setVis] = useState(() => vis0(m.vis));
  const [err, setErr] = useState('');
  const sc = act.readScope(f.scope, f.picked);
  return (
    <>
      <Head>{m.editing ? '일정 수정' : '일정 추가'}</Head>
      <label>제목</label>
      <input id="evT" maxLength={60} value={f.title} onChange={e => set({ title: e.target.value })} placeholder="예: 소아과 진료, 외할머니 방문" />
      <label>종류</label>
      <div className="chips" id="evK">
        {m.kinds.map(k => (
          <button
            key={k.k}
            type="button"
            data-v={k.k}
            className={k.k === f.kind ? 'on' : undefined}
            onClick={() => set({ kind: k.k })}
          >{`${k.i} ${k.n}`}</button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 4 }}>
        <div>
          <label>날짜</label>
          <input id="evD" type="date" value={f.day} onChange={e => set({ day: e.target.value })} />
        </div>
        <div id="evTimeBox" className={f.allDay ? 'hidden' : undefined}>
          <label>시간</label>
          <input id="evTm" type="time" value={f.time} onChange={e => set({ time: e.target.value })} />
        </div>
      </div>
      <label className="nrow" style={{ padding: '10px 0 0' }}>
        <span className="ntx">
          <b style={{ fontSize: 'calc(14px*var(--fz,1))' }}>종일</b>
        </span>
        <input type="checkbox" className="sw" id="evAll" checked={f.allDay} onChange={e => set({ allDay: e.target.checked })} />
      </label>
      <label>누가 볼 수 있나요?</label>
      <VisPicker id="ev" env={m.visEnv} max={m.vis.max} side={m.vis.side} opt={{ self: true }} onChange={setVis} />
      <Fold id="evVisWho" text={act.visWho(vis.max_chon, vis.vis_side)} />
      <label>알림</label>
      <select id="evR" value={f.remind} onChange={e => set({ remind: e.target.value })}>
        {m.reminds.map(([mm, t]) => (
          <option key={String(mm)} value={mm ?? ''}>
            {t}
          </option>
        ))}
      </select>
      <Fold id="evRHint" text={act.hint(f.remind, f.allDay, sc)} />
      <div className={f.remind === '' || f.remind == null ? 'hidden' : undefined}>
        <label>알림 받을 사람</label>
        <select id="evS" value={f.scope} onChange={e => set({ scope: e.target.value })}>
          {m.scopes.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
        <div id="evPeople" className={'picks' + (f.scope === 'people' ? '' : ' hidden')} style={{ marginTop: 8, maxHeight: '30dvh' }}>
          {m.people.map(p => (
            <label key={p.phone} className="pick">
              <input
                type="checkbox"
                value={p.phone}
                checked={f.picked.includes(p.phone)}
                onChange={e => set({ picked: e.target.checked ? [...f.picked, p.phone] : f.picked.filter(x => x !== p.phone) })}
              />
              <Avatar uid={p.uid} url={p.url} name={p.avName} cls="av-m" />
              <span>
                <b>
                  {p.name}
                  {p.me ? ' (나)' : ''}
                </b>
                <small>{p.chon}</small>
              </span>
              <i className="ck" />
            </label>
          ))}
        </div>
      </div>
      <label>메모</label>
      <textarea id="evM" maxLength={500} placeholder="병원 이름, 준비물 등" value={f.memo} onChange={e => set({ memo: e.target.value })} />
      {m.editing ? (
        <label className="nrow" style={{ padding: '10px 0 0' }}>
          <span className="ntx">
            <b style={{ fontSize: 'calc(14px*var(--fz,1))' }}>완료</b>
            <small>접종·진료를 마쳤으면 켜주세요</small>
          </span>
          <input type="checkbox" className="sw" id="evDone" checked={f.done} onChange={e => set({ done: e.target.checked })} />
        </label>
      ) : null}
      {m.editing ? (
        <button className="ghost danger" id="evDel" style={{ width: '100%', marginTop: 14 }} onClick={() => act.del()}>
          일정 삭제
        </button>
      ) : null}
      <Foot errId="evErr" err={err}>
        {' '}
        <button
          className="primary"
          id="evSave"
          onClick={async () => {
            const title = f.title.trim();
            if (!title) {
              setErr('제목을 입력해주세요');
              return;
            }
            if (sc.notify_scope === 'people' && !sc.notify_phones.length) {
              setErr('알림 받을 사람을 한 명 이상 골라주세요');
              return;
            }
            const e = await act.save({
              title,
              kind: f.kind,
              day: f.day,
              time: f.time,
              allDay: f.allDay,
              remind: f.remind,
              scope: sc,
              vis_chon: vis.max_chon,
              vis_side: vis.vis_side,
              memo: f.memo.trim() || null,
              done: f.done,
            });
            if (e) setErr(e);
          }}
        >
          {withVis(m.editing ? '수정 완료' : '저장', visTag(m.visEnv, vis))}
        </button>
      </Foot>
    </>
  );
}

/* ----- 건강기록 추가·수정 ----- */
export function HealthAdd({ m }) {
  const act = useActions();
  const [title, setTitle] = useState(m.title),
    [kind, setKind] = useState(m.kind),
    [date, setDate] = useState(m.date),
    [memo, setMemo] = useState(m.memo);
  const [existing, setExisting] = useState(m.files),
    [pend, setPend] = useState([]);
  const [vis, setVis] = useState(() => vis0(m.vis));
  const [busy, setBusy] = useState(null); // 버튼 글자 (저장 중…)
  const fileRef = useRef(null);
  const fl = [
    ...existing.map((f, i) => ({ f, rm: () => setExisting(a => a.filter((_, j) => j !== i)), a: { 'data-rmx': i } })),
    ...pend.map((f, i) => ({ f, rm: () => setPend(a => a.filter((_, j) => j !== i)), a: { 'data-rmp': i } })),
  ];
  return (
    <>
      <Head>{m.editing ? '건강기록 수정' : '건강기록 추가'}</Head>
      <label>제목</label>
      <input id="hrT" maxLength={60} value={title} onChange={e => setTitle(e.target.value)} placeholder="예: BCG 접종, 2차 영유아검진" />
      <label>종류</label>
      <div className="chips" id="hrK">
        {m.kinds.map(k => (
          <button
            key={k.k}
            type="button"
            data-v={k.k}
            className={k.k === kind ? 'on' : undefined}
            onClick={() => setKind(k.k)}
          >{`${k.i} ${k.n}`}</button>
        ))}
      </div>
      <label style={{ marginTop: 4 }}>날짜</label>
      <input id="hrD" type="date" value={date} onChange={e => setDate(e.target.value)} />
      <label>서류 (사진·PDF)</label>
      <div id="hrFiles" className="hr-files">
        {fl.length ? (
          fl.map((x, i) => (
            <div key={i} className="hr-f">
              <span>{`${x.f.type === 'pdf' ? '📄' : '🖼'} ${x.f.name || '파일'}`}</span>
              <button type="button" {...x.a} onClick={x.rm}>
                ✕
              </button>
            </div>
          ))
        ) : (
          <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', margin: 2 }}>
            첨부한 서류가 없어요.
          </p>
        )}
      </div>
      <button
        type="button"
        className="ghost"
        id="hrPick"
        style={{ width: '100%', marginTop: 6 }}
        onClick={() => fileRef.current && fileRef.current.click()}
      >
        ＋ 사진·PDF 추가
      </button>
      <input
        type="file"
        id="hrFile"
        accept="image/*,application/pdf"
        multiple
        hidden
        ref={fileRef}
        onChange={e => {
          const fs = [...e.target.files].map(f => ({ file: f, type: f.type === 'application/pdf' ? 'pdf' : 'image', name: f.name }));
          e.target.value = '';
          setPend(a => [...a, ...fs]);
        }}
      />
      <label>메모</label>
      <textarea id="hrM" maxLength={500} placeholder="병원·접종명·결과 등" value={memo} onChange={e => setMemo(e.target.value)} />
      <label>공개 범위</label>
      <VisPicker id="hr" env={m.visEnv} max={m.vis.max} side={m.vis.side} opt={{ self: true }} onChange={setVis} />
      <Foot>
        <button
          className="primary"
          id="hrSave"
          disabled={!!busy}
          onClick={async () => {
            const t = title.trim();
            if (!t) return act.toast('제목을 입력해주세요');
            setBusy('저장 중…');
            const ok = await act.save(
              { title: t, kind, date: date || null, memo: memo.trim() || null, vis_chon: vis.max_chon, vis_side: vis.vis_side, existing, pend },
              (i, n) => setBusy(i ? `서류 올리는 중… (${i}/${n})` : '저장 중…'),
            );
            if (!ok) setBusy(null);
          }}
        >
          {busy || withVis(m.editing ? '저장' : '등록', visTag(m.visEnv, vis))}
        </button>
      </Foot>
    </>
  );
}

/* ----- 건강기록 보기 (서류) ----- */
export function HealthDetail({ m }) {
  const act = useActions();
  return (
    <>
      <Head h3Style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{`${m.icon} ${m.title}`}</span>
        {m.canEdit ? (
          <button type="button" className="hd-edit" id="hdEdit" onClick={() => act.add()}>
            편집
          </button>
        ) : null}
      </Head>
      <p className="muted" style={{ fontSize: 'calc(13px*var(--fz,1))', margin: '-4px 0 12px' }}>
        {m.sub || ''}
      </p>
      {m.memo ? <div className="hd-memo">{m.memo}</div> : null}
      {m.files.length ? (
        <DocGrid id="hdGrid" files={m.files} />
      ) : (
        <div className="hd-grid" id="hdGrid">
          <p className="muted" style={{ fontSize: 'calc(13px*var(--fz,1))', gridColumn: '1/-1', textAlign: 'center', padding: '18px 0' }}>
            아직 첨부한 서류가 없어요.
          </p>
        </div>
      )}
      {m.canEdit ? (
        <button type="button" className="ghost" id="hdAdd" style={{ width: '100%', marginTop: 12 }} onClick={() => act.add()}>
          ＋ 사진·PDF 추가
        </button>
      ) : null}
    </>
  );
}
