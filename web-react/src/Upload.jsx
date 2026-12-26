import { captureTimes } from './data/mediaTime.js';
import { useState, useRef, useEffect } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';
import { VisPicker, TagEditor, Foot, Fold, visTag, withVis } from './Forms.jsx';
import { BabyFields } from './Settings.jsx';

// 올리기 쪽 시트: 새 게시물, 게시물 수정, 사진 길게 누르기 메뉴, 채팅 첨부·보낼 사진 줄, 온보딩 아기 추가

const Close = () => {
  const act = useActions();
  return (
    <button data-close="" onClick={() => act.close()}>
      ✕
    </button>
  );
};

/* 파일 → 미리보기 주소 (파일마다 한 번만 만듦) */
const urlCache = new WeakMap();
const fileUrl = f => {
  let u = urlCache.get(f);
  if (!u) {
    u = URL.createObjectURL(f);
    urlCache.set(f, u);
  }
  return u;
};
const isVideo = f => f.type.startsWith('video/');

/* 고른 파일 미리보기 줄. onX가 있으면 ✕ 버튼 */
function FilePrev({ id, files, attr, onEdit, onX }) {
  return (
    <div className="prev" id={id}>
      {files.map((f, i) => {
        const a = { [attr]: i };
        const x = onX ? (
          <button
            type="button"
            className="pv-x"
            onClick={e => {
              e.stopPropagation();
              onX(i);
            }}
          >
            ✕
          </button>
        ) : null;
        return isVideo(f) ? (
          <div key={i} className="pv" {...a} onClick={() => onEdit(i)}>
            <video src={fileUrl(f) + '#t=0.1'} muted playsInline preload="metadata" />
            <span>🎬</span>
            <button type="button" className="pv-edit">
              ✂️
            </button>
            {x}
          </div>
        ) : (
          <div key={i} className="pv" {...a} onClick={() => onEdit(i)}>
            <img src={fileUrl(f)} />
            <button type="button" className="pv-edit">
              ✏️
            </button>
            {x}
          </div>
        );
      })}
    </div>
  );
}

/* '특정 사람만' 고르기 */
function PeoplePick({ id, people, sel, setSel, show }) {
  return (
    <div className={'picks' + (show ? '' : ' hidden')} id={id} style={{ marginTop: 8, maxHeight: '28dvh' }}>
      {people.map(p => (
        <label key={p.phone} className="pick">
          <input
            type="checkbox"
            value={p.phone}
            checked={sel.includes(p.phone)}
            onChange={e => setSel(e.target.checked ? [...sel, p.phone] : sel.filter(x => x !== p.phone))}
          />
          <Avatar uid={p.uid} url={p.url} name={p.av || p.name} cls="av-m" />
          <span>
            <b>{p.name}</b>
            <small>{p.sub}</small>
          </span>
          <i className="ck" />
        </label>
      ))}
    </div>
  );
}

/* 투표 입력 (새 게시물·수정 공용). v: { on, q, multi, opts: [{k, v}] | null } */
function PollEdit({ pre, v, set, variant }) {
  const act = useActions(),
    nk = useRef(100);
  const edit = variant === 'edit';
  const opts = v.opts;
  const setOpts = o => set({ ...v, opts: o });
  return (
    <>
      <label className="pollrow" style={edit ? { marginTop: 10 } : undefined}>
        <span>{edit ? '📊 투표' : '📊 투표 추가'}</span>
        <input
          type="checkbox"
          id={pre + 'PollOn'}
          className="sw"
          checked={v.on}
          onChange={e =>
            set({
              ...v,
              on: e.target.checked,
              opts:
                e.target.checked && !v.opts
                  ? [
                      { k: 1, v: '' },
                      { k: 2, v: '' },
                    ]
                  : v.opts,
            })
          }
        />
      </label>
      <div id={pre + 'PollBox'} className={(edit ? 'pollbox' : '') + (v.on ? '' : edit ? ' hidden' : 'hidden')}>
        <input
          id={pre + 'PollQ'}
          maxLength={120}
          placeholder="질문 (예: 이름 뭐가 좋아요?)"
          style={{ marginBottom: 6 }}
          value={v.q}
          onChange={e => set({ ...v, q: e.target.value })}
        />
        <div id={pre + 'PollOpts'}>
          {(opts || []).map((o, i) => (
            <div key={o.k} className="poll-opt">
              <input
                maxLength={60}
                placeholder={'항목 ' + (i + 1)}
                value={o.v}
                onChange={e => setOpts(opts.map(x => (x === o ? { ...x, v: e.target.value } : x)))}
              />
              {opts.length > 2 ? (
                <button type="button" className="poll-x" onClick={() => setOpts(opts.filter(x => x !== o))}>
                  ✕
                </button>
              ) : null}
            </div>
          ))}
        </div>
        <button
          type="button"
          id={pre + 'PollAdd'}
          className={edit ? 'poll-add' : 'ghost'}
          style={edit ? undefined : { width: '100%', marginTop: 4 }}
          onClick={() => {
            const o = opts || [];
            if (o.length >= 6) return act.toast('항목은 최대 6개예요');
            setOpts([...o, { k: nk.current++, v: '' }]);
          }}
        >
          {edit ? '+ 항목 추가' : '＋ 항목 추가'}
        </button>
        <label className="pollrow" style={{ marginTop: 8 }}>
          <span>복수 선택 허용</span>
          <input type="checkbox" id={pre + 'PollMulti'} className="sw" checked={v.multi} onChange={e => set({ ...v, multi: e.target.checked })} />
        </label>
        {edit ? (
          <p className="muted" id={pre + 'PollWarn'} style={{ margin: '6px 2px 0' }}>
            {v.warn || ''}
          </p>
        ) : null}
      </div>
    </>
  );
}
// 투표 값 읽기: 꺼짐 → null, 덜 채움 → 'ERR'
const readPoll = v => {
  if (!v.on) return null;
  const q = v.q.trim(),
    opts = (v.opts || []).map(o => o.v.trim()).filter(Boolean);
  if (!q || opts.length < 2) return 'ERR';
  return { q, multi: v.multi, options: opts.map((t, i) => ({ id: 'o' + i, text: t })) };
};
const initPoll = p =>
  p && Array.isArray(p.options)
    ? { on: true, q: p.q || '', multi: !!p.multi, opts: p.options.map((o, i) => ({ k: i + 1, v: o.text })) }
    : { on: false, q: '', multi: false, opts: null };

/* 공개범위 + '특정 사람만' + 볼 수 있는 사람 안내 */
function useVis(m) {
  const [vis, setVis] = useState(
    m.vis.peopleSel ? { people: true } : { max_chon: m.vis.max ?? 99, vis_side: (m.vis.max ?? 99) <= 0 ? null : m.vis.side || null },
  );
  const [sel, setSel] = useState(m.allow || []);
  return { vis, setVis, sel, setSel };
}

/* ===== 새 게시물 ===== */
// 게시물 날짜: 평소엔 한 줄로만 보이고(사진 정보에서 자동), 눌러야 바꿀 수 있음.
// 사진·영상이 없는 글 게시물은 날짜 칸 없이 올린 날로 고정(이 컴포넌트를 안 그림)
const SRC = { exif: '사진 정보', file: '파일 날짜', today: '오늘', post: '게시물 날짜', edit: '직접 고름' };
function fmtD(k) {
  const [y, mo, d] = String(k || '')
    .split('-')
    .map(Number);
  if (!y) return k;
  const w = '일월화수목금토'[new Date(y, mo - 1, d).getDay()];
  return `${mo}월 ${d}일 (${w})${y !== new Date().getFullYear() ? ` · ${y}년` : ''}`;
}
function DateLine({ id, date, setDate, max, src, onPick }) {
  const [open, setOpen] = useState(false);
  if (open)
    return (
      <>
        <label>날짜 (앨범·캘린더에 표시될 날)</label>
        <input
          id={id}
          type="date"
          value={date}
          max={max}
          onChange={e => {
            setDate(e.target.value);
            onPick && onPick();
          }}
        />
      </>
    );
  return (
    <>
      <button type="button" className="dateline" id={id + 'Line'} onClick={() => setOpen(true)}>
        📅 {fmtD(date)} <span className="muted">· {SRC[src] || ''} · 바꾸기</span>
      </button>
      <input id={id} type="hidden" value={date} readOnly />
    </>
  );
}

export function NewPost({ m }) {
  const act = useActions();
  const [files, setFiles] = useState([]);
  const [date, setDate] = useState(m.today);
  const [dsrc, setDsrc] = useState('today');
  const [cap, setCap] = useState('');
  const [poll, setPoll] = useState(initPoll(null));
  const [err, setErr] = useState('');
  const [btn, setBtn] = useState(null); // 진행 문구 (null=대기)
  const [failed, setFailed] = useState(false);
  const { vis, setVis, sel, setSel } = useVis(m);
  const tagRef = useRef(null);
  const ready = files.length || cap.trim() || (poll.on && poll.q.trim());
  const editFile = async i => {
    const f = files[i];
    if (!f) return;
    const nf = await (isVideo(f) ? act.trimVideo(f) : act.editPhoto(f));
    if (nf) setFiles(fs => fs.map((x, j) => (j === i ? nf : x)));
  };
  const pick = e => {
    let fs = [...e.target.files].slice(0, 20);
    const big = fs.filter(f => isVideo(f) && f.size > m.maxVideoMB * 1048576);
    setErr(big.length ? `${big.length}개 영상이 ${m.maxVideoMB}MB를 넘어서 빠졌어요. 짧게 잘라서 올려주세요.` : '');
    fs = fs.filter(f => !big.includes(f));
    setFiles(fs);
    autoDate(fs);
  };
  // 게시물 날짜 기본값: 사진 속 촬영 정보로 가장 먼저 찍은 날 (없으면 예전처럼 파일 시각이 하루 넘게 지났을 때만). 사진을 빼도 다시 맞춤
  const autoDate = fs => {
    if (!fs.length) {
      if (dsrc !== 'edit') {
        setDate(m.today);
        setDsrc('today');
      }
      return;
    }
    captureTimes(fs).then(ts => {
      const known = ts.filter(Boolean);
      if (dsrc === 'edit') return; // 직접 고른 날짜는 그대로
      if (known.length) {
        setDate(act.dkey(Math.min(...known)));
        setDsrc('exif');
        return;
      }
      setDate(m.today);
      setDsrc('today'); // 찍은 날짜 정보가 없으면(스크린캡처·받은 사진 등) 올린 날
    });
  };
  const dropFile = i => {
    const fs = files.filter((_, j) => j !== i);
    setFiles(fs);
    autoDate(fs);
  }; // ✕: 이 사진·영상은 안 올림
  const go = async () => {
    setBtn('');
    setErr('');
    const tags = tagRef.current.get(cap);
    const e = await act.submit(
      {
        files,
        caption: cap,
        date: files.length ? date : m.today,
        manualDate: dsrc === 'edit',
        poll: readPoll(poll),
        vis,
        allow: m.people.filter(p => sel.includes(p.phone)).map(p => p.phone),
        ...tags,
      },
      t => setBtn(t),
    );
    if (e) {
      setErr(e);
      setBtn(null);
      setFailed(true);
    }
  };
  const names = vis.people ? [] : act.who(vis.max_chon, vis.vis_side),
    tag = visTag(m.visEnv, vis, sel.length);
  return (
    <>
      <div className="sheet-h">
        <h3>새 게시물</h3>
        <Close />
      </div>
      <label className="drop">
        📷 🎬 {files.length ? '다시 고르기' : '사진·영상 고르기'}
        {files.length ? null : <small>글만 올려도 돼요</small>}
        <input id="upFiles" type="file" accept={m.accept || 'image/*,video/*'} multiple hidden onChange={pick} />
      </label>
      <FilePrev id="upPrev" files={files} attr="data-ei" onEdit={editFile} onX={dropFile} />
      {files.some(isVideo) ? (
        <p className="muted" id="upVid" style={{ margin: '6px 2px 0' }}>
          큰 영상은 <b>와이파이</b>에서 올려 주세요. 끊겨도 같은 영상을 다시 고르면 이어져요.
        </p>
      ) : null}
      <label>해시태그</label>
      <TagEditor ref={tagRef} id="upTags" env={m.tagEnv} />
      {files.length ? (
        <DateLine id="upDate" date={date} setDate={setDate} max={m.today} src={dsrc} onPick={() => setDsrc('edit')} />
      ) : (
        <input id="upDate" type="hidden" value={m.today} readOnly />
      )}
      <label>누가 볼 수 있나요?</label>
      <VisPicker id="up" env={m.visEnv} max={m.vis.max} side={m.vis.side} opt={{ people: m.people.length > 0 }} onChange={setVis} />
      <PeoplePick id="upPeople" people={m.people} sel={sel} setSel={setSel} show={!!vis.people} />
      <Fold
        id="upWho"
        text={vis.people ? (sel.length ? `선택한 ${sel.length}명만 볼 수 있어요` : '볼 사람을 골라 주세요') : `볼 수 있는 가족: ${names.join(', ')}`}
        note={vis.people || vis.max_chon === 0 ? null : vis.vis_side ? '반대쪽 가족에게는 안 보여요. 엄마·아빠는 항상 봐요.' : null}
      />
      <label>한마디</label>
      <textarea id="upCap" maxLength={1000} placeholder={m.capPh} value={cap} onChange={e => setCap(e.target.value)} />
      <PollEdit pre="up" v={poll} set={setPoll} />
      <Foot errId="upErr" err={err}>
        <button className="primary" id="upGo" disabled={!ready || btn !== null} onClick={go}>
          {btn !== null ? btn || '올리기' : !ready ? '사진이나 글을 넣어 주세요' : failed ? '다시 시도' : withVis('올리기', tag)}
        </button>
      </Foot>
    </>
  );
}

/* ===== 앨범에 한꺼번에 추가 (글 없이, 피드에는 안 보임) =====
   미리보기 사진은 안 그림: 원본 100장을 한꺼번에 그리면 폰 메모리가 모자라 앱이 꺼질 수 있음 → 달별 장수로 보여줌 */
export function BulkAdd({ m }) {
  const act = useActions();
  const [list, setList] = useState(null); // 살펴본 결과
  const [step, setStep] = useState(null); // [본 것, 전체]
  const [over, setOver] = useState(0);
  const [day, setDay] = useState(m.today);
  const [err, setErr] = useState('');
  const { vis, setVis, sel, setSel } = useVis(m);
  const run = useRef(0);
  const doPick = async all => {
    if (!all.length) return;
    const id = ++run.current,
      fs = all.slice(0, m.max);
    setErr('');
    setOver(all.length - fs.length);
    setList(null);
    setStep([0, fs.length]);
    const r = await act.scan(fs, (a, b) => {
      if (run.current === id) setStep([a, b]);
    });
    if (run.current !== id) return;
    setStep(null);
    setList(r);
  };
  const pick = async e => {
    const all = [...e.target.files];
    e.target.value = '';
    doPick(all);
  };
  useEffect(() => {
    if (m.initFiles && m.initFiles.length) doPick(m.initFiles.slice(0, m.max)); // 다른 앱에서 공유로 들어온 사진
  }, []);
  const up = (list || []).filter(x => !x.dup),
    dup = (list || []).length - up.length,
    noDay = up.filter(x => !x.t).length;
  const months = {};
  up.forEach(x => {
    const k = (x.t ? act.dkey(x.t) : day).slice(0, 7);
    months[k] = (months[k] || 0) + 1;
  });
  const keys = Object.keys(months).sort().reverse(),
    nV = up.filter(x => isVideo(x.file)).length;
  const what = [up.length - nV ? `사진 ${up.length - nV}장` : '', nV ? `영상 ${nV}개` : ''].filter(Boolean).join(' · ');
  const go = async () => {
    if (vis.people && !sel.length) return setErr('볼 사람을 한 명 이상 선택해주세요');
    const e = await act.go(
      up,
      vis,
      m.people.filter(p => sel.includes(p.phone)).map(p => p.phone),
      day || m.today,
    );
    if (e) setErr(e);
  };
  const who = vis.people
    ? sel.length
      ? `선택한 ${sel.length}명만 볼 수 있어요`
      : '볼 사람을 골라 주세요'
    : `볼 수 있는 가족: ${act.who(vis.max_chon, vis.vis_side).join(', ')}`;
  return (
    <>
      <div className="sheet-h">
        <h3>앨범에 사진 추가</h3>
        <Close />
      </div>
      <p className="muted" style={{ margin: '0 2px 10px' }}>
        피드에는 안 보이고, 앨범에 찍은 날짜대로 들어가요.
      </p>
      <label className="drop">
        🖼 {list ? '다시 고르기' : `사진·영상 여러 장 고르기 (한 번에 ${m.max}장까지)`}
        <input id="bkFiles" type="file" accept={m.accept || 'image/*,video/*'} multiple hidden onChange={pick} />
      </label>
      {step ? (
        <p className="muted" id="bkStep" style={{ textAlign: 'center', margin: '14px 0' }}>
          사진 살펴보는 중 {step[0]}/{step[1]}
        </p>
      ) : null}
      {list ? (
        <>
          <div className="bk-sum" id="bkSum">
            <b>{what || '새로 올릴 사진이 없어요'}</b>
            {keys.length ? (
              <div className="bk-months">
                {keys.slice(0, 12).map(k => (
                  <span key={k}>
                    {+k.slice(0, 4)}년 {+k.slice(5)}월 <b>{months[k]}장</b>
                  </span>
                ))}
                {keys.length > 12 ? <span>외 {keys.length - 12}달</span> : null}
              </div>
            ) : null}
            {dup ? <p className="muted">이미 올린 사진 {dup}장은 빼고 올려요.</p> : null}
            {over > 0 ? (
              <p className="muted">
                {m.max}장이 넘어서 뒤의 {over}장은 빠졌어요. 다 올린 뒤에 이어서 추가해 주세요.
              </p>
            ) : null}
          </div>
          {noDay ? (
            <>
              <label>찍은 날짜를 모르는 사진 {noDay}장을 넣을 날</label>
              <input id="bkDay" type="date" value={day} max={m.today} onChange={e => setDay(e.target.value)} />
            </>
          ) : null}
          <label>누가 볼 수 있나요?</label>
          <VisPicker id="bk" env={m.visEnv} max={m.vis.max} side={m.vis.side} opt={{ people: m.people.length > 0 }} onChange={setVis} />
          <PeoplePick id="bkPeople" people={m.people} sel={sel} setSel={setSel} show={!!vis.people} />
          <Fold text={who} />
        </>
      ) : null}
      <Foot errId="bkErr" err={err}>
        <button className="primary" id="bkGo" disabled={!up.length} onClick={go}>
          {up.length
            ? withVis(`${up.length}장 앨범에 추가`, visTag(m.visEnv, vis, sel.length))
            : step
              ? '사진 살펴보는 중…'
              : list
                ? '새로 올릴 사진이 없어요'
                : '사진을 골라 주세요'}
        </button>
      </Foot>
    </>
  );
}

/* ===== 게시물 수정 ===== */
export function PostEdit({ m }) {
  const act = useActions();
  const [removed, setRemoved] = useState(() => new Set());
  const [add, setAdd] = useState([]);
  const [date, setDate] = useState(m.date);
  const [dsrc, setDsrc] = useState('post');
  const [cap, setCap] = useState(m.caption || '');
  const [poll, setPoll] = useState(() => ({
    ...initPoll(m.poll),
    warn: m.poll && m.hadVotes ? '이미 받은 표가 있어요. 항목을 지우거나 순서를 바꾸면 기존 표가 어긋날 수 있어요.' : '',
  }));
  const [err, setErr] = useState('');
  const [btn, setBtn] = useState(null);
  const { vis, setVis, sel, setSel } = useVis(m);
  const tagRef = useRef(null);
  const toggleX = pid => {
    if (removed.has(pid)) {
      const r = new Set(removed);
      r.delete(pid);
      return setRemoved(r);
    }
    if (m.photos.length - removed.size + add.length <= 1 && !cap.trim())
      return act.toast('사진·영상 또는 글 중 하나는 남아야 해요. 전부 지우려면 게시물 삭제를 해주세요');
    const r = new Set(removed);
    r.add(pid);
    setRemoved(r);
  };
  const editOld = async ph => {
    if (removed.has(ph.id)) return;
    const nf = await act.editExisting(ph.id);
    if (!nf) return;
    setRemoved(r => {
      const n = new Set(r);
      n.add(ph.id);
      return n;
    });
    setAdd(a => [...a, nf]);
    act.toast('편집본으로 바꿨어요');
  };
  const editAdd = async i => {
    const f = add[i];
    if (!f) return;
    const nf = await (isVideo(f) ? act.trimVideo(f) : act.editPhoto(f));
    if (nf) setAdd(a => a.map((x, j) => (j === i ? nf : x)));
  };
  const pick = e => {
    const picked = [...e.target.files],
      big = picked.filter(f => isVideo(f) && f.size > m.maxVideoMB * 1048576);
    setErr(big.length ? `${big.length}개 영상이 ${m.maxVideoMB}MB를 넘어서 빠졌어요.` : '');
    setAdd(a => a.concat(picked.filter(f => !big.includes(f))).slice(0, 30));
  };
  const save = async () => {
    const caption = cap.trim() || null,
      pv = readPoll(poll);
    if (pv === 'ERR') return setErr('투표 질문과 항목 2개 이상을 입력하거나, 투표를 꺼주세요');
    if (!(m.photos.length - removed.size + add.length) && !caption && !pv) return setErr('사진·영상·글·투표 중 하나는 남겨주세요');
    const allow = m.people.filter(p => sel.includes(p.phone)).map(p => p.phone);
    if (vis.people && !allow.length) return setErr('볼 사람을 한 명 이상 선택해주세요');
    setBtn('');
    const e = await act.save(
      {
        caption,
        taken_on: date || m.date,
        manualDate: dsrc === 'edit' && (date || m.date) !== m.date,
        poll: pv,
        removed: [...removed],
        addFiles: add,
        vis,
        allow,
        ...tagRef.current.get(caption || ''),
      },
      t => setBtn(t),
    );
    if (e) {
      setErr(e);
      setBtn(null);
    }
  };
  const who = vis.people ? `선택한 ${sel.length}명만 볼 수 있어요` : (w => `볼 수 있는 가족: ${w.join(', ')}`)(act.who(vis.max_chon, vis.vis_side));
  return (
    <>
      <div className="sheet-h">
        <h3>게시물 수정</h3>
        <Close />
      </div>
      {m.photos.length ? (
        <>
          <div className="pe-strip">
            {m.photos.map(ph => (
              <div
                key={ph.id}
                className={'pe-th' + (removed.has(ph.id) ? ' off' : '')}
                data-pid={ph.id}
                style={{ backgroundImage: `url('${ph.thumb}')` }}
                onClick={e => {
                  if (!e.target.classList.contains('pe-x')) editOld(ph);
                }}
              >
                {ph.vid ? <i>▶</i> : null}
                <button type="button" className="pe-edit" title="꾸미기">
                  {ph.vid ? '✂️' : '✏️'}
                </button>
                <button
                  type="button"
                  className="pe-x"
                  title="이 사진 빼기"
                  onClick={e => {
                    e.stopPropagation();
                    toggleX(ph.id);
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </>
      ) : null}
      <label className="drop" style={{ marginTop: 10 }}>
        ➕ 사진·영상 추가
        <input id="peAdd" type="file" accept={m.accept || 'image/*,video/*'} multiple hidden onChange={pick} />
      </label>
      <FilePrev id="peAddPrev" files={add} attr="data-ai" onEdit={editAdd} onX={i => setAdd(a => a.filter((_, j) => j !== i))} />
      {(m.photos || []).length - removed.size + add.length > 0 ? (
        <DateLine id="peDate" date={date} setDate={setDate} max={m.today} src={dsrc} onPick={() => setDsrc('edit')} />
      ) : (
        <input id="peDate" type="hidden" value={date} readOnly />
      )}
      <label>한마디</label>
      <textarea id="peCap" maxLength={1000} value={cap} onChange={e => setCap(e.target.value)} />
      <label>해시태그</label>
      <TagEditor ref={tagRef} id="peTags" env={m.tagEnv} baby={m.baby} tags={m.tags} />
      <label>누가 볼 수 있나요?</label>
      <VisPicker
        id="pe"
        env={m.visEnv}
        max={m.vis.max}
        side={m.vis.side}
        opt={{ people: m.people.length > 0, peopleSel: m.vis.peopleSel }}
        onChange={setVis}
      />
      <PeoplePick id="pePeople" people={m.people} sel={sel} setSel={setSel} show={!!vis.people} />
      <Fold id="peWho" text={who} />
      <PollEdit pre="pe" v={poll} set={setPoll} variant="edit" />
      <Foot errId="peErr" err={err}>
        <button className="primary" id="peSave" disabled={btn !== null} onClick={save}>
          {btn || withVis('수정 완료', visTag(m.visEnv, vis, sel.length))}
        </button>
      </Foot>
    </>
  );
}

/* ===== 사진 길게 누르기 메뉴 ===== */
export function MediaSheet({ m }) {
  const act = useActions();
  return (
    <div className="amenu">
      {m.avatar ? (
        <button id="msAvatar" onClick={() => act.avatar()}>
          🖼 이 사진을 내 프로필 사진으로
        </button>
      ) : null}
      <button id="msView" onClick={() => act.view()}>
        🔍 크게 보기
      </button>
      <button id="msSave" onClick={() => act.save()}>
        ⬇ 저장
      </button>
      {m.share ? (
        <button id="msShare" onClick={() => act.share()}>
          ↗ 공유
        </button>
      ) : null}
      <button data-close="" onClick={() => act.close()}>
        취소
      </button>
    </div>
  );
}

/* ===== 채팅 ＋ 첨부 ===== */
export function ChatAttach() {
  const act = useActions();
  const B = ({ a, children }) => (
    <button type="button" data-a={a} onClick={() => act.pick(a)}>
      {children}
    </button>
  );
  return (
    <>
      <div className="sheet-h">
        <h3>첨부</h3>
        <Close />
      </div>
      <div className="amenu" style={{ margin: '0 -18px' }}>
        <B a="gallery">🖼️ 사진·영상</B>
        <B a="camera">📷 카메라</B>
        <B a="file">📁 파일</B>
        <B a="poll">📊 투표</B>
      </div>
    </>
  );
}

/* ===== 채팅 입력창 위 '보낼 사진' 줄 ===== */
export function PendBar({ m }) {
  const act = useActions();
  return (
    <>
      {/* 고른 스티커: 대화 위에 떠 있는 큰 미리보기 */}
      {m.stk.map((src, i) => (
        <div key={'s' + i} className="stkprev">
          <img key={src} src={src} alt="보낼 스티커" />
          <button type="button" data-s={i} aria-label="스티커 빼기" onClick={() => act.removeStk(i)}>
            ✕
          </button>
        </div>
      ))}
      {m.files.length ? (
        <div className="pb-row">
          {m.files.map((f, i) =>
            f.img ? (
              <div key={'f' + i} className="pb-th">
                <img src={f.url} alt="" />
                <button type="button" data-i={i} aria-label="삭제" onClick={() => act.remove(i)}>
                  ✕
                </button>
                <button type="button" className="pb-edit" data-ie={i} aria-label="꾸미기" onClick={() => act.edit(i)}>
                  ✏️
                </button>
              </div>
            ) : (
              <div key={'f' + i} className="pb-th pb-file">
                <span className="pf">📄</span>
                <em>{f.name}</em>
                <button type="button" data-i={i} aria-label="삭제" onClick={() => act.remove(i)}>
                  ✕
                </button>
              </div>
            ),
          )}
          <span className="pb-hint">보내기를 누르면 전송돼요</span>
        </div>
      ) : null}
    </>
  );
}

/* ===== 온보딩: 아기 추가 ===== */
export function OnbBaby({ m }) {
  const act = useActions();
  return (
    <>
      <div className="sheet-h">
        <h3 style={{ flex: 1 }}>👶 아기 추가</h3>
        <Close />
      </div>
      <div className="sec">
        <BabyFields
          m={m}
          footer={run => (
            <Foot>
              <button className="primary" id="obbSave" onClick={run(act.save)}>
                추가
              </button>
            </Foot>
          )}
        />
      </div>
    </>
  );
}
