import { useState, useEffect, useRef } from 'react';
import { useActions } from './actions.js';
import { useTopic } from './store.js';
import * as RD from './radio.js';

// 📻 라디오: 위에는 지금 나오는 방송과 큰 버튼, 아래에는 한 번 누르면 바로 나오는 방송들.
// 틀기·다시 잇기·목록 규칙은 radio.js, 여기는 그리기와 누르기만. 방송은 모두 앱 안에서만 나옴

const Bars = () => (
  <span className="rd-eq" aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);
const STATE = { load: '여는 중이에요…', on: '지금 나오고 있어요', pause: '잠깐 멈췄어요', fail: '지금은 안 나와요' };
const SLEEPS = [0, 15, 30, 60];
const ico = {
  play: <path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8c.6-.4.6-1.4 0-1.8L9.6 4.3C8.9 3.9 8 4.4 8 5.2z" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="2.5" />,
  prev: <path d="M7 5v14M19 6.2v11.6c0 .7-.8 1.1-1.4.7L9.5 13c-.6-.4-.6-1.4 0-1.8l8.1-5.7c.6-.4 1.4 0 1.4.7z" />,
  next: <path d="M17 5v14M5 6.2v11.6c0 .7.8 1.1 1.4.7l8.1-5.5c.6-.4.6-1.4 0-1.8L6.4 5.5C5.8 5.1 5 5.5 5 6.2z" />,
};
const I = ({ k, s = 24 }) => (
  <svg
    width={s}
    height={s}
    viewBox="0 0 24 24"
    fill="currentColor"
    stroke="currentColor"
    strokeWidth={k === 'prev' || k === 'next' ? 2 : 0}
    strokeLinecap="round"
    aria-hidden="true"
  >
    {ico[k]}
  </svg>
);
const live = s => s === 'on' || s === 'load';
// 지금 나오는 프로그램·곡: 화면에 보이는 방송만, 1분마다
function useNow(list) {
  const k = (list || []).map(s => s && s.url).join('|');
  useEffect(() => {
    if (!k) return;
    const go = () => {
      if (!document.hidden) RD.askNow(list);
    };
    go();
    const t = setInterval(go, 61000);
    return () => clearInterval(t);
  }, [k]);
}
const Sub = ({ s }) => {
  const n = RD.nowOf(s);
  return n ? (
    <span className="rd-n">
      {n.k === 's' ? '♪ ' : ''}
      {n.t}
    </span>
  ) : (
    s.desc || null
  );
};
/* ----- 소리 크기 ----- */
function Vol() {
  if (!RD.canVol()) return <p className="rd-volno">소리 크기는 휴대폰 옆 버튼으로 조절해 주세요.</p>;
  const v = Math.round(RD.R.vol * 100),
    set = x => RD.setVol(x / 100);
  return (
    <div className="rd-vol" id="rdVol">
      <button type="button" aria-label="소리 작게" onClick={() => set(Math.max(0, v - 10))}>
        🔈
      </button>
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        value={v}
        aria-label="소리 크기"
        style={{ '--v': v + '%' }}
        onChange={e => set(+e.target.value)}
      />
      <button type="button" aria-label="소리 크게" onClick={() => set(Math.min(100, v + 10))}>
        🔊
      </button>
    </div>
  );
}

/* ----- 위: 지금 나오는 방송 ----- */
function Now() {
  const r = RD.R,
    st = r.st || r.last,
    on = !!r.st,
    fav = st && RD.isFav(st.url),
    left = RD.leftMin(),
    many = r.list.length > 1,
    n = RD.nowOf(st);
  useNow(st ? [st] : []);
  return (
    <div className={'rd-now' + (on ? ' on' : '')} id="rdNow">
      <div className="rd-nt" aria-live="polite">
        <small id="rdState">
          {on ? (
            <>
              {r.s === 'on' ? <Bars /> : null}
              {STATE[r.s] || ''}
            </>
          ) : st ? (
            '마지막에 들은 방송'
          ) : (
            '무엇을 틀까요?'
          )}
        </small>
        <b id="rdName">{st ? st.name : '아래에서 하나 눌러 보세요'}</b>
        {st ? (
          <span id="rdNowT">
            {n ? (
              <>
                {n.k === 's' ? '♪ ' : ''}
                {n.t}
                {n.e ? <i> ~{n.e}까지</i> : null}
              </>
            ) : (
              st.desc
            )}
          </span>
        ) : null}
      </div>
      {st ? (
        <button
          type="button"
          className={'rd-heart' + (fav ? ' on' : '')}
          id="rdHeart"
          aria-pressed={!!fav}
          aria-label={fav ? '내 방송에서 빼기' : '내 방송에 담기'}
          onClick={() => RD.toggleFav(st)}
        >
          {fav ? '♥' : '♡'}
        </button>
      ) : null}
      {st ? (
        <div className="rd-ctl">
          <button type="button" className="rd-side" id="rdPrev" aria-label="앞 방송" disabled={!on || !many} onClick={() => RD.step(-1)}>
            <I k="prev" />
          </button>
          <button
            type="button"
            className={'rd-big' + (r.s === 'load' ? ' wait' : '')}
            id="rdPlay"
            aria-label={live(r.s) ? '끄기' : '틀기'}
            onClick={() => (live(r.s) ? RD.stop() : RD.resume())}
          >
            <I k={live(r.s) ? 'stop' : 'play'} s={34} />
          </button>
          <button type="button" className="rd-side" id="rdNext" aria-label="다음 방송" disabled={!on || !many} onClick={() => RD.step(1)}>
            <I k="next" />
          </button>
        </div>
      ) : null}
      {on ? <Vol /> : null}
      {on && r.s === 'fail' ? (
        <p className="rd-fail" id="rdFail">
          방송국 사정이거나 인터넷이 약해요. 가운데 버튼으로 다시 해 보거나 다른 방송을 틀어 주세요.
        </p>
      ) : null}
      {on ? (
        <div className="rd-sleep" id="rdSleep" role="group" aria-label="잠들기 타이머">
          <small>{left ? `😴 ${left}분 뒤에 꺼져요` : '😴 저절로 끄기'}</small>
          {SLEEPS.map(n => (
            <button
              key={n}
              type="button"
              data-min={n}
              aria-pressed={n ? !!left && RD.R.min === n : !left}
              className={(n ? left && RD.R.min === n : !left) ? 'on' : ''}
              onClick={() => RD.sleep(n)}
            >
              {n ? (n === 60 ? '1시간' : n + '분') : '안 함'}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
/* ----- 방송 버튼 ----- */
function Row({ s, list }) {
  const r = RD.R,
    me = r.st && r.st.url === s.url,
    fav = RD.isFav(s.url);
  return (
    <div className={'rd-row' + (me ? ' on' : '')}>
      <button
        type="button"
        className="rd-st"
        data-u={s.url}
        onClick={() => RD.toggle(s, list)}
        aria-label={(me && live(r.s) ? '끄기: ' : '틀기: ') + s.name}
      >
        <span className="rd-ic">{me && r.s === 'on' ? <Bars /> : me && r.s === 'load' ? <span className="rd-spin" /> : <I k="play" s={16} />}</span>
        <span className="rd-tx">
          <b>{s.name}</b>
          <small>
            <Sub s={s} />
          </small>
        </span>
      </button>
      <button
        type="button"
        className={'rd-fav' + (fav ? ' on' : '')}
        aria-pressed={fav}
        aria-label={fav ? '내 방송에서 빼기' : '내 방송에 담기'}
        onClick={() => RD.toggleFav(s)}
      >
        {fav ? '♥' : '♡'}
      </button>
    </div>
  );
}
function Rows({ l, first = 8, empty }) {
  const [all, setAll] = useState(false);
  useNow(l ? (all ? l : l.slice(0, first)) : []);
  if (!l) return <Msg>불러오는 중이에요…</Msg>;
  if (!l.length) return <Msg>{empty || '지금은 보여 드릴 방송이 없어요.'}</Msg>;
  return (
    <div className="rd-rows">
      {(all ? l : l.slice(0, first)).map(s => (
        <Row key={s.url} s={s} list={l} />
      ))}
      {!all && l.length > first ? (
        <button type="button" className="ghost rd-more" onClick={() => setAll(true)}>
          {l.length - first}개 더 보기
        </button>
      ) : null}
    </div>
  );
}
const Msg = ({ children }) => <p className="muted rd-msg">{children}</p>;
const Off = ({ again }) => (
  <Msg>
    목록을 불러오지 못했어요.
    <br />
    <button type="button" className="ghost rd-more" onClick={again}>
      다시 불러오기
    </button>
  </Msg>
);
function useLoad(fn, key) {
  // { l } 또는 { off }
  const [v, set] = useState({}),
    [n, go] = useState(0);
  useEffect(() => {
    let ok = true;
    set({});
    fn().then(
      l => ok && set({ l }),
      () => ok && set({ off: true }),
    );
    return () => {
      ok = false;
    };
  }, [key, n]);
  return [v, () => go(x => x + 1)];
}

/* ----- 아래: 고르는 곳 ----- */
function Moods() {
  const r = RD.R;
  useNow(RD.MOODS.map(m => m.l[0]));
  return (
    <>
      <div className="rd-moods" id="rdMoods">
        {RD.MOODS.map(m => {
          const me = r.st && m.l.some(s => s.url === r.st.url) && r.list.length === m.l.length;
          return (
            <button
              key={m.k}
              type="button"
              data-mood={m.k}
              className={me ? 'on' : ''}
              onClick={() => (me && live(r.s) ? RD.stop() : RD.play(m.l[0], m.l))}
            >
              <span className="em">{m.em}</span>
              <b>{m.t}</b>
              <small>{me ? (r.s === 'on' ? '나오는 중' : STATE[r.s] || '') : m.l.length > 1 ? `방송 ${m.l.length}개` : '바로 틀기'}</small>
            </button>
          );
        })}
      </div>
      <p className="muted rd-msg" style={{ paddingTop: 4 }}>
        누르면 바로 나와요. 넘기면 비슷한 방송이 나와요.
      </p>
    </>
  );
}
function Korea() {
  const [v, again] = useLoad(RD.koList, 'ko'),
    [a, setA] = useState('');
  if (v.off) return <Off again={again} />;
  if (!v.l) return <Rows />;
  const g = RD.koGroups(v.l),
    all = g.flatMap(x => x.l),
    al = a ? RD.areaList(v.l, a) : null;
  return (
    <>
      {g.map(x => (
        <Group key={x.name} x={x} all={all} />
      ))}
      <h4 className="rd-h">지역 방송</h4>
      <div className="rd-chips" id="rdAreas">
        {RD.AREAS.map(([k, t]) => (
          <button key={k} type="button" data-a={k} className={a === k ? 'on' : ''} onClick={() => setA(a === k ? '' : k)}>
            {t}
          </button>
        ))}
      </div>
      {al ? <Rows key={a} l={al} first={30} /> : null}
    </>
  );
}
function Group({ x, all }) {
  // 방송사 하나: 두 칸 격자. 많으면 앞의 6개만
  const [open, set] = useState(false),
    r = RD.R,
    l = open ? x.l : x.l.slice(0, 6);
  useNow(l);
  return (
    <>
      <h4 className="rd-h">
        {x.name}
        {x.l.length > 6 && !open ? (
          <button type="button" onClick={() => set(true)}>
            더 보기
          </button>
        ) : null}
      </h4>
      <div className="rd-grid" data-g={x.name}>
        {l.map(s => {
          const me = r.st && r.st.url === s.url;
          return (
            <button key={s.id} type="button" data-u={s.url} className={me ? 'on' : ''} onClick={() => RD.toggle(s, all)}>
              <b>{s.name}</b>
              <small>
                {me && r.s !== 'on' ? (
                  STATE[r.s]
                ) : (
                  <>
                    {me ? <Bars /> : null}
                    <Sub s={s} />
                  </>
                )}
              </small>
            </button>
          );
        })}
      </div>
    </>
  );
}
function Uk() {
  const [k] = useLoad(RD.koList, 'uk'),
    [v, again] = useLoad(() => RD.byCountry('GB'), 'GB'),
    b = k.l ? RD.bbcList(k.l) : [];
  return (
    <>
      {b.length ? <Group x={{ name: 'BBC', l: b }} all={b} /> : null}
      <h4 className="rd-h">영국의 다른 방송</h4>
      {v.off ? <Off again={again} /> : <Rows l={v.l} />}
    </>
  );
}
function Country({ cc }) {
  const [v, again] = useLoad(() => RD.byCountry(cc), cc);
  return v.off ? <Off again={again} /> : <Rows key={cc} l={v.l} />;
}
function World() {
  const [cc, set] = useState('JP');
  return (
    <>
      <div className="rd-chips" id="rdCc">
        {RD.COUNTRIES.map(([k, t]) => (
          <button key={k} type="button" data-cc={k} className={cc === k ? 'on' : ''} onClick={() => set(k)}>
            {t}
          </button>
        ))}
      </div>
      <Country cc={cc} />
    </>
  );
}
function Found({ q }) {
  const [k] = useLoad(RD.koList, 'find'),
    [v, again] = useLoad(() => RD.byName(q), q),
    ko = k.l ? RD.findKo(k.l, q).slice(0, 20) : [];
  const md = RD.MOODS.filter(m => RD.norm(m.t).includes(RD.norm(q)) || RD.norm(q).includes(RD.norm(m.t))).flatMap(m => m.l),
    l = [...ko, ...md, ...(v.l || [])].filter((s, i, a) => a.findIndex(x => x.url === s.url) === i);
  if (!l.length && v.off) return <Off again={again} />;
  if (!l.length && !v.l) return <Msg>찾는 중이에요…</Msg>;
  return (
    <>
      <h4 className="rd-h">'{q}' 찾은 방송</h4>
      <Rows key={q + l.length} l={l} first={12} empty="찾은 방송이 없어요. 다른 이름으로 찾아 보세요." />
    </>
  );
}
const TABS = [
  ['mood', '추천'],
  ['ko', '한국'],
  ['uk', '영국'],
  ['us', '미국'],
  ['world', '전 세계'],
  ['fav', '♥ 내 방송'],
];
export function Radio({ m }) {
  const act = useActions();
  useTopic('radio');
  const [tab, setTab] = useState(m.tab || 'mood'),
    [t, setT] = useState(''),
    [q, setQ] = useState(''),
    tm = useRef(0);
  const type = v => {
    setT(v);
    clearTimeout(tm.current);
    tm.current = setTimeout(() => setQ(v.trim().length > 1 ? v.trim() : ''), 500);
  };
  const favs = RD.favs();
  return (
    <>
      <div className="sheet-h">
        <h3 style={{ flex: 1 }}>📻 라디오</h3>
        <button data-close="" aria-label="닫기" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <div className="rd" id="rdBox">
        <Now />
        <div className="rd-find">
          <span aria-hidden="true">🔍</span>
          <input
            id="rdQ"
            type="search"
            value={t}
            placeholder="방송 찾기 (예: 쿨FM, 재즈, BBC)"
            enterKeyHint="search"
            onChange={e => type(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                clearTimeout(tm.current);
                setQ(t.trim());
                e.currentTarget.blur();
              }
            }}
          />
          {t ? (
            <button
              type="button"
              aria-label="지우기"
              onClick={() => {
                setT('');
                setQ('');
              }}
            >
              ✕
            </button>
          ) : null}
        </div>
        {q ? (
          <Found q={q} />
        ) : (
          <>
            <div className="rd-tabs" id="rdTabs" role="tablist">
              {TABS.map(([k, n]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  data-k={k}
                  aria-selected={tab === k}
                  className={tab === k ? 'on' : ''}
                  onClick={() => setTab(k)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div id="rdList" role="tabpanel">
              {tab === 'mood' ? (
                <Moods />
              ) : tab === 'ko' ? (
                <Korea />
              ) : tab === 'uk' ? (
                <Uk />
              ) : tab === 'us' ? (
                <Country cc="US" />
              ) : tab === 'world' ? (
                <World />
              ) : favs.length ? (
                <Rows l={favs} first={30} />
              ) : (
                <Msg>
                  아직 담은 방송이 없어요.
                  <br />
                  마음에 드는 방송 옆의 ♡를 누르면 여기에 모여요.
                </Msg>
              )}
            </div>
          </>
        )}
        <p className="muted rd-foot">실시간 방송이라 데이터를 써요. 1시간에 60MB쯤이에요. 와이파이에서 들으면 좋아요.</p>
      </div>
    </>
  );
}
/* ----- 창을 닫아도 보이는 작은 줄 ----- */
export function RadioBar() {
  const act = useActions();
  useTopic('radio');
  const r = RD.R,
    n = RD.nowOf(r.st);
  useNow(r.st ? [r.st] : []);
  if (!r.st) return null;
  const left = RD.leftMin();
  return (
    <div className="rd-bar" id="rdBar">
      <button type="button" className="rd-bt" aria-label="라디오 열기" onClick={() => act.open()}>
        {r.s === 'on' ? <Bars /> : <span className="rd-em">📻</span>}
        <span>
          <b>{r.st.name}</b>
          <small>{r.s === 'on' ? (n ? n.t : left ? `${left}분 뒤에 꺼져요` : r.st.desc || '라디오') : STATE[r.s]}</small>
        </span>
      </button>
      {r.s === 'pause' || r.s === 'fail' ? (
        <button type="button" aria-label="다시 틀기" id="rdBarPlay" onClick={() => RD.resume()}>
          <I k="play" s={20} />
        </button>
      ) : null}
      <button type="button" aria-label="라디오 끄기" id="rdBarStop" onClick={() => RD.stop()}>
        <I k="stop" s={20} />
      </button>
    </div>
  );
}
