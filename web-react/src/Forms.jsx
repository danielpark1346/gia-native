import { useState, useRef, useReducer, useImperativeHandle, useLayoutEffect, forwardRef } from 'react';

// 공용 폼 부품: 공개범위 선택(VisPicker), 해시태그 편집기(TagEditor).
// 기존 readVis(id)가 그대로 읽을 수 있게 select id(`${id}Vis`, `${id}Side`)를 유지한다.

/* 창 맨 아래에 붙어 있는 저장 단추 자리(오류 글 + 단추). 규칙:
   - 창이 화면보다 길면 아래에 붙고, 밑에 내용이 더 있으면 위쪽에 선·그림자가 생김
   - 글을 쓰는 동안(휴대폰 키보드)에는 고정을 풀어서 입력칸을 가리지 않음
   - 결제·삭제·약관 동의처럼 다 읽고 눌러야 하는 창은 pin={false} */
const TYPES = /^(?:text|search|tel|url|email|number|password)$/;
export function Foot({ err, errId, pin = true, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current,
      box = el && el.closest('.sheet');
    if (!box || !pin) return;
    let tm = 0;
    const more = () => el.classList.toggle('more', box.scrollHeight - box.scrollTop - box.clientHeight > 6);
    const isType = t => !!t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && TYPES.test(t.type)));
    const fin = e => {
        if (isType(e.target)) {
          clearTimeout(tm);
          el.classList.add('typing');
        }
      },
      fout = () => {
        clearTimeout(tm);
        tm = setTimeout(() => {
          if (!isType(document.activeElement)) {
            el.classList.remove('typing');
            more();
          }
        }, 200);
      };
    more();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(more) : null;
    if (ro) {
      ro.observe(box);
      [...box.children].forEach(c => ro.observe(c));
    }
    const mo = new MutationObserver(more);
    mo.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    box.addEventListener('scroll', more, { passive: true });
    box.addEventListener('focusin', fin);
    box.addEventListener('focusout', fout);
    if (isType(document.activeElement) && box.contains(document.activeElement)) el.classList.add('typing');
    return () => {
      clearTimeout(tm);
      if (ro) ro.disconnect();
      mo.disconnect();
      box.removeEventListener('scroll', more);
      box.removeEventListener('focusin', fin);
      box.removeEventListener('focusout', fout);
    };
  }, [pin]);
  return (
    <div ref={ref} className={'sheet-foot' + (pin ? ' pin' : '')}>
      {errId ? (
        <div className="err" id={errId}>
          {err}
        </div>
      ) : null}
      {children}
    </div>
  );
}
/* 긴 안내는 한 줄로 접어 두고 누르면 펼침. "볼 수 있는 가족: 엄마, 이모, …" → "👀 9명이 볼 수 있어요" / "🔔 1시간 전에 알림 → 엄마, …" → "🔔 1시간 전에 알림 · 9명에게" */
export function Fold({ id, text, note }) {
  const [open, setOpen] = useState(false);
  const m = /^([\s\S]*?)(: | → )([\s\S]+)$/.exec(String(text || '')),
    names = m ? m[3].split(', ') : [];
  if (!m || (names.length < 4 && !note))
    return (
      <p className="muted fold" id={id}>
        {text}
      </p>
    );
  return (
    <button type="button" className={'muted fold' + (open ? ' on' : '')} id={id} aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <span>
        {m[2] === ': ' ? `👀 ${names.length}명이 볼 수 있어요` : `${m[1]} · ${names.length}명에게`} <i>{open ? '접기' : '누구인지 보기'}</i>
      </span>
      {open ? (
        <small>
          {names.join(', ')}
          {note ? (
            <>
              <br />
              {note}
            </>
          ) : null}
        </small>
      ) : null}
    </button>
  );
}
/* 저장 단추에 붙이는 공개 범위: "가족까지" · "아빠쪽 친척까지" · "나만" · "3명만" */
export function visTag(env, v, n) {
  if (!v) return '';
  if (v.people) return n ? `${n}명만` : '';
  if (v.max_chon === -1) return '나만';
  const o = env.range.find(x => +x.v === +v.max_chon),
    t = o ? o.t.replace(/\s*\(.*\)/, '').replace(/^[^가-힣]+/, '') : '';
  if (!t) return '';
  return (v.max_chon !== 0 && v.vis_side ? (v.vis_side === 'P' ? '아빠쪽 ' : '엄마쪽 ') : '') + t;
}
export const withVis = (label, tag) =>
  tag ? (
    <>
      {label} <small className="vis-on">· {tag}</small>
    </>
  ) : (
    label
  );

/* 공개범위: 범위 + 쪽(아빠·엄마). 범위가 '엄마·아빠만'·'나만'·'특정 사람'이면 쪽 선택은 숨김 */
export function VisPicker({ id, env, max, side, opt = {}, onChange }) {
  const people = !!opt.peopleSel,
    isSelf = opt.self && max === -1;
  const [range, setRange] = useState(people ? 'people' : isSelf ? '-1' : String(max ?? 99));
  const [sd, setSd] = useState(side || '');
  const hideSide = range === 'people' || range === '-1' || range === '0';
  const emit = (r, s) =>
    onChange &&
    onChange(
      r === 'people'
        ? { people: true }
        : r === '-1'
          ? { max_chon: -1, vis_side: null }
          : r === '0'
            ? { max_chon: 0, vis_side: null }
            : { max_chon: +r, vis_side: s || null },
    );
  return (
    <div className="vispick">
      <select
        id={id + 'Vis'}
        value={range}
        onChange={e => {
          setRange(e.target.value);
          emit(e.target.value, sd);
        }}
      >
        {opt.self ? <option value="-1">🔐 나만 보기 (비공개)</option> : null}
        {env.range.map(o => (
          <option key={o.v} value={o.v}>
            {o.t}
          </option>
        ))}
        {opt.people ? <option value="people">✅ 특정 사람만 선택</option> : null}
      </select>
      <select
        id={id + 'Side'}
        value={sd}
        style={hideSide ? { display: 'none' } : undefined}
        onChange={e => {
          setSd(e.target.value);
          emit(range, e.target.value);
        }}
      >
        {env.side.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </div>
  );
}

/* 해시태그: #아기이름은 토글, 나머지는 칩. ref.get(caption) → { category, tags } (기존 bindTagEditor().get과 동일) */
export const TagEditor = forwardRef(function TagEditor({ id, env, baby: baby0 = true, tags: tags0 = [] }, ref) {
  const st = useRef({ chips: [...tags0], baby: !!baby0, val: '' }).current;
  const [, bump] = useReducer(x => x + 1, 0);
  const inRef = useRef(null),
    [sugOn, setSugOn] = useState(false); // 자주 쓴 태그는 태그 칸을 누르면 보임
  const add = raw => {
    String(raw)
      .split(/[\s,#]+/)
      .forEach(x => {
        const t = env.norm(x);
        if (!t) return;
        if (env.isBaby(t)) {
          st.baby = true;
          return;
        }
        if (st.chips.includes(t) || st.chips.length >= 10) return;
        st.chips = [...st.chips, t];
      });
    bump();
  };
  const setVal = v => {
    st.val = v;
    bump();
  };
  const flush = () => {
    if (st.val.trim()) {
      add(st.val);
      st.val = '';
      bump();
    }
  };
  useImperativeHandle(ref, () => ({
    get: (caption = '') => {
      flush();
      let baby = st.baby;
      const tags = [...new Set([...st.chips, ...env.capTags(caption).map(env.norm)])]
        .filter(t => {
          if (env.isBaby(t)) {
            baby = true;
            return false;
          }
          return !!t;
        })
        .slice(0, 10);
      return { category: baby ? 'baby' : 'daily', tags };
    },
  }));
  const sug = env
    .popular()
    .filter(t => !st.chips.includes(t))
    .slice(0, 10);
  return (
    <>
      <div className="tagwrap" id={id}>
        <button
          type="button"
          className={'babytog' + (st.baby ? ' on' : '')}
          data-baby=""
          aria-pressed={String(st.baby)}
          onClick={() => {
            st.baby = !st.baby;
            bump();
          }}
        >
          <span className="ck">{st.baby ? '✓' : '＋'}</span>
          <b>#{env.babyName}</b>
          <small>{st.baby ? '선택됨' : '누르면 추가'}</small>
        </button>
        <div
          className="tagbox"
          onClick={e => {
            const x = e.target.closest('[data-x]');
            if (x) {
              const t = x.closest('[data-t]').dataset.t;
              st.chips = st.chips.filter(c => c !== t);
              bump();
            } else inRef.current && inRef.current.focus();
          }}
        >
          <span className="tlist">
            {st.chips.map(t => (
              <span key={t} className="tchip on" data-t={t}>
                #{t}
                <i data-x="">✕</i>
              </span>
            ))}
          </span>
          <input
            ref={inRef}
            className="tin"
            placeholder="태그 추가 (예: 외가, 산책)"
            onFocus={() => setSugOn(true)}
            maxLength={21}
            enterKeyHint="done"
            autoCapitalize="off"
            value={st.val}
            onChange={e => {
              const v = e.target.value;
              if (/[\s,]$/.test(v)) {
                add(v);
                st.val = '';
                bump();
              } else setVal(v);
            }}
            onKeyDown={e => {
              if ((e.key === 'Enter' || e.key === ',') && !e.nativeEvent.isComposing) {
                e.preventDefault();
                add(st.val);
                st.val = '';
                bump();
              }
              if (e.key === 'Backspace' && !st.val) {
                st.chips = st.chips.slice(0, -1);
                bump();
              }
            }}
            onBlur={flush}
          />
        </div>
      </div>
      <div className="tsug" id={id + '-sug'}>
        {sugOn && sug.length ? (
          <>
            <small className="muted">자주 쓴 태그</small>
            <div className="tsug-row">
              {sug.map(t => (
                <button key={t} type="button" className="tchip" data-s={t} onClick={() => add(t)}>
                  ＋ #{t}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </>
  );
});
