import { useState, useRef, useEffect, useMemo } from 'react';
import { useActions } from './actions.js';
import { VisPicker, TagEditor, Foot, Fold, visTag, withVis } from './Forms.jsx';

// 스토리 올리기 시트 + 스토리를 게시물로 남기기 시트

function useObjectUrl(file) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
}

const whoText = (act, v) => `볼 수 있는 가족: ${act.who(v.max_chon, v.vis_side).join(', ')}`;

export function StoryCompose({ m }) {
  const act = useActions();
  const [file, setFile] = useState(m.file || null);
  const [bg, setBg] = useState(0);
  const [keep, setKeep] = useState(false);
  const [cap, setCap] = useState('');
  const [text, setText] = useState('');
  const [vis, setVis] = useState({ max_chon: m.lastVis.max_chon ?? 99, vis_side: m.lastVis.vis_side || null });
  const [busy, setBusy] = useState(false);
  const tagRef = useRef(null);
  const url = useObjectUrl(file);
  const has = !!file,
    vid = has && file.type.startsWith('video/');
  const pick = async () => {
    const f = await act.pickMedia();
    if (f) setFile(f);
  };
  const edit = async () => {
    const f = await act.editPhoto(file);
    if (f) setFile(f);
  };
  const trim = async () => {
    const f = await act.trimVideo(file);
    if (f) setFile(f);
  };
  const go = async () => {
    if (busy) return;
    const v = { max_chon: vis.max_chon, vis_side: vis.vis_side };
    if (!has && !text.trim()) return act.toast('내용을 입력하거나 사진·영상을 넣어주세요');
    const body = has ? cap.trim() : text.trim();
    const td = keep ? tagRef.current.get(body) : null;
    setBusy(true);
    await act.submit({ file, cap: has ? body : '', text: has ? '' : body, bg, vis: v, keep, category: td?.category, tags: td?.tags });
  };
  const pickBtn = (
    <button className="ghost" id="stMedia" onClick={pick}>
      {has ? '🔄 다른 사진·영상' : '📷 사진·영상 추가'}
    </button>
  );
  const grad = m.bgs[bg];
  return (
    <>
      <div className="sheet-h">
        <h3>✨ 스토리 올리기</h3>
        <button data-close="" onClick={act.close}>
          ✕
        </button>
      </div>
      {has ? (
        <>
          <div className="st-prev">{vid ? <video src={url} muted autoPlay loop playsInline /> : <img src={url} alt="" />}</div>
          <div className="row" style={{ marginTop: 10 }}>
            {vid ? (
              <button className="ghost" id="stTrim" onClick={trim}>
                ✂️ 영상 다듬기
              </button>
            ) : (
              <button className="ghost" id="stEdit" onClick={edit}>
                ✏️ 편집
              </button>
            )}
            {pickBtn}
          </div>
          <input
            id="stCap"
            placeholder="문구 추가 (선택)"
            maxLength={140}
            style={{ marginTop: 10 }}
            value={cap}
            onChange={e => setCap(e.target.value)}
          />
        </>
      ) : (
        <>
          <div className="txst-prev" id="txstPrev" style={{ background: `linear-gradient(135deg,${grad[0]},${grad[1]})` }}>
            <textarea
              id="txstTxt"
              placeholder="내용을 입력하거나, 아래에서 사진·영상을 넣어요…"
              maxLength={280}
              value={text}
              onChange={e => setText(e.target.value)}
            />
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="ghost" id="txstBg" onClick={() => setBg((bg + 1) % m.bgs.length)}>
              🎨 배경
            </button>
            {pickBtn}
          </div>
        </>
      )}
      <label style={{ marginTop: 10 }}>누가 볼 수 있나요?</label>
      <VisPicker id="st" env={m.visEnv} max={vis.max_chon} side={vis.vis_side} onChange={setVis} />
      <Fold id="stWho" text={whoText(act, vis)} />
      <label
        className="st-keeptog"
        style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 12, fontSize: 'calc(13.5px*var(--fz,1))', cursor: 'pointer' }}
      >
        <input
          type="checkbox"
          id="stKeepPost"
          checked={keep}
          onChange={e => setKeep(e.target.checked)}
          style={{ width: 20, height: 20, accentColor: 'var(--accent)', flex: 'none' }}
        />{' '}
        <span>
          <b>게시물로도 남기기</b> <small className="muted">끄면 24시간 뒤 사라져요</small>
        </span>
      </label>
      <div id="stTagWrap" className={keep ? '' : 'hidden'} style={{ marginTop: 8 }}>
        <label>해시태그</label>
        <TagEditor ref={tagRef} id="stTags" env={m.tagEnv} />
      </div>
      <Foot>
        <button className="primary" id="stGo" onClick={go} disabled={busy || undefined}>
          {withVis('스토리 올리기', visTag(m.visEnv, vis))}
        </button>
      </Foot>
    </>
  );
}

export function StoryToPost({ m }) {
  const act = useActions();
  const s = m.story;
  const [cap, setCap] = useState(s.caption || '');
  const [vis, setVis] = useState({ max_chon: s.max_chon ?? 99, vis_side: s.vis_side || null });
  const [busy, setBusy] = useState(false);
  const tagRef = useRef(null);
  const go = async () => {
    if (busy) return;
    const c = cap.trim(),
      { category, tags } = tagRef.current.get(c);
    setBusy(true);
    const ok = await act.submit({ cap: c, category, tags, vis });
    if (!ok) setBusy(false);
  };
  return (
    <>
      <div className="sheet-h">
        <h3>📌 게시물로 남기기</h3>
        <button data-close="" onClick={act.close}>
          ✕
        </button>
      </div>
      <div className="st-prev">{s.kind === 'video' ? <video src={m.src} muted autoPlay loop playsInline /> : <img src={m.src} alt="" />}</div>
      <input id="spCap" placeholder="문구 (선택)" maxLength={300} style={{ marginTop: 10 }} value={cap} onChange={e => setCap(e.target.value)} />
      <label style={{ marginTop: 10 }}>해시태그</label>
      <TagEditor ref={tagRef} id="spTags" env={m.tagEnv} />
      <label style={{ marginTop: 4 }}>누가 볼 수 있나요?</label>
      <VisPicker id="sp" env={m.visEnv} max={vis.max_chon} side={vis.vis_side} onChange={setVis} />
      <Fold id="spWho" text={whoText(act, vis)} />
      <Foot>
        <button className="primary" id="spGo" onClick={go} disabled={busy || undefined}>
          {withVis('게시물로 저장', visTag(m.visEnv, vis))}
        </button>
      </Foot>
    </>
  );
}
