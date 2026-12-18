import { useState, useRef, useReducer, useImperativeHandle, forwardRef } from 'react';

// 공용 폼 부품: 공개범위 선택(VisPicker), 해시태그 편집기(TagEditor).
// 기존 readVis(id)가 그대로 읽을 수 있게 select id(`${id}Vis`, `${id}Side`)를 유지한다.

/* 공개범위: 범위 + 쪽(아빠·엄마). 범위가 '엄마·아빠만'·'나만'·'특정 사람'이면 쪽 선택은 숨김 */
export function VisPicker({ id, env, max, side, opt = {}, onChange }) {
  const people = !!opt.peopleSel, isSelf = opt.self && max === -1;
  const [range, setRange] = useState(people ? 'people' : isSelf ? '-1' : String(max ?? 99));
  const [sd, setSd] = useState(side || '');
  const hideSide = range === 'people' || range === '-1' || range === '0';
  const emit = (r, s) => onChange && onChange(r === 'people' ? { people: true } : r === '-1' ? { max_chon: -1, vis_side: null } : r === '0' ? { max_chon: 0, vis_side: null } : { max_chon: +r, vis_side: s || null });
  return (
    <div className="vispick">
      <select id={id + 'Vis'} value={range} onChange={e => { setRange(e.target.value); emit(e.target.value, sd); }}>
        {opt.self ? <option value="-1">🔐 나만 보기 (비공개)</option> : null}
        {env.range.map(o => <option key={o.v} value={o.v}>{o.t}</option>)}
        {opt.people ? <option value="people">✅ 특정 사람만 선택</option> : null}
      </select>
      <select id={id + 'Side'} value={sd} style={hideSide ? { display: 'none' } : undefined} onChange={e => { setSd(e.target.value); emit(range, e.target.value); }}>
        {env.side.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </div>
  );
}

/* 해시태그: #아기이름은 토글, 나머지는 칩. ref.get(caption) → { category, tags } (기존 bindTagEditor().get과 동일) */
export const TagEditor = forwardRef(function TagEditor({ id, env, baby: baby0 = true, tags: tags0 = [] }, ref) {
  const st = useRef({ chips: [...tags0], baby: !!baby0, val: '' }).current;
  const [, bump] = useReducer(x => x + 1, 0);
  const inRef = useRef(null);
  const add = raw => {
    String(raw).split(/[\s,#]+/).forEach(x => { const t = env.norm(x); if (!t) return;
      if (env.isBaby(t)) { st.baby = true; return; }
      if (st.chips.includes(t) || st.chips.length >= 10) return;
      st.chips = [...st.chips, t]; });
    bump();
  };
  const setVal = v => { st.val = v; bump(); };
  const flush = () => { if (st.val.trim()) { add(st.val); st.val = ''; bump(); } };
  useImperativeHandle(ref, () => ({ get: (caption = '') => {
    flush();
    let baby = st.baby;
    const tags = [...new Set([...st.chips, ...env.capTags(caption).map(env.norm)])].filter(t => { if (env.isBaby(t)) { baby = true; return false; } return !!t; }).slice(0, 10);
    return { category: baby ? 'baby' : 'daily', tags };
  } }));
  const sug = env.popular().filter(t => !st.chips.includes(t)).slice(0, 10);
  return (
    <>
      <div className="tagwrap" id={id}>
        <button type="button" className={'babytog' + (st.baby ? ' on' : '')} data-baby="" aria-pressed={String(st.baby)} onClick={() => { st.baby = !st.baby; bump(); }}>
          <span className="ck">{st.baby ? '✓' : '＋'}</span><b>#{env.babyName}</b><small>{st.baby ? '선택됨 · 다시 누르면 빼기' : '누르면 추가돼요'}</small>
        </button>
        <div className="tagbox" onClick={e => { const x = e.target.closest('[data-x]'); if (x) { const t = x.closest('[data-t]').dataset.t; st.chips = st.chips.filter(c => c !== t); bump(); } else inRef.current && inRef.current.focus(); }}>
          <span className="tlist">{st.chips.map(t => <span key={t} className="tchip on" data-t={t}>#{t}<i data-x="">✕</i></span>)}</span>
          <input ref={inRef} className="tin" placeholder="다른 태그는 직접 입력 후 엔터 (예: 외가, 산책)" maxLength={21} enterKeyHint="done" autoCapitalize="off" value={st.val}
            onChange={e => { const v = e.target.value; if (/[\s,]$/.test(v)) { add(v); st.val = ''; bump(); } else setVal(v); }}
            onKeyDown={e => {
              if ((e.key === 'Enter' || e.key === ',') && !e.nativeEvent.isComposing) { e.preventDefault(); add(st.val); st.val = ''; bump(); }
              if (e.key === 'Backspace' && !st.val) { st.chips = st.chips.slice(0, -1); bump(); } }}
            onBlur={flush} />
        </div>
      </div>
      <div className="tsug" id={id + '-sug'}>
        {sug.length ? <><small className="muted">자주 쓴 태그 (누르면 추가)</small><div className="tsug-row">{sug.map(t => <button key={t} type="button" className="tchip" data-s={t} onClick={() => add(t)}>＋ #{t}</button>)}</div></> : null}
      </div>
    </>
  );
});
