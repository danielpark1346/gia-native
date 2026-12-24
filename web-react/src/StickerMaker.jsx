import { Foot } from './Forms.jsx';
import { useState, useEffect, useRef } from 'react';
import { useActions } from './actions.js';
import { STYLES, styleTip, SUGGEST, MAX_PHRASES, MAX_LEN, addPhrases, phraseKey } from './stickerai.js';

/* 우리 가족 이모티콘 만들기. 사진·스타일·표현 고르기 → 만드는 중/결과(같은 화면). 그리기는 본체(07c-sticker-make.js MK)가 하므로 창을 닫아도 이어짐 */
export function StickerGift() {
  // 가입 축하: 새 가족의 부모에게 한 번
  const act = useActions();
  return (
    <div className="npush">
      <div className="bell">🎁</div>
      <h3>가입을 축하합니다!</h3>
      <p>
        우리 가족 이모티콘 28개를 만들 수 있는
        <br />
        <b>이용권 1회</b>를 선물로 드렸어요.
      </p>
      <p className="muted">
        가족당 1회 · 어른 사진 3~5장이면 돼요
        <br />
        나중에 만들려면 채팅 → 이모티콘 → ＋
      </p>
      <button className="primary" id="sgGo" onClick={() => act.make()}>
        지금 만들기
      </button>
      <button className="muted" id="sgLater" style={{ marginTop: 12, padding: 8 }} onClick={() => act.close()}>
        나중에
      </button>
    </div>
  );
}
/* 누가 쓸지에 맞는 이용권: 나만·한 사람 선물 = me(3,000원) · 스페이스 = space(5,000원) */
const kindOf = t => (t.mode === 'me' || t.mode === 'to' ? 'me' : 'space');
const hasCr = (mk, k) => mk.free || mk.cr.space > 0 || (k === 'me' && mk.cr.me > 0);
const RANGE = [
    ['parents', '엄마·아빠만'],
    ['family', '가족·친척까지'],
    ['all', '친구까지'],
  ],
  rangeName = k => (RANGE.find(x => x[0] === k) || RANGE[2])[1];
const toName = t =>
  t.mode === 'me'
    ? '나만 쓰기'
    : t.mode === 'space'
      ? `${t.name}와 같이 쓰기 · ${rangeName(t.share)}`
      : t.mode === 'to'
        ? `🎁 ${t.name}님에게 선물`
        : `🎁 ${t.name} 스페이스에 선물`;
export function StickerMaker({ m }) {
  const act = useActions(),
    [, tick] = useState(0),
    [ch, setCh] = useState(false);
  useEffect(() => act.sub(() => tick(n => n + 1)), []);
  const mk = act.state(),
    on = t => {
      act.where(t);
      setCh(false);
    },
    change = () => setCh(true);
  const ask = ch || (!mk.job && !mk.busy && !mk.to),
    wait = mk.job && !mk.base;
  return (
    <>
      <div className="sheet-h">
        <h3>이모티콘 만들기</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      {wait ? (
        <Pick mk={mk} />
      ) : (
        <>
          {ask ? <Where m={m} mk={mk} on={on} back={ch ? () => setCh(false) : null} /> : null}
          {mk.job || mk.busy || mk.to ? (
            <div style={ask ? { display: 'none' } : null}>
              {/* 바꾸는 동안에도 고른 사진과 적은 말이 남게 숨겨만 둠 */}
              {mk.job ? (
                <Result mk={mk} change={change} />
              ) : (
                <>
                  {mk.to && !mk.busy ? <At to={mk.to} change={change} /> : null}
                  <Setup m={m} busy={mk.busy} mk={mk} />
                </>
              )}
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
function At({ to, change }) {
  return (
    <p className="mk-at" id="mkAt">
      <b>{toName(to)}</b>
      <button type="button" id="mkAtCh" onClick={change}>
        바꾸기
      </button>
    </p>
  );
}
/* 먼저: 누가 쓸 이모티콘인지. 다 그린 뒤에 바꿀 때는 가진 이용권(mk.plan)으로 되는 것만 */
function Where({ m, mk, on, back }) {
  const act = useActions(),
    T = m.t,
    [step, setStep] = useState(''),
    [fam, setFam] = useState((T.homes[0] || {}).fam || ''),
    [share, setShare] = useState('family');
  const only = !!mk.job && mk.plan === 'me',
    price = k => (mk.job ? '' : mk.free ? '무료' : hasCr(mk, k) ? '이용권 있음' : act.price(k)),
    P = ({ k }) => {
      const x = price(k);
      return x ? <em>{x}</em> : null;
    };
  const home = T.homes.find(h => h.fam === fam) || T.homes[0],
    head = (t, go) => (
      <div className="mk-hb">
        <button type="button" id="mkBack" aria-label="뒤로" onClick={go}>
          ‹
        </button>
        <h4 className="mk-h">{t}</h4>
      </div>
    );
  if (step === 'space')
    return (
      <>
        {head('누구와 같이 쓸까요?', () => setStep(''))}
        {T.homes.length > 1 ? (
          <div className="chips" id="mkHome">
            {T.homes.map(h => (
              <button key={h.fam} type="button" data-h={h.fam} className={home.fam === h.fam ? 'on' : ''} onClick={() => setFam(h.fam)}>
                {h.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ margin: '0 2px 10px' }}>
            <b style={{ color: 'var(--ink)' }}>{home.name}</b> 스페이스에서 쓸 수 있는 사람을 골라 주세요.
          </p>
        )}
        <div className="mk-rg" id="mkRange" role="radiogroup" aria-label="쓸 수 있는 사람">
          {RANGE.map(([k, t]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={share === k}
              data-r={k}
              className={share === k ? 'on' : ''}
              onClick={() => setShare(k)}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="muted" style={{ margin: '8px 2px 0' }}>
          나중에 언제든 바꿀 수 있어요.{home.mine ? '' : ' 내 것이라서, 내가 이 스페이스를 나가면 거기서는 사라져요.'}
        </p>
        <Foot>
          <button className="primary" id="mkNext" onClick={() => on({ mode: 'space', fam: home.fam, name: home.name, share })}>
            다음
          </button>
        </Foot>
      </>
    );
  if (step === 'gift')
    return (
      <>
        {head('누구에게 선물할까요?', () => setStep(''))}
        {T.people.length ? (
          <>
            <p className="mk-gh">
              <b>한 사람에게</b>
              <P k="me" />
            </p>
            <div className="mk-who" id="mkPeople">
              {T.people.map(p => (
                <button key={p.uid} type="button" data-u={p.uid} onClick={() => on({ mode: 'to', fam: T.fam, uid: p.uid, name: p.name })}>
                  {p.url ? <img src={p.url} alt="" /> : <i>{p.name.slice(0, 1)}</i>}
                  <span>
                    <b>{p.name}</b>
                    <small>{p.sub}</small>
                  </span>
                </button>
              ))}
            </div>
            <p className="muted" style={{ margin: '6px 2px 0' }}>
              받은 사람만 쓸 수 있어요.
            </p>
          </>
        ) : (
          <p className="muted">지금 이 스페이스에 선물할 사람이 없어요. 가족을 초대하면 여기에 보여요.</p>
        )}
        {T.gifts.length && !only ? (
          <>
            <p className="mk-gh">
              <b>스페이스에</b>
              <P k="space" />
            </p>
            <div className="mk-who" id="mkGifts">
              {T.gifts.map(g => (
                <button key={g.fam} type="button" data-h={g.fam} onClick={() => on({ mode: 'gift', fam: g.fam, name: g.name })}>
                  <i>🏠</i>
                  <span>
                    <b>{g.name} 스페이스</b>
                    <small>그 스페이스 사람들이 다 같이 써요</small>
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}
        <p className="muted" style={{ margin: '12px 2px 0' }}>
          선물은 다 만든 뒤에 보내져요. 보내고 나면 되돌릴 수 없어요.
        </p>
      </>
    );
  return (
    <>
      {back ? head('누가 쓸 이모티콘인가요?', back) : <h4 className="mk-h">누가 쓸 이모티콘인가요?</h4>}
      <div className="mk-where" id="mkWhere">
        <button type="button" data-w="me" onClick={() => on({ mode: 'me', fam: T.fam })}>
          <b>🙋 나만 쓰기</b>
          <P k="me" />
          <small>어느 스페이스에서든 나만 쓸 수 있어요</small>
        </button>
        {T.homes.length ? (
          <button type="button" data-w="space" disabled={only} onClick={() => setStep('space')}>
            <b>👨‍👩‍👧 {T.homes.length > 1 ? '스페이스와' : `${T.homes[0].name}와`} 같이 쓰기</b>
            <P k="space" />
            <small>{only ? '나만 쓰기로 저장한 뒤에 바꿀 수 있어요' : '엄마·아빠만, 가족·친척까지, 친구까지 고를 수 있어요'}</small>
          </button>
        ) : null}
        <button type="button" data-w="gift" onClick={() => setStep('gift')}>
          <b>🎁 선물하기</b>
          <small>{T.gifts.length && !only ? '한 사람에게, 또는 스페이스에 선물해요' : '한 사람에게 선물해요'}</small>
        </button>
      </div>
    </>
  );
}
function Setup({ m, busy, mk }) {
  const kind = mk.to ? kindOf(mk.to) : 'space',
    needPay = !hasCr(mk, kind);
  const act = useActions();
  const [sub, setSub] = useState('adult'),
    [who, setWho] = useState(''),
    [ph, setPh] = useState([]),
    [style, setStyle] = useState([]),
    [list, setList] = useState([]),
    [inp, setInp] = useState('');
  const [err, setErr] = useState(''),
    [load, setLoad] = useState(false);
  const child = sub === 'child',
    styles = STYLES.filter(s => !(child && s[0] === 'real'));
  const pick = async e => {
    const fs = [...e.target.files];
    e.target.value = '';
    if (!fs.length) return;
    setErr('');
    setLoad(true);
    const r = await act.photos(fs.slice(0, 5 - ph.length));
    setLoad(false);
    if (r.bad) setErr(`열 수 없는 사진 ${r.bad}장은 뺐어요.`);
    else if (fs.length > 5 - ph.length) setErr('사진은 5장까지 넣을 수 있어요.');
    setPh(x => [...x, ...r.list].slice(0, 5));
  };
  const add = t => {
    const r = addPhrases(list, t);
    setList(r.list);
    setErr(r.err);
    return !r.err;
  };
  const go = async () => {
    let l = list;
    if (inp.trim()) {
      const r = addPhrases(list, inp);
      if (r.err) return setErr(r.err);
      l = r.list;
      setList(l);
      setInp('');
    }
    if (ph.length < 3) return setErr('같은 사람 사진을 3장 이상 골라 주세요.');
    if (!(await act.agree())) return; // 처음 한 번만: 사진을 외부 AI로 보내는 데 동의
    setErr('');
    if (needPay && !(await act.payOk(mk.to))) return;
    if (needPay) {
      setLoad(true);
      const r = await act.pay(kind);
      setLoad(false);
      if (!r.ok) return r.cancel ? undefined : setErr(r.err);
    }
    const e = await act.begin({
      subject: sub,
      who: who.trim(),
      photos: ph.map(p => p.url),
      style: style[0] || 'cute',
      styles: style,
      phrases: l,
      plan: kind,
    });
    if (e) setErr(e);
  };
  const payLine = mk.free ? null : (
    <p className="mk-fine" id="mkPay">
      {needPay
        ? `28개 한 묶음 · 다시 그리기 ${mk.regen}번 포함. 캐릭터가 나온 뒤에는 취소해도 환불되지 않아요. 못 그리면 이용권을 돌려드려요.`
        : `${mk.gift && !(kind === 'me' && mk.cr.me > 0) ? '가입 선물 ' : ''}이용권 1회를 써요. 캐릭터가 나온 뒤에 그만두면 돌아오지 않아요.`}
    </p>
  );
  if (busy)
    return (
      <div className="mk-wait">
        <b>🎨</b>
        <p>사진을 보고 캐릭터 4개를 그리고 있어요</p>
        <small>1~2분쯤 걸려요. 이 창은 닫아도 되지만 앱은 켜 두세요.</small>
      </div>
    );
  return (
    <>
      <h4 className="mk-h">
        1. 이름이나 호칭 <small>안 적어도 돼요</small>
      </h4>
      {m.allowChild ? (
        <div className="chips mk-seg">
          <button type="button" id="mkAdult" className={child ? '' : 'on'} onClick={() => setSub('adult')}>
            어른 (14세 이상)
          </button>
          <button
            type="button"
            id="mkChild"
            className={child ? 'on' : ''}
            onClick={() => {
              setSub('child');
              setStyle(a => a.filter(x => x !== 'real'));
            }}
          >
            아이
          </button>
        </div>
      ) : null}
      <input id="mkWho" value={who} maxLength={14} placeholder="예: 할머니" onChange={e => setWho(e.target.value)} />
      <h4 className="mk-h">
        2. 같은 사람 사진 3~5장 <small>{ph.length}/5</small>
      </h4>
      <div className="mk-ph" id="mkPh">
        {ph.map((p, i) => (
          <div key={p.id}>
            <img src={p.url} alt="" />
            <button type="button" aria-label="빼기" onClick={() => setPh(a => a.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        ))}
        {ph.length < 5 ? (
          <label className="mk-add">
            {load ? '…' : '＋'}
            <input id="mkFiles" type="file" accept="image/*" multiple hidden onChange={pick} />
          </label>
        ) : null}
      </div>
      <p className="muted" id="mkTip">
        <b style={{ color: 'var(--ink)' }}>꼭 한 사람만 나온 사진</b>으로 넣어 주세요. 여러 명이 같이 나오면 얼굴이 섞여요.
        {m.allowChild ? '' : ' 지금은 어른 사진만 돼요.'}
      </p>
      <h4 className="mk-h">
        3. 스타일 <small>여러 개 고를 수 있어요</small>
      </h4>
      <div className="mk-st">
        {styles.map(s => (
          <button
            key={s[0]}
            type="button"
            data-st={s[0]}
            aria-pressed={style.includes(s[0])}
            className={style.includes(s[0]) ? 'on' : ''}
            onClick={() =>
              setStyle(a => (a.includes(s[0]) ? a.filter(x => x !== s[0]) : styles.map(x => x[0]).filter(x => x === s[0] || a.includes(x))))
            }
          >
            <b>{s[1]}</b>
            {s[2]}
          </button>
        ))}
      </div>
      <p className="muted" id="mkStTip">
        {styleTip(style, styles)}
      </p>
      <h4 className="mk-h">
        4. 꼭 넣고 싶은 말 <small>안 적어도 돼요</small>
      </h4>
      <div className="mk-in">
        <input
          id="mkInp"
          value={inp}
          maxLength={120}
          placeholder={`예: ${child ? '할머니 사랑해' : '밥 먹었니?'} (${MAX_LEN}글자까지)`}
          onChange={e => {
            setInp(e.target.value);
            setErr('');
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (add(inp)) setInp('');
            }
          }}
        />
        <button
          type="button"
          id="mkInpAdd"
          onClick={() => {
            if (add(inp)) setInp('');
          }}
        >
          추가
        </button>
      </div>
      {list.length ? (
        <div className="chips" id="mkList">
          {list.map(t => (
            <button key={t} type="button" className="on" onClick={() => setList(a => a.filter(x => x !== t))}>
              {t} ✕
            </button>
          ))}
        </div>
      ) : null}
      <div className="chips" id="mkSug">
        {SUGGEST[sub]
          .filter(t => !list.some(x => phraseKey(x) === phraseKey(t)))
          .map(t => (
            <button key={t} type="button" onClick={() => add(t)}>
              ＋ {t}
            </button>
          ))}
      </div>
      <p className="muted" id="mkCnt">
        직접 고른 말 {list.length}개 · AI가 골라 주는 말 {MAX_PHRASES - list.length}개
      </p>
      {needPay ? null : payLine}
      <Foot errId="mkErr" err={err} pin={!needPay}>
        <button className="primary" id="mkGo" disabled={load || m.left < 1 || (needPay && (mk.full || !mk.canPay))} onClick={go}>
          {m.left < 1
            ? '오늘은 다 만들었어요 · 내일 다시'
            : needPay && mk.full
              ? '오늘은 마감됐어요 · 내일 다시'
              : needPay && !mk.canPay
                ? '결제는 휴대폰 앱에서 할 수 있어요'
                : needPay
                  ? `${act.price(kind)} 결제하고 28개 만들기`
                  : '이모티콘 28개 만들기'}
        </button>
      </Foot>
      {needPay ? payLine : null}
    </>
  );
}
/* 캐릭터 고르기: 후보 4개(다시 보면 8개) 중 하나 → 그걸로 28개 */
function Pick({ mk }) {
  const act = useActions(),
    [sel, setSel] = useState(-1),
    [err, setErr] = useState(''),
    wait = !!mk.wait,
    n = mk.cands.length;
  const more = mk.nCand < 2 && !!mk.photos;
  if (!n)
    return wait ? (
      <div className="mk-wait">
        <b>🎨</b>
        <p>캐릭터를 다시 그리고 있어요</p>
        <small>1~2분쯤 걸려요.</small>
      </div>
    ) : (
      <div className="mk-wait">
        <b>😥</b>
        <p>이 사진으로는 캐릭터가 잘 안 나왔어요</p>
        {more ? (
          <button className="primary" id="mkMore" style={{ marginBottom: 8 }} onClick={() => act.again()}>
            한 번 더 그려 보기
          </button>
        ) : null}
        <button className={more ? 'ghost' : 'primary'} id="mkBad" onClick={() => act.candBad()}>
          다른 사진으로 다시 하기
        </button>
      </div>
    );
  return (
    <>
      <h4 className="mk-h">마음에 드는 캐릭터를 골라 주세요</h4>
      <p className="muted" style={{ margin: '0 2px 10px' }}>
        고른 캐릭터로 이모티콘 28개를 그려요.
      </p>
      <div className="mk-cand" id="mkCand">
        {mk.cands.map((u, i) => (
          <button
            key={i}
            type="button"
            data-c={i}
            aria-pressed={sel === i}
            className={sel === i ? 'on' : ''}
            disabled={wait}
            onClick={() => {
              setSel(i);
              setErr('');
            }}
          >
            <img src={u} alt={`캐릭터 ${i + 1}`} />
          </button>
        ))}
      </div>
      {more ? (
        <button
          className="ghost"
          id="mkMore"
          style={{ width: '100%', marginTop: 8 }}
          disabled={wait}
          onClick={async () => {
            setErr('');
            const e = await act.again();
            if (e) setErr(e);
          }}
        >
          {mk.wait === 'again' ? '4개 더 그리는 중… 1~2분쯤 걸려요' : '4개 더 보기 (한 번만)'}
        </button>
      ) : null}
      <button className="ghost" id="mkDrop" style={{ width: '100%', marginTop: 8 }} disabled={wait} onClick={() => act.discard()}>
        그만두기
      </button>
      <Foot errId="mkErr" err={err}>
        <button
          className="primary"
          id="mkPick"
          disabled={wait || sel < 0}
          onClick={async () => {
            setErr('');
            const e = await act.pick(mk.cands[sel]);
            if (e) setErr(e);
          }}
        >
          {mk.wait === 'pick' ? '시작하는 중…' : sel < 0 ? '캐릭터를 골라 주세요' : '이 캐릭터로 28개 만들기'}
        </button>
      </Foot>
    </>
  );
}
function Result({ mk, change }) {
  const act = useActions(),
    to = mk.to,
    [sel, setSel] = useState(null),
    [txt, setTxt] = useState(''),
    [name, setName] = useState(mk.who ? `${mk.who}티콘`.slice(0, 20) : '우리 가족 이모티콘'),
    [busy, setBusy] = useState(''),
    [err, setErr] = useState('');
  const box = useRef(null),
    done = mk.items.filter(x => x.st === 'ok').length,
    fail = mk.items.filter(x => x.st === 'fail').length,
    use = mk.items.filter(x => x.view && !x.out).length,
    left = mk.items.length - done - fail;
  const cur = sel == null ? null : mk.items.find(x => x.i === sel);
  const open = x => {
    setSel(x.i);
    setTxt(x.text);
    setErr('');
    setTimeout(() => {
      try {
        box.current && box.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (_) {}
    }, 60);
  };
  const save = async () => {
    if (!to) return change();
    setErr('');
    setBusy('저장하는 중…');
    const e = await act.save(name.trim() || '우리 가족 이모티콘', t => setBusy(t), to);
    setBusy('');
    if (e) setErr(e);
  };
  return (
    <>
      <p className="muted" id="mkProg" style={{ margin: '0 2px 8px' }}>
        {left
          ? `그리는 중… ${done}/${mk.items.length}개. 창은 닫아도 이어서 그려요. 앱은 켜 두세요.`
          : `${done}개를 그렸어요. 눌러서 문구를 고치거나 다시 그릴 수 있어요.`}
      </p>
      {left ? (
        <div className="mk-bar">
          <i style={{ width: `${(done / mk.items.length) * 100}%` }} />
        </div>
      ) : null}
      {mk.dropped && mk.dropped.length ? <p className="muted">이모티콘에 맞지 않아 뺀 말: {mk.dropped.join(', ')}</p> : null}
      <div className="mk-grid" id="mkGrid">
        {mk.items.map(x => (
          <button
            key={x.i}
            type="button"
            data-i={x.i}
            className={(sel === x.i ? 'on ' : '') + (x.out ? 'out ' : '') + (x.busy ? 'busy' : '')}
            onClick={() => open(x)}
          >
            {x.view ? (
              <img src={x.view} alt={x.text} />
            ) : (
              <span>
                {x.st === 'fail' ? '⚠️' : x.busy ? '🎨' : '⋯'}
                <small>{x.text}</small>
              </span>
            )}
          </button>
        ))}
      </div>
      {cur ? (
        <div className="mk-one" id="mkOne" ref={box}>
          <div className="mk-big">
            {cur.view ? <img src={cur.view} alt="" /> : <span>{cur.busy ? '그리는 중…' : cur.err || '아직 안 그렸어요'}</span>}
          </div>
          <div>
            <label>
              문구 <small>고쳐도 무료예요</small>
            </label>
            <input
              id="mkTxt"
              value={txt}
              maxLength={MAX_LEN}
              placeholder="글자 없이"
              onChange={e => {
                setTxt(e.target.value);
                act.text(cur.i, e.target.value);
              }}
            />
            <button
              type="button"
              id="mkRe"
              disabled={cur.busy}
              onClick={async () => {
                setErr('');
                const e = await act.redraw(cur.i);
                if (e) setErr(e);
              }}
            >
              {cur.busy ? '그리는 중…' : `이것만 다시 그리기 (${Math.max(0, mk.regen - mk.nRegen)}번 남음)`}
            </button>
            <button type="button" id="mkOut" disabled={!cur.view} onClick={() => act.toggle(cur.i)}>
              {cur.out ? '다시 넣기' : '빼기'}
            </button>
          </div>
        </div>
      ) : null}
      {fail && !left ? (
        <button className="ghost" id="mkRetry" style={{ width: '100%', marginTop: 8 }} onClick={() => act.retry()}>
          못 그린 {fail}개 다시 그리기
        </button>
      ) : null}
      <label>
        묶음 이름 <small>저장한 뒤에는 이름과 그림을 바꿀 수 없고, 빼기만 돼요</small>
      </label>
      <input id="mkName" value={name} maxLength={20} onChange={e => setName(e.target.value)} />
      {to ? (
        <>
          <label>누가 쓰나요?</label>
          <At to={to} change={change} />
        </>
      ) : null}
      {left ? null : (
        <button className="ghost" id="mkDrop" style={{ width: '100%', marginTop: 8 }} disabled={!!busy} onClick={() => act.discard()}>
          저장하지 않고 그만두기
        </button>
      )}
      <Foot errId="mkErr" err={err || mk.err}>
        <button className="primary" id="mkSave" disabled={!!busy || !use || !!left} onClick={save}>
          {busy ||
            (left
              ? '다 그려지면 저장할 수 있어요'
              : !to
                ? '누가 쓸지 고르고 저장하기'
                : to.mode === 'gift' || to.mode === 'to'
                  ? `이모티콘 ${use}개 선물하기`
                  : to.mode === 'me'
                    ? `이모티콘 ${use}개 저장하기`
                    : `이모티콘 ${use}개 저장하고 같이 쓰기`)}
        </button>
      </Foot>
    </>
  );
}
