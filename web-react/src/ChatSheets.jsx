import { Foot } from './Forms.jsx';
import { useState, useRef, useEffect } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';
import { PersonRow } from './Sheets.jsx';

// 채팅 쪽 바텀시트: 새 메시지·단체방, 대화상대 초대, 투표 만들기, 투표한 사람

const Close = () => {
  const act = useActions();
  return (
    <button data-close="" onClick={() => act.close()}>
      ✕
    </button>
  );
};
const EMPTY_PICK = <p className="muted">추가할 수 있는 가족이 없어요. 설정 → 가족 초대에서 먼저 초대해 주세요.</p>;

/* 가족 고르기 목록 (체크박스). people: [{ phone, uid, url, name, sub, online }] */
function PickList({ id, people, sel, setSel, q = '' }) {
  return (
    <div className="picks" id={id}>
      {people.map(p => {
        const text = p.name + p.sub + (p.online ? ' · 접속 중' : '');
        return (
          <label key={p.phone} className={'pick' + (q && !text.includes(q) ? ' hidden' : '')}>
            <input
              type="checkbox"
              value={p.phone}
              checked={sel.includes(p.phone)}
              onChange={e => setSel(e.target.checked ? [...sel, p.phone] : sel.filter(x => x !== p.phone))}
            />
            <Avatar uid={p.uid} url={p.url} name={p.av || p.name} cls="av-m" />
            <span>
              <b>{p.name}</b>
              <small>
                {p.sub}
                {p.online ? (
                  <>
                    {' '}
                    · <span className="onl">접속 중</span>
                  </>
                ) : null}
              </small>
            </span>
            <i className="ck" />
          </label>
        );
      })}
    </div>
  );
}

export function NewChat({ m }) {
  const act = useActions();
  const [sel, setSel] = useState(m.people.filter(p => m.pre.includes(p.phone)).map(p => p.phone));
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const n = sel.length;
  const go = async () => {
    if (!n) return;
    setBusy(true);
    const ok = await act.go(
      people().map(p => p.phone),
      name.trim(),
    );
    if (!ok) setBusy(false);
  };
  const people = () => m.people.filter(p => sel.includes(p.phone)); // 목록 순서대로
  const hasOut = people().some(p => p.out),
    needName = hasOut && !name.trim(); // 다른 스페이스 사람이 있으면 방 이름 필수
  return (
    <>
      <div className="sheet-h">
        <h3>{m.pre.length ? '단체방 만들기' : '새 메시지'}</h3>
        <Close />
      </div>
      {m.pre.length ? (
        <p className="muted" style={{ margin: '0 0 6px' }}>
          지금 1:1 대화는 그대로 남아요.
        </p>
      ) : null}
      <input id="ncSearch" placeholder="이름 검색" style={{ margin: '6px 0 10px' }} value={q} onChange={e => setQ(e.target.value)} />
      {m.people.length ? (
        <PickList id="ncList" people={m.people} sel={sel} setSel={setSel} q={q.trim()} />
      ) : (
        <div className="picks" id="ncList">
          {EMPTY_PICK}
        </div>
      )}
      <div id="ncNameBox" className={n < 2 && !hasOut ? 'hidden' : ''}>
        <label>{hasOut ? '대화방 이름' : '단체방 이름 (선택)'}</label>
        <input
          id="ncName"
          maxLength={30}
          placeholder={hasOut ? '예: 조리원 동기' : '예: 외가 식구들'}
          value={name}
          onChange={e => setName(e.target.value)}
        />
      </div>
      <Foot>
        <button className="primary" id="ncGo" disabled={!n || busy || needName} onClick={go}>
          {!n
            ? '대화 상대를 골라주세요'
            : needName
              ? '대화방 이름을 적어주세요'
              : n === 1 && !hasOut
                ? '채팅하기'
                : `단체방 만들기 (나 포함 ${n + 1}명)`}
        </button>
      </Foot>
    </>
  );
}

/* 대화상대 초대: m.mode = 'room' | 'family' */
export function RoomInvite({ m }) {
  const act = useActions();
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!sel.length) return;
    setBusy(true);
    const ok = await act.go(m.people.filter(p => sel.includes(p.phone)).map(p => p.phone));
    if (!ok) setBusy(false);
  };
  if (m.mode === 'family')
    return (
      <>
        <div className="sheet-h">
          <h3>{m.title || '가족 대화방 초대'}</h3>
          <Close />
        </div>
        {m.people.length ? (
          <>
            <p className="muted" style={{ margin: '0 0 8px' }}>
              나간 가족을 다시 초대해요.
            </p>
            <PickList id="raList" people={m.people} sel={sel} setSel={setSel} />
            <Foot>
              <button className="primary" id="raGo" disabled={!sel.length || busy} onClick={go}>
                {sel.length ? `${sel.length}명 초대하기` : '초대할 사람을 골라주세요'}
              </button>
            </Foot>
          </>
        ) : (
          <p className="muted">모두 이미 대화방에 있어요. 새 가족은 설정 → 가족 초대에서 초대하면 자동으로 들어와요.</p>
        )}
      </>
    );
  return (
    <>
      <div className="sheet-h">
        <h3>대화상대 초대</h3>
        <Close />
      </div>
      {m.people.length ? (
        <PickList id="raList" people={m.people} sel={sel} setSel={setSel} />
      ) : (
        <div className="picks" id="raList">
          {EMPTY_PICK}
        </div>
      )}
      <Foot>
        <button className="primary" id="raGo" disabled={!sel.length || busy} onClick={go}>
          {sel.length ? `${sel.length}명 초대하기` : '초대할 사람을 골라주세요'}
        </button>
      </Foot>
    </>
  );
}

/* 채팅 투표 만들기 */
export function PollCompose() {
  const act = useActions();
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState([
    { k: 1, v: '' },
    { k: 2, v: '' },
  ]);
  const [multi, setMulti] = useState(false);
  const [busy, setBusy] = useState(false);
  const nk = useRef(3);
  const filled = opts.map(o => o.v.trim()).filter(Boolean);
  const ready = !!q.trim() && filled.length >= 2;
  const send = async () => {
    if (!ready) return act.toast('질문과 항목 2개 이상을 입력해주세요');
    setBusy(true);
    const ok = await act.send({ q: q.trim(), multi, options: filled.map((t, i) => ({ id: 'o' + i, text: t })) });
    if (!ok) setBusy(false);
  };
  return (
    <>
      <div className="sheet-h">
        <h3>📊 투표 만들기</h3>
        <Close />
      </div>
      <div className="pollbox">
        <input
          id="cpQ"
          maxLength={120}
          placeholder="질문 (예: 주말에 뭐 할까요?)"
          style={{ marginBottom: 6 }}
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        <div id="cpOpts">
          {opts.map((o, i) => (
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
          id="cpAdd"
          className="poll-add"
          onClick={() => {
            if (opts.length >= 6) return act.toast('항목은 최대 6개예요');
            setOpts([...opts, { k: nk.current++, v: '' }]);
          }}
        >
          + 항목 추가
        </button>
        <label className="pollrow" style={{ marginTop: 8 }}>
          <span>복수 선택 허용</span>
          <input type="checkbox" id="cpMulti" className="sw" checked={multi} onChange={e => setMulti(e.target.checked)} />
        </label>
      </div>
      <button id="cpGo" className="btn-primary" style={{ width: '100%', marginTop: 12 }} disabled={!ready || busy} onClick={send}>
        투표 보내기
      </button>
    </>
  );
}

/* 투표한 사람 (게시물 투표·채팅 투표 공용) */
export function PollVoters({ m }) {
  return (
    <>
      <div className="sheet-h">
        <h3>📊 {m.q}</h3>
        <Close />
      </div>
      {m.opts.map((o, i) => (
        <div key={i} className="pv-opt">
          <div className="pv-opt-h">
            <b>{o.text}</b>
            <small>{o.people.length}명</small>
          </div>
          {o.people.length ? (
            o.people.map(p => (
              <PersonRow key={p.uid} p={p}>
                🗳️
              </PersonRow>
            ))
          ) : (
            <p className="muted" style={{ padding: '4px 2px 8px' }}>
              아직 없어요
            </p>
          )}
        </div>
      ))}
    </>
  );
}

/* ----- 이모티콘 묶음을 쓸 수 있는 사람: 누르면 바로 바뀜 (만든 사람에게만 보임) ----- */
const SHARE = [
  ['all', '친구까지', '친구는 이 스페이스에 들어와 있는 동안만 쓸 수 있어요.'],
  ['family', '가족·친척까지', '친구로 들어온 사람에게는 이 묶음이 안 보여요.'],
  ['parents', '엄마·아빠만', '엄마와 아빠만 쓸 수 있어요.'],
  ['me', '나만', '나에게만 이 묶음이 보여요.'],
];
/* 나만 쓰는 묶음 → 스페이스와 같이 쓰기로 바꾸기 (2,000원) */
const UPR = [
  ['parents', '엄마·아빠만'],
  ['family', '가족·친척까지'],
  ['all', '친구까지'],
];
function PackUp({ price, homes, onDone }) {
  const act = useActions(),
    [open, setOpen] = useState(false),
    [fam, setFam] = useState(homes[0].fam),
    [share, setShare] = useState('family'),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState('');
  const go = async () => {
    setErr('');
    setBusy(true);
    const r = await act.up(fam, share, UPR.find(x => x[0] === share)[1]);
    setBusy(false);
    if (r && r.ok) onDone();
    else if (r) setErr(r);
  };
  if (!open)
    return (
      <button type="button" className="ghost" id="spUp" style={{ width: '100%', margin: '0 0 12px' }} onClick={() => setOpen(true)}>
        👨‍👩‍👧 스페이스와 같이 쓰기로 바꾸기 · {price}
      </button>
    );
  return (
    <div className="spshare" id="spUpBox">
      <b>누구와 같이 쓸까요?</b>
      {homes.length > 1 ? (
        <div className="chips" style={{ display: 'flex', marginBottom: 8 }}>
          {homes.map(h => (
            <button key={h.fam} type="button" data-h={h.fam} className={fam === h.fam ? 'on' : ''} onClick={() => setFam(h.fam)}>
              {h.name}
            </button>
          ))}
        </div>
      ) : null}
      <div role="radiogroup" aria-label="쓸 수 있는 사람">
        {UPR.map(([k, t]) => (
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
      {err ? (
        <p className="err" id="spUpErr">
          {err}
        </p>
      ) : null}
      <button type="button" className="primary" id="spUpGo" style={{ width: '100%', marginTop: 10 }} disabled={busy} onClick={go}>
        {busy ? '바꾸는 중…' : `같이 쓰기로 바꾸기 · ${price}`}
      </button>
    </div>
  );
}
function PackShare({ homes, onInfo }) {
  const act = useActions(),
    [v, setV] = useState(null),
    [bad, setBad] = useState(false),
    [busy, setBusy] = useState(false),
    [hid, setHid] = useState(null),
    [inf, setInf] = useState(null),
    load = on =>
      act.info().then(r => {
        if (on()) {
          if (r && r.share) {
            setV(r.share);
            setHid(r.hidden ? r : null);
            setInf(r);
            onInfo(r);
          } else setBad(true);
        }
      });
  useEffect(() => {
    let on = true;
    load(() => on);
    return () => {
      on = false;
    };
  }, []);
  const go = async k => {
    if (busy || k === v) return;
    const was = v;
    setV(k);
    setBusy(true);
    const r = await act.share(k);
    setBusy(false);
    if (!r) setV(was);
  };
  if (bad) return null;
  const cur = SHARE.find(x => x[0] === v);
  const back = async () => {
    setBusy(true);
    if (await act.back()) setHid(null);
    setBusy(false);
  };
  return (
    <>
      {hid ? (
        <div className="sphid" id="spHid">
          <b>지금은 숨겨져 있어요</b>
          <small>
            만든 사람만 쓸 수 있고, 다른 가족과 친구의 이모티콘 창에는 안 보여요.{hid.parent ? '' : ' 다시 보이게 하려면 엄마·아빠에게 말해 주세요.'}
          </small>
          {hid.parent ? (
            <button type="button" className="ghost" disabled={busy} onClick={back}>
              다시 보이기
            </button>
          ) : null}
        </div>
      ) : null}
      {inf && (inf.gift || inf.given) ? (
        <p className="spgift" id="spGiftBy">
          🎁 {inf.by ? `${inf.by}님이` : '예전에'} 선물한 이모티콘이에요
        </p>
      ) : null}
      {inf && (inf.plan === 'me' || !inf.can_share) ? (
        <>
          <p className="muted" id="spMe" style={{ margin: '0 2px 12px' }}>
            나만 쓰는 묶음이에요.
          </p>
          {inf.plan === 'me' && inf.upPrice && homes.length ? <PackUp price={inf.upPrice} homes={homes} onDone={() => load(() => true)} /> : null}
        </>
      ) : (
        <div className="spshare" id="spShare" role="radiogroup" aria-label="쓸 수 있는 사람">
          <b>쓸 수 있는 사람</b>
          <div>
            {SHARE.filter(x => !(inf && inf.gift && x[0] === 'me')).map(([k, t]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={v === k}
                data-share={k}
                className={v === k ? 'on' : ''}
                disabled={!v}
                onClick={() => go(k)}
              >
                {t}
              </button>
            ))}
          </div>
          <small className="muted">{cur ? cur[2] : ' '} 이미 올린 이모티콘은 그대로 보여요.</small>
        </div>
      )}
    </>
  );
}
/* ----- 내가 만든 이모티콘 묶음: 빼기 · 쓸 수 있는 사람 · 묶음 없애기 (새로 넣기와 이름 바꾸기는 없음) ----- */
/* 엄마·아빠: 우리 스페이스에서 숨긴 묶음. items: [{ id, name, sub, src }] */
export function StickerHidden({ m }) {
  const act = useActions(),
    [items, setItems] = useState(m.items),
    [busy, setBusy] = useState('');
  const back = async id => {
    setBusy(id);
    const ok = await act.back(id);
    setBusy('');
    if (ok) {
      const l = items.filter(x => x.id !== id);
      setItems(l);
      if (!l.length) act.close();
    }
  };
  return (
    <>
      <div className="sheet-h">
        <h3>숨긴 묶음</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <p className="muted" style={{ margin: '0 2px 10px' }}>
        다시 보이기를 누르면 이모티콘 창에 전처럼 나와요.
      </p>
      <div className="sthid">
        {items.map(x => (
          <div key={x.id} data-id={x.id}>
            <img src={x.src || undefined} alt="" />
            <span>
              <b>{x.name}</b>
              <small className="muted">{x.sub}</small>
            </span>
            <button type="button" className="ghost" disabled={!!busy} onClick={() => back(x.id)}>
              {busy === x.id ? '바꾸는 중…' : '다시 보이기'}
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

export function StickerPack({ m }) {
  const act = useActions();
  const [out, setOut] = useState([]),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [inf, setInf] = useState(null);
  const flip = id => {
    setErr('');
    setOut(a => (a.includes(id) ? a.filter(x => x !== id) : [...a, id]));
  };
  const cut = async () => {
    if (out.length >= m.items.length) return setErr('하나는 남겨 두어야 해요. 다 지우려면 이모티콘 창에서 삭제를 눌러 주세요.');
    setErr('');
    setBusy(true);
    const e = await act.cut(
      m.items.filter(x => !out.includes(x.id)).map(x => x.id),
      out.length,
    );
    setBusy(false);
    if (e) setErr(e);
  };
  return (
    <>
      <div className="sheet-h">
        <h3>'{m.name}' 묶음</h3>
        <button data-close="" onClick={() => act.close()}>
          ✕
        </button>
      </div>
      <PackShare homes={m.homes || []} onInfo={setInf} />
      <div className="spcut">
        <b>이모티콘 빼기</b>
        <small className="muted">뺄 것을 누르세요. 만든 뒤에는 새로 넣을 수 없어요.</small>
      </div>
      <div className="stkpick" id="spList">
        {m.items.map(x => (
          <button
            key={x.id}
            type="button"
            className={out.includes(x.id) ? 'out' : ''}
            aria-pressed={out.includes(x.id)}
            aria-label="이모티콘 빼기"
            onClick={() => flip(x.id)}
          >
            <img src={x.src} alt="" />
            {out.includes(x.id) ? <i>✕</i> : null}
          </button>
        ))}
      </div>
      {!out.length && m.giftTo && inf && inf.plan !== 'me' && !inf.given ? (
        <button className="ghost" id="spGift" style={{ width: '100%', marginTop: 8 }} disabled={busy} onClick={() => act.gift()}>
          🎁 {m.giftTo}에 선물하기
        </button>
      ) : null}
      {out.length || err ? (
        <Foot errId="spErr" err={err}>
          {out.length ? (
            <button className="primary" id="spCut" disabled={busy} onClick={cut}>
              {busy ? '빼는 중…' : `이모티콘 ${out.length}개 빼기`}
            </button>
          ) : null}
        </Foot>
      ) : null}
    </>
  );
}
