import { useState, useEffect, useRef } from 'react';
import { useActions } from './actions.js';
import { STYLES, SUGGEST, MAX_PHRASES, MAX_LEN, addPhrases, phraseKey } from './stickerai.js';

/* 우리 가족 이모티콘 만들기. 사진·스타일·표현 고르기 → 만드는 중/결과(같은 화면). 그리기는 본체(07-chat.js MK)가 하므로 창을 닫아도 이어짐 */
export function StickerMaker({ m }) {
  const act = useActions(), [, tick] = useState(0);
  useEffect(() => act.sub(() => tick(n => n + 1)), []);
  const mk = act.state();
  return <>
    <div className="sheet-h"><h3>우리 가족 이모티콘 만들기</h3><button data-close="" onClick={() => act.close()}>✕</button></div>
    {mk.job ? <Result mk={mk} /> : <Setup m={m} busy={mk.busy} />}
  </>;
}
function Setup({ m, busy }) {
  const act = useActions();
  const [sub, setSub] = useState('adult'), [who, setWho] = useState(''), [ph, setPh] = useState([]), [style, setStyle] = useState('cute'), [list, setList] = useState([]), [inp, setInp] = useState('');
  const [ok, setOk] = useState(false), [err, setErr] = useState(''), [load, setLoad] = useState(false);
  const child = sub === 'child', styles = STYLES.filter(s => !(child && s[0] === 'real'));
  const pick = async e => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; setErr(''); setLoad(true);
    const r = await act.photos(fs.slice(0, 5 - ph.length)); setLoad(false); if (r.bad) setErr(`열 수 없는 사진 ${r.bad}장은 뺐어요.`); else if (fs.length > 5 - ph.length) setErr('사진은 5장까지 넣을 수 있어요.'); setPh(x => [...x, ...r.list].slice(0, 5)); };
  const add = t => { const r = addPhrases(list, t); setList(r.list); setErr(r.err); return !r.err; };
  const go = async () => {
    let l = list; if (inp.trim()) { const r = addPhrases(list, inp); if (r.err) return setErr(r.err); l = r.list; setList(l); setInp(''); }
    if (ph.length < 3) return setErr('같은 사람 사진을 3장 이상 골라 주세요.');
    if (!ok) return setErr('아래 동의에 체크해 주세요.');
    setErr(''); const e = await act.begin({ subject: sub, who: who.trim(), photos: ph.map(p => p.url), style, phrases: l }); if (e) setErr(e);
  };
  if (busy) return <div className="mk-wait"><b>🎨</b><p>사진을 보고 캐릭터를 그리고 있어요</p><small>1~2분쯤 걸려요. 이 창은 닫아도 되지만 앱은 켜 두세요.</small></div>;
  return <>
    <h4 className="mk-h">1. 누구 이모티콘이에요?</h4>
    <div className="chips mk-seg"><button type="button" id="mkAdult" className={child ? '' : 'on'} onClick={() => setSub('adult')}>어른 (14세 이상)</button>
      <button type="button" id="mkChild" disabled={!m.allowChild} className={child ? 'on' : ''} onClick={() => { setSub('child'); if (style === 'real') setStyle('cute'); }}>아이{m.allowChild ? '' : ' · 준비 중'}</button></div>
    <input id="mkWho" value={who} maxLength={14} placeholder="이름이나 호칭 (예: 할머니)" onChange={e => setWho(e.target.value)} />
    <h4 className="mk-h">2. 같은 사람 사진 3~5장 <small>{ph.length}/5</small></h4>
    <div className="mk-ph" id="mkPh">{ph.map((p, i) => <div key={p.id}><img src={p.url} alt="" /><button type="button" aria-label="빼기" onClick={() => setPh(a => a.filter((_, j) => j !== i))}>✕</button></div>)}
      {ph.length < 5 ? <label className="mk-add">{load ? '…' : '＋'}<input id="mkFiles" type="file" accept="image/*" multiple hidden onChange={pick} /></label> : null}</div>
    <p className="muted">얼굴이 크고 밝게 나온 사진이 좋아요. 한 사람만 나온 사진으로 골라 주세요.</p>
    <h4 className="mk-h">3. 스타일</h4>
    <div className="mk-st">{styles.map(s => <button key={s[0]} type="button" data-st={s[0]} className={style === s[0] ? 'on' : ''} onClick={() => setStyle(s[0])}><b>{s[1]}</b>{s[2]}</button>)}</div>
    <h4 className="mk-h">4. 꼭 넣고 싶은 말 <small>안 적어도 돼요</small></h4>
    <div className="mk-in"><input id="mkInp" value={inp} maxLength={120} placeholder={`예: ${child ? '할머니 사랑해' : '밥 먹었니?'} (${MAX_LEN}글자까지)`} onChange={e => { setInp(e.target.value); setErr(''); }}
      onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (add(inp)) setInp(''); } }} /><button type="button" id="mkInpAdd" onClick={() => { if (add(inp)) setInp(''); }}>추가</button></div>
    {list.length ? <div className="chips" id="mkList">{list.map(t => <button key={t} type="button" className="on" onClick={() => setList(a => a.filter(x => x !== t))}>{t} ✕</button>)}</div> : null}
    <div className="chips" id="mkSug">{SUGGEST[sub].filter(t => !list.some(x => phraseKey(x) === phraseKey(t))).map(t => <button key={t} type="button" onClick={() => add(t)}>＋ {t}</button>)}</div>
    <p className="muted" id="mkCnt">직접 고른 말 {list.length}개 · AI가 골라 주는 말 {MAX_PHRASES - list.length}개</p>
    <label className="mk-ok"><input type="checkbox" id="mkOk" checked={ok} onChange={e => setOk(e.target.checked)} />
      <span>{child ? '제가 이 아이의 보호자이고, 사진 사용에 동의해요.' : '사진 속 사람은 14세 이상이고, 본인의 허락을 받았어요.'} 사진은 그림을 그리는 데만 쓰려고 OpenAI(미국)로 보내요. Gia에는 저장하지 않아요.{child ? '' : ' OpenAI에는 안전 점검용으로 최대 30일 남을 수 있어요.'}</span></label>
    <div className="err" id="mkErr">{err}</div>
    <button className="primary" id="mkGo" disabled={load || m.left < 1} onClick={go}>{m.left < 1 ? '오늘은 다 만들었어요 · 내일 다시' : '이모티콘 28개 만들기'}</button>
  </>;
}
function Result({ mk }) {
  const act = useActions(), [sel, setSel] = useState(null), [txt, setTxt] = useState(''), [name, setName] = useState(mk.who ? `${mk.who}티콘`.slice(0, 20) : '우리 가족 이모티콘'), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const box = useRef(null), done = mk.items.filter(x => x.st === 'ok').length, fail = mk.items.filter(x => x.st === 'fail').length, use = mk.items.filter(x => x.view && !x.out).length, left = mk.items.length - done - fail;
  const cur = sel == null ? null : mk.items.find(x => x.i === sel);
  const open = x => { setSel(x.i); setTxt(x.text); setErr(''); setTimeout(() => { try { box.current && box.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {} }, 60); };
  const save = async () => { setErr(''); setBusy('저장하는 중…'); const e = await act.save(name.trim() || '우리 가족 이모티콘', t => setBusy(t)); setBusy(''); if (e) setErr(e); };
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
    <label>묶음 이름</label><input id="mkName" value={name} maxLength={20} onChange={e => setName(e.target.value)} />
    <div className="err" id="mkErr">{err || mk.err}</div>
    <button className="primary" id="mkSave" disabled={!!busy || !use || !!left} onClick={save}>{busy || (left ? '다 그려지면 저장할 수 있어요' : `이모티콘 ${use}개 저장하고 가족과 쓰기`)}</button>
    {left ? null : <button className="ghost" id="mkDrop" style={{ width: '100%', marginTop: 8 }} disabled={!!busy} onClick={() => act.discard()}>저장하지 않고 그만두기</button>}
  </>;
}
