import { Foot } from './Forms.jsx';
import { useState, useEffect, useRef } from 'react';
import { useActions } from './actions.js';
import { STYLES, styleTip, SUGGEST, MAX_PHRASES, MAX_LEN, addPhrases, phraseKey } from './stickerai.js';

/* 우리 가족 이모티콘 만들기. 사진·스타일·표현 고르기 → 만드는 중/결과(같은 화면). 그리기는 본체(07-chat.js MK)가 하므로 창을 닫아도 이어짐 */
export function StickerGift() {   // 가입 축하: 새 가족의 부모에게 한 번
  const act = useActions();
  return <div className="npush">
    <div className="bell">🎁</div>
    <h3>가입을 축하합니다!</h3>
    <p>우리 가족 이모티콘 28개를 만들 수 있는<br /><b>이용권 1회</b>를 선물로 드렸어요.</p>
    <p className="muted">가족당 1회 · 어른 사진 3~5장이면 돼요<br />나중에 만들려면 채팅 → 이모티콘 → ＋</p>
    <button className="primary" id="sgGo" onClick={() => act.make()}>지금 만들기</button>
    <button className="muted" id="sgLater" style={{ marginTop: 12, padding: 8 }} onClick={() => act.close()}>나중에</button>
  </div>;
}
export function StickerMaker({ m }) {
  const act = useActions(), [, tick] = useState(0);
  useEffect(() => act.sub(() => tick(n => n + 1)), []);
  const mk = act.state(), homes = m.homes || [], [where, setW] = useState(mk.job && homes.some(h => h.id === mk.where) ? mk.where : ''), at = homes.find(h => h.id === where), setWhere = id => { setW(id); act.where(id); };
  return <>
    <div className="sheet-h"><h3>우리 가족 이모티콘 만들기</h3><button data-close="" onClick={() => act.close()}>✕</button></div>
    {mk.job && !mk.base ? <Pick mk={mk} /> : mk.job ? <Result mk={mk} homes={homes} home={where} setHome={setWhere} /> : homes.length && !at && !mk.busy ? <Where homes={homes} on={setWhere} /> : <>{at && !mk.busy ? <p className="mk-at" id="mkAt"><b>{at.name}</b><button type="button" onClick={() => setWhere('')}>바꾸기</button></p> : null}<Setup m={m} busy={mk.busy} mk={mk} /></>}
  </>;
}
/* 먼저: 누가 쓸 이모티콘인지 */
function Where({ homes, on }) {
  return <><h4 className="mk-h">누가 쓸 이모티콘인가요?</h4><div className="mk-where" id="mkWhere">{homes.map(h => <button key={h.id} type="button" data-h={h.id} onClick={() => on(h.id)}><b>{h.name}</b><small>{h.sub}</small></button>)}</div></>;
}
function Setup({ m, busy, mk }) {
  const needPay = !mk.free && !(mk.credits > 0);
  const act = useActions();
  const [sub, setSub] = useState('adult'), [who, setWho] = useState(''), [ph, setPh] = useState([]), [style, setStyle] = useState([]), [list, setList] = useState([]), [inp, setInp] = useState('');
  const [err, setErr] = useState(''), [load, setLoad] = useState(false);
  const child = sub === 'child', styles = STYLES.filter(s => !(child && s[0] === 'real'));
  const pick = async e => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; setErr(''); setLoad(true);
    const r = await act.photos(fs.slice(0, 5 - ph.length)); setLoad(false); if (r.bad) setErr(`열 수 없는 사진 ${r.bad}장은 뺐어요.`); else if (fs.length > 5 - ph.length) setErr('사진은 5장까지 넣을 수 있어요.'); setPh(x => [...x, ...r.list].slice(0, 5)); };
  const add = t => { const r = addPhrases(list, t); setList(r.list); setErr(r.err); return !r.err; };
  const go = async () => {
    let l = list; if (inp.trim()) { const r = addPhrases(list, inp); if (r.err) return setErr(r.err); l = r.list; setList(l); setInp(''); }
    if (ph.length < 3) return setErr('같은 사람 사진을 3장 이상 골라 주세요.');
    if (!await act.agree()) return;   // 처음 한 번만: 사진을 외부 AI로 보내는 데 동의
    setErr('');
    if (needPay && !await act.payOk()) return;
    if (needPay) { setLoad(true); const r = await act.pay(); setLoad(false); if (!r.ok) return r.cancel ? undefined : setErr(r.err); }
    const e = await act.begin({ subject: sub, who: who.trim(), photos: ph.map(p => p.url), style: style[0] || 'cute', styles: style, phrases: l }); if (e) setErr(e);
  };
  const payLine = mk.free ? null : <p className="mk-fine" id="mkPay">{needPay ? `28개 한 묶음 · 다시 그리기 ${mk.regen}번 포함. 캐릭터가 나온 뒤에는 취소해도 환불되지 않아요. 못 그리면 이용권을 돌려드려요.` : `${mk.gift ? '가입 선물 ' : ''}이용권 ${mk.credits}회가 있어요. 캐릭터가 나온 뒤에 그만두면 돌아오지 않아요.`}</p>;
  if (busy) return <div className="mk-wait"><b>🎨</b><p>사진을 보고 캐릭터 4개를 그리고 있어요</p><small>1~2분쯤 걸려요. 이 창은 닫아도 되지만 앱은 켜 두세요.</small></div>;
  return <>
    <h4 className="mk-h">1. 이름이나 호칭 <small>안 적어도 돼요</small></h4>
    {m.allowChild ? <div className="chips mk-seg"><button type="button" id="mkAdult" className={child ? '' : 'on'} onClick={() => setSub('adult')}>어른 (14세 이상)</button>
      <button type="button" id="mkChild" className={child ? 'on' : ''} onClick={() => { setSub('child'); setStyle(a => a.filter(x => x !== 'real')); }}>아이</button></div> : null}
    <input id="mkWho" value={who} maxLength={14} placeholder="예: 할머니" onChange={e => setWho(e.target.value)} />
    <h4 className="mk-h">2. 같은 사람 사진 3~5장 <small>{ph.length}/5</small></h4>
    <div className="mk-ph" id="mkPh">{ph.map((p, i) => <div key={p.id}><img src={p.url} alt="" /><button type="button" aria-label="빼기" onClick={() => setPh(a => a.filter((_, j) => j !== i))}>✕</button></div>)}
      {ph.length < 5 ? <label className="mk-add">{load ? '…' : '＋'}<input id="mkFiles" type="file" accept="image/*" multiple hidden onChange={pick} /></label> : null}</div>
    <p className="muted" id="mkTip"><b style={{ color: 'var(--ink)' }}>꼭 한 사람만 나온 사진</b>으로 넣어 주세요. 여러 명이 같이 나오면 얼굴이 섞여요.{m.allowChild ? '' : ' 지금은 어른 사진만 돼요.'}</p>
    <h4 className="mk-h">3. 스타일 <small>여러 개 고를 수 있어요</small></h4>
    <div className="mk-st">{styles.map(s => <button key={s[0]} type="button" data-st={s[0]} aria-pressed={style.includes(s[0])} className={style.includes(s[0]) ? 'on' : ''} onClick={() => setStyle(a => a.includes(s[0]) ? a.filter(x => x !== s[0]) : styles.map(x => x[0]).filter(x => x === s[0] || a.includes(x)))}><b>{s[1]}</b>{s[2]}</button>)}</div>
    <p className="muted" id="mkStTip">{styleTip(style, styles)}</p>
    <h4 className="mk-h">4. 꼭 넣고 싶은 말 <small>안 적어도 돼요</small></h4>
    <div className="mk-in"><input id="mkInp" value={inp} maxLength={120} placeholder={`예: ${child ? '할머니 사랑해' : '밥 먹었니?'} (${MAX_LEN}글자까지)`} onChange={e => { setInp(e.target.value); setErr(''); }}
      onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (add(inp)) setInp(''); } }} /><button type="button" id="mkInpAdd" onClick={() => { if (add(inp)) setInp(''); }}>추가</button></div>
    {list.length ? <div className="chips" id="mkList">{list.map(t => <button key={t} type="button" className="on" onClick={() => setList(a => a.filter(x => x !== t))}>{t} ✕</button>)}</div> : null}
    <div className="chips" id="mkSug">{SUGGEST[sub].filter(t => !list.some(x => phraseKey(x) === phraseKey(t))).map(t => <button key={t} type="button" onClick={() => add(t)}>＋ {t}</button>)}</div>
    <p className="muted" id="mkCnt">직접 고른 말 {list.length}개 · AI가 골라 주는 말 {MAX_PHRASES - list.length}개</p>
    {needPay ? null : payLine}
    <Foot errId="mkErr" err={err} pin={!needPay}><button className="primary" id="mkGo" disabled={load || m.left < 1 || (needPay && mk.full)} onClick={go}>{m.left < 1 ? '오늘은 다 만들었어요 · 내일 다시' : needPay && mk.full ? '오늘은 마감됐어요 · 내일 다시' : needPay ? `${act.price()} 결제하고 28개 만들기` : '이모티콘 28개 만들기'}</button></Foot>
    {needPay ? payLine : null}
  </>;
}
/* 캐릭터 고르기: 후보 4개(다시 보면 8개) 중 하나 → 그걸로 28개 */
function Pick({ mk }) {
  const act = useActions(), [sel, setSel] = useState(-1), [err, setErr] = useState(''), wait = !!mk.wait, n = mk.cands.length;
  const more = mk.nCand < 2 && !!mk.photos;
  if (!n) return wait ? <div className="mk-wait"><b>🎨</b><p>캐릭터를 다시 그리고 있어요</p><small>1~2분쯤 걸려요.</small></div>
    : <div className="mk-wait"><b>😥</b><p>이 사진으로는 캐릭터가 잘 안 나왔어요</p>{more ? <button className="primary" id="mkMore" style={{ marginBottom: 8 }} onClick={() => act.again()}>한 번 더 그려 보기</button> : null}<button className={more ? 'ghost' : 'primary'} id="mkBad" onClick={() => act.candBad()}>다른 사진으로 다시 하기</button></div>;
  return <>
    <h4 className="mk-h">마음에 드는 캐릭터를 골라 주세요</h4>
    <p className="muted" style={{ margin: '0 2px 10px' }}>고른 캐릭터로 이모티콘 28개를 그려요.</p>
    <div className="mk-cand" id="mkCand">{mk.cands.map((u, i) => <button key={i} type="button" data-c={i} aria-pressed={sel === i} className={sel === i ? 'on' : ''} disabled={wait} onClick={() => { setSel(i); setErr(''); }}><img src={u} alt={`캐릭터 ${i + 1}`} /></button>)}</div>
    {more ? <button className="ghost" id="mkMore" style={{ width: '100%', marginTop: 8 }} disabled={wait} onClick={async () => { setErr(''); const e = await act.again(); if (e) setErr(e); }}>{mk.wait === 'again' ? '4개 더 그리는 중… 1~2분쯤 걸려요' : '4개 더 보기 (한 번만)'}</button> : null}
    <button className="ghost" id="mkDrop" style={{ width: '100%', marginTop: 8 }} disabled={wait} onClick={() => act.discard()}>그만두기</button>
    <Foot errId="mkErr" err={err}><button className="primary" id="mkPick" disabled={wait || sel < 0} onClick={async () => { setErr(''); const e = await act.pick(mk.cands[sel]); if (e) setErr(e); }}>{mk.wait === 'pick' ? '시작하는 중…' : sel < 0 ? '캐릭터를 골라 주세요' : '이 캐릭터로 28개 만들기'}</button></Foot>
  </>;
}
function Result({ mk, homes, home, setHome }) {
  const act = useActions(), [sel, setSel] = useState(null), [txt, setTxt] = useState(''), [name, setName] = useState(mk.who ? `${mk.who}티콘`.slice(0, 20) : '우리 가족 이모티콘'), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const box = useRef(null), done = mk.items.filter(x => x.st === 'ok').length, fail = mk.items.filter(x => x.st === 'fail').length, use = mk.items.filter(x => x.view && !x.out).length, left = mk.items.length - done - fail;
  const cur = sel == null ? null : mk.items.find(x => x.i === sel);
  const open = x => { setSel(x.i); setTxt(x.text); setErr(''); setTimeout(() => { try { box.current && box.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {} }, 60); };
  const save = async () => { if (homes.length && !home) return setErr('누가 쓸 이모티콘인지 골라 주세요.'); setErr(''); setBusy('저장하는 중…'); const e = await act.save(name.trim() || '우리 가족 이모티콘', t => setBusy(t), homes.find(h => h.id === home) || null); setBusy(''); if (e) setErr(e); };
  return <>
    <p className="muted" id="mkProg" style={{ margin: '0 2px 8px' }}>{left ? `그리는 중… ${done}/${mk.items.length}개. 창은 닫아도 이어서 그려요. 앱은 켜 두세요.` : `${done}개를 그렸어요. 눌러서 문구를 고치거나 다시 그릴 수 있어요.`}</p>
    {left ? <div className="mk-bar"><i style={{ width: `${done / mk.items.length * 100}%` }} /></div> : null}
    {mk.dropped && mk.dropped.length ? <p className="muted">이모티콘에 맞지 않아 뺀 말: {mk.dropped.join(', ')}</p> : null}
    <div className="mk-grid" id="mkGrid">{mk.items.map(x => <button key={x.i} type="button" data-i={x.i} className={(sel === x.i ? 'on ' : '') + (x.out ? 'out ' : '') + (x.busy ? 'busy' : '')} onClick={() => open(x)}>
      {x.view ? <img src={x.view} alt={x.text} /> : <span>{x.st === 'fail' ? '⚠️' : x.busy ? '🎨' : '⋯'}<small>{x.text}</small></span>}</button>)}</div>
    {cur ? <div className="mk-one" id="mkOne" ref={box}>
      <div className="mk-big">{cur.view ? <img src={cur.view} alt="" /> : <span>{cur.busy ? '그리는 중…' : cur.err || '아직 안 그렸어요'}</span>}</div>
      <div><label>문구 <small>고쳐도 무료예요</small></label><input id="mkTxt" value={txt} maxLength={MAX_LEN} placeholder="글자 없이" onChange={e => { setTxt(e.target.value); act.text(cur.i, e.target.value); }} />
        <button type="button" id="mkRe" disabled={cur.busy} onClick={async () => { setErr(''); const e = await act.redraw(cur.i); if (e) setErr(e); }}>{cur.busy ? '그리는 중…' : `이것만 다시 그리기 (${Math.max(0, mk.regen - mk.nRegen)}번 남음)`}</button>
        <button type="button" id="mkOut" disabled={!cur.view} onClick={() => act.toggle(cur.i)}>{cur.out ? '다시 넣기' : '빼기'}</button></div></div> : null}
    {fail && !left ? <button className="ghost" id="mkRetry" style={{ width: '100%', marginTop: 8 }} onClick={() => act.retry()}>못 그린 {fail}개 다시 그리기</button> : null}
    <label>묶음 이름 <small>저장한 뒤에는 이름과 그림을 바꿀 수 없고, 빼기만 돼요</small></label><input id="mkName" value={name} maxLength={20} onChange={e => setName(e.target.value)} />
    {homes.length ? <><label>누가 쓸 이모티콘인가요?</label><div className="chips" id="mkHome">{homes.map(h => <button key={h.id} type="button" data-h={h.id} className={home === h.id ? 'on' : ''} onClick={() => { setHome(h.id); setErr(''); }}>{h.name}</button>)}</div></> : null}
    {left ? null : <button className="ghost" id="mkDrop" style={{ width: '100%', marginTop: 8 }} disabled={!!busy} onClick={() => act.discard()}>저장하지 않고 그만두기</button>}
    <Foot errId="mkErr" err={err || mk.err}><button className="primary" id="mkSave" disabled={!!busy || !use || !!left} onClick={save}>{busy || (left ? '다 그려지면 저장할 수 있어요' : home.startsWith('gift') ? `이모티콘 ${use}개 선물하기` : home === 'me' ? `이모티콘 ${use}개 저장하기` : `이모티콘 ${use}개 저장하고 가족과 쓰기`)}</button></Foot>
  </>;
}
