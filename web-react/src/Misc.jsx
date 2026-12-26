import { useState, useRef, useEffect, useLayoutEffect, Fragment } from 'react';
import { useActions } from './actions.js';
import { Avatar } from './Feed.jsx';
import { VisPicker } from './Forms.jsx';
import { babyName } from './babyName.js';

// 알림·기타 바텀시트: 알림 설정·알림함, 신고·차단, 이름 변경, 프로필 사진, 댓글 공개범위, 공구,
// 초대코드, 아이폰 안내, 알림 권유, 초대 수락, 관심온도, 모든 가족, 개발자 모드

const Close = () => {
  const act = useActions();
  return (
    <button data-close="" onClick={() => act.close()}>
      ✕
    </button>
  );
};
const H = ({ children, flex }) => (
  <div className="sheet-h">
    <h3 style={flex ? { flex: 1 } : undefined}>{children}</h3>
    <Close />
  </div>
);

/* ----- 알림 설정 ----- */
const NOTI_MSG = {
  iosWeb: (
    <>
      아이폰은 <b>홈 화면에 추가한 앱</b>에서만 알림을 받을 수 있어요.
    </>
  ),
  unsupported: '이 브라우저는 알림을 지원하지 않아요.',
  blocked: (
    <>
      알림이 차단돼 있어요. 휴대폰 <b>설정 → 앱 → 알림</b>에서 허용한 뒤 다시 열어주세요.
    </>
  ),
  active: '이 휴대폰에서 받을 알림을 고르세요. 앱을 닫아도 와요.',
  desk: '이 컴퓨터에서 받을 알림을 고르세요. Gia가 켜져 있는 동안(창을 닫아도 트레이에 있으면) Windows 알림으로 와요.',
  off: '알림이 꺼져 있어요. 아래에서 받고 싶은 알림을 켜면 바로 시작돼요.',
};
export function NotiSettings({ m }) {
  const act = useActions();
  const [on, setOn] = useState(() => Object.fromEntries(m.rows.map(r => [r.k, r.checked])));
  const [busy, setBusy] = useState({});
  const toggle = async (k, v) => {
    setOn(o => ({ ...o, [k]: v }));
    setBusy(b => ({ ...b, [k]: true }));
    const ok = await act.toggle(k, v);
    setBusy(b => ({ ...b, [k]: false }));
    if (!ok) setOn(o => ({ ...o, [k]: false }));
  };
  return (
    <>
      <H>🔔 알림 설정</H>
      <p className="muted" style={{ margin: '0 0 10px', lineHeight: 1.5 }}>
        {NOTI_MSG[m.msg]}
      </p>
      <div className="nlist">
        {m.rows.map(r => (
          <label key={r.k} className="nrow">
            <span className="nic">{r.ic}</span>
            <span className="ntx">
              <b>{r.t}</b>
              <small>{r.d}</small>
            </span>
            <input
              type="checkbox"
              className="sw"
              data-k={r.k}
              checked={!!on[r.k]}
              disabled={m.disabled || !!busy[r.k]}
              onChange={e => toggle(r.k, e.target.checked)}
            />
          </label>
        ))}
      </div>
      {m.ad ? <AdConsent m={m.ad} /> : null}
      {m.active ? (
        <button className="ghost danger" id="nAllOff" style={{ width: '100%', marginTop: 14 }} onClick={() => act.allOff()}>
          이 휴대폰 알림 모두 끄기
        </button>
      ) : null}
    </>
  );
}

// 광고성 정보 받기(선택) — 계정 단위 동의. 동의/철회 날짜를 보여줌(법: 동의 사실 확인)
function AdConsent({ m }) {
  const act = useActions();
  const [on, setOn] = useState(m.on),
    [at, setAt] = useState(m.at),
    [busy, setBusy] = useState(false);
  const flip = async v => {
    setOn(v);
    setBusy(true);
    const r = await act.ad(v);
    setBusy(false);
    if (!r) setOn(!v);
    else {
      setOn(!!r.marketing);
      setAt(r.marketing_at ? new Date(r.marketing_at).toLocaleDateString('ko-KR') : '');
    }
  };
  return (
    <div className="nlist" style={{ marginTop: 14 }}>
      <label className="nrow" id="adRow">
        <span className="nic">🎁</span>
        <span className="ntx">
          <b>
            광고성 정보 받기 <small className="muted">(선택)</small>
          </b>
          <small>공동구매·이벤트 등 광고 알림을 받아요{at ? ` · ${on ? '동의' : '철회'} ${at}` : ''}</small>
        </span>
        <input type="checkbox" className="sw" id="adSw" checked={!!on} disabled={busy} onChange={e => flip(e.target.checked)} />
      </label>
    </div>
  );
}

/* ----- 알림함 ----- */
export function NotiInbox({ m }) {
  const act = useActions();
  const [gone, setGone] = useState(() => new Set());
  const left = m.items.filter((_, i) => !gone.has(i)).length;
  return (
    <>
      <div className="sheet-h">
        <h3>🔔 알림</h3>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto' }}>
          <button
            type="button"
            className="ghost"
            id="niSet"
            style={{ padding: '6px 11px', fontSize: 'calc(13px*var(--fz,1))' }}
            onClick={() => act.settings()}
          >
            ⚙️ 설정
          </button>
          <Close />
        </span>
      </div>
      {m.items.length > 1 ? (
        <button type="button" className="ghost" id="niClear" style={{ width: '100%', marginBottom: 10 }} onClick={() => act.clearAll()}>
          모두 지우기
        </button>
      ) : null}
      {m.items.length ? (
        <div className="noti-list">
          {m.items.map((n, i) =>
            gone.has(i) ? null : (
              <div
                key={i}
                className="noti-row"
                data-i={i}
                onClick={ev => {
                  if (ev.target.closest('[data-xi]')) {
                    act.clearOne(i);
                    const g = new Set(gone);
                    g.add(i);
                    setGone(g);
                    if (left - 1 <= 0) act.close();
                    return;
                  }
                  act.open(i);
                }}
              >
                <div className="noti-tx">
                  <b>{n.title}</b>
                  <span>{n.body}</span>
                  {n.time ? <em>{n.time}</em> : null}
                </div>
                <button type="button" className="noti-x" data-xi={i} aria-label="지우기">
                  ✕
                </button>
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="empty" style={{ padding: '34px 10px' }}>
          <div className="big">🔔</div>새 알림이 없어요.
          <br />
          <small className="muted">새 소식이 여기에 모여요.</small>
        </div>
      )}
    </>
  );
}

/* ----- 사용자 신고·차단 메뉴 ----- */
export function UserActions({ m }) {
  const act = useActions();
  return (
    <div className="amenu">
      <button id="uaReport" onClick={() => act.report()}>
        🚩 신고
      </button>
      <button id="uaBlock" className="danger" onClick={() => act.block()}>
        {m.blocked ? '🚫 차단 해제' : '🚫 차단'}
      </button>
      <button data-close="" onClick={() => act.close()}>
        취소
      </button>
    </div>
  );
}

/* ----- 콘텐츠 신고 ----- */
const REASONS = ['욕설·비방·혐오 표현', '부적절·선정적 콘텐츠', '스팸·도배', '사생활 침해·초상권', '기타'];
export function Report({ m }) {
  const act = useActions();
  return (
    <>
      <H flex>🚩 신고</H>
      <div className="sec">
        <p className="muted" style={{ fontSize: 'calc(13px*var(--fz,1))', lineHeight: 1.6 }}>
          {m.label || '이 콘텐츠'}에 대한 신고 사유를 선택해주세요. 접수된 신고는 <b>24시간 이내</b> 검토돼요.
        </p>
        <div id="rpReasons" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
          {REASONS.map(r => (
            <button key={r} type="button" className="ghost rp-r" style={{ textAlign: 'left' }} onClick={() => act.pick(r)}>
              {r}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/* ----- 이름 변경 ----- */
export function Rename({ m }) {
  const act = useActions();
  const [v, setV] = useState(m.nick || '');
  const [err, setErr] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    ref.current && ref.current.focus();
  }, []);
  const [kind, setKind] = useState(m.kind || '');
  const save = async () => {
    const t = v.trim();
    if (!t) return;
    const e = await act.save(t, m.parent ? kind : undefined);
    if (e) setErr(e);
  };
  return (
    <>
      <H>이름 변경</H>
      <p className="muted">가족들에게 보이는 내 닉네임이에요.</p>
      <input ref={ref} id="renIn" maxLength={20} value={v} onChange={e => setV(e.target.value)} />
      {m.parent ? (
        <>
          <label style={{ marginTop: 12 }}>나는</label>
          <div className="seg" id="renKind">
            {[
              ['mom', '👩 엄마'],
              ['dad', '👨 아빠'],
            ].map(([k, t]) => (
              <button key={k} type="button" className={kind === k ? 'on' : undefined} onClick={() => setKind(k)}>
                {t}
              </button>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', margin: '6px 2px 0' }}>
            내 쪽 가족에게는 요청 없이 바로 메시지를 보낼 수 있어요.
          </p>
        </>
      ) : null}
      <div className="err" id="renErr">
        {err}
      </div>
      <button className="primary" id="renOk" style={{ marginTop: 8 }} onClick={save}>
        저장
      </button>
    </>
  );
}

/* ----- 프로필 사진 고르기 (✕는 프로필로 돌아감) ----- */
export function AvatarChooser({ m }) {
  const act = useActions();
  const file = useRef(null);
  return (
    <>
      <div className="sheet-h">
        <h3>📷 프로필 사진</h3>
        <button data-close="" onClick={() => act.back()}>
          ✕
        </button>
      </div>
      <button className="ghost" id="acPick" style={{ width: '100%' }} onClick={() => file.current.click()}>
        🖼️ 갤러리에서 선택
      </button>
      {m.hasPhoto ? (
        <button className="ghost" id="acDel" style={{ width: '100%', marginTop: 8 }} onClick={() => act.reset()}>
          기본 이미지로
        </button>
      ) : null}
      <input
        type="file"
        id="acFile"
        accept="image/*"
        hidden
        ref={file}
        onChange={e => {
          const f = e.target.files[0];
          if (f) act.upload(f);
        }}
      />
    </>
  );
}

/* ----- 댓글·답글 공개범위 ----- */
export function CommentVis({ m }) {
  const act = useActions();
  const [v, setV] = useState({ max_chon: m.max, vis_side: m.max <= 0 ? null : m.side || null });
  return (
    <>
      <H>{m.isReply ? '답글' : '댓글'} 공개 범위</H>
      <p className="muted" style={{ margin: '0 2px 8px' }}>
        {m.isReply ? '원댓글보다 넓게는 공개할 수 없어요.' : '게시물보다 넓게는 공개할 수 없어요.'}
      </p>
      <VisPicker id="cv" env={m.visEnv} max={m.max} side={m.side} onChange={setV} />
      <p className="muted" id="cvWho" style={{ margin: '8px 2px 0' }}>
        볼 수 있는 가족: {act.who(v.max_chon, v.vis_side).join(', ')}
      </p>
      <button className="primary" id="cvOk" style={{ marginTop: 10 }} onClick={() => act.ok(v)}>
        확인
      </button>
    </>
  );
}

/* ----- 공구 (가로로 넘기는 카드) ----- */
export function Gonggu({ m }) {
  const act = useActions();
  const rail = useRef(null);
  const [cur, setCur] = useState(m.start);
  const seen = useRef(new Set()).current;
  const onScroll = () => {
    const r = rail.current;
    if (!r) return;
    const i = Math.round(r.scrollLeft / Math.max(1, r.clientWidth));
    setCur(i);
    if (m.items[i] && !seen.has(i)) {
      seen.add(i);
      act.view(i);
    }
  };
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => {
      if (rail.current) rail.current.scrollLeft = m.start * rail.current.clientWidth;
    });
    onScroll();
    act.opened();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      <div className="sheet-h">
        <h3>
          🛍️ 지아아빠 공구{' '}
          <span className="gg-ad" style={{ verticalAlign: 'middle' }}>
            광고
          </span>
        </h3>
        <Close />
      </div>
      <div className="gg-rail" id="ggRail" ref={rail} onScroll={onScroll}>
        {m.items.map((g, i) => (
          <div key={i} className="gg-slide" data-i={i}>
            {g.img ? (
              <div className="gg-img">
                <img src={g.img} alt="" />
              </div>
            ) : null}
            <div className="gg-b">
              {g.dday ? <span className="gg-dd">{g.dday}</span> : null}
              {g.brand ? <small>{g.brand}</small> : null}
              <b>{g.title}</b>
              {g.price ? (
                <div className="gg-p">
                  {g.price.off ? <em>{g.price.off}%</em> : null}
                  <strong>{g.price.now}</strong>
                  {g.price.off ? <s>{g.price.orig}</s> : null}
                </div>
              ) : null}
              {g.descr ? <p>{g.descr}</p> : null}
              <button type="button" className="gg-buy" data-ggbuy={i} onClick={() => act.buy(i)}>
                공구 보러가기 ›
              </button>
            </div>
          </div>
        ))}
      </div>
      {m.items.length > 1 ? (
        <div className="gg-dots">
          {m.items.map((_, i) => (
            <i key={i} className={i === cur ? 'on' : ''} />
          ))}
        </div>
      ) : null}
      <p className="muted" style={{ fontSize: 'calc(11px*var(--fz,1))', textAlign: 'center', margin: '10px 0 0' }}>
        지아아빠가 직접 고른 공동구매예요 · 구매 시 판매 수수료를 받을 수 있어요
      </p>
    </>
  );
}

/* ----- 초대코드로 참여 ----- */
export function JoinByCode() {
  const act = useActions();
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    ref.current && ref.current.focus();
  }, []);
  const go = async () => {
    const c = code.trim().toUpperCase();
    setErr('');
    if (c.length < 4) return setErr('초대코드를 입력해주세요.');
    setBusy(true);
    const e = await act.join(c);
    if (e) {
      setErr(e);
      setBusy(false);
    }
  };
  return (
    <>
      <H flex>🔗 초대코드로 참여</H>
      <div className="sec">
        <p className="muted" style={{ fontSize: 'calc(13px*var(--fz,1))', lineHeight: 1.6 }}>
          가족에게 받은 <b>초대코드</b>를 입력하면 그 가족 공간에 바로 들어가요.
        </p>
        <input
          ref={ref}
          id="jcCode"
          type="text"
          placeholder="예: 835CF6"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck="false"
          maxLength={6}
          value={code}
          onChange={e => setCode(e.target.value)}
          style={{ textTransform: 'uppercase', fontSize: 'calc(22px*var(--fz,1))', letterSpacing: 3, textAlign: 'center' }}
        />
        <div className="err" id="jcErr">
          {err}
        </div>
        <button className="primary" id="jcGo" style={{ marginTop: 12 }} disabled={busy} onClick={go}>
          참여하기
        </button>
      </div>
    </>
  );
}

/* ----- 아이폰 홈 화면에 추가 안내 ----- */
export function IosGuide() {
  const act = useActions();
  const share = (
    <svg
      viewBox="0 0 24 24"
      style={{ width: 30, height: 30, stroke: '#fff', fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }}
    >
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
  return (
    <div className="ios-guide">
      <h3>아이폰 홈 화면에 추가하기</h3>
      <p className="muted" style={{ margin: '0 0 14px' }}>
        아래 순서대로 한 번만 하면 돼요. 그러면 홈 화면에 <b>지아 앱 아이콘</b>이 생겨요.
      </p>
      <div className="ig-step">
        <span className="ig-n">1</span>
        <div>
          화면 <b>맨 아래 가운데</b>에 있는
          <br />
          <b>공유 버튼</b>을 눌러요
          <div className="ig-share">
            {share}
            <em>이 모양이에요</em>
          </div>
        </div>
      </div>
      <div className="ig-step">
        <span className="ig-n">2</span>
        <div>
          메뉴를 <b>위로 넘기다</b> 보면 나오는
          <br />
          <b>‘홈 화면에 추가’</b>를 눌러요 ➕
        </div>
      </div>
      <div className="ig-step">
        <span className="ig-n">3</span>
        <div>
          오른쪽 위 <b>‘추가’</b>를 누르면 끝!
          <br />
          이제 홈 화면의 <b>지아 아이콘</b>으로 열어요
        </div>
      </div>
      <button className="primary" data-close="" style={{ marginTop: 16 }} onClick={() => act.close()}>
        알겠어요
      </button>
      <div className="ig-arrow">여기 아래쪽에 공유 버튼이 있어요 ↓</div>
    </div>
  );
}

/* ----- 알림 켜기 권유 ----- */
export function PushAsk({ m }) {
  const act = useActions();
  return (
    <div className="npush">
      <div className="bell">🔔</div>
      <h3>알림을 켜주세요</h3>
      <p>
        새 사진·영상, 댓글, 가족 메시지가 올라오면
        <br />
        바로 알려드릴게요.
      </p>
      {m.iosWeb ? (
        <p className="warn">
          아이폰은 <b>홈 화면에 추가한 앱</b>에서만 알림을 받을 수 있어요.
          <br />
          Safari 공유 버튼(□↑) → 홈 화면에 추가 후, 그 앱에서 다시 열어주세요.
        </p>
      ) : null}
      {!m.supported && !m.iosWeb ? <p className="warn">이 브라우저는 알림을 지원하지 않아요. Chrome·Safari로 열어주세요.</p> : null}
      {m.supported ? (
        <button className="primary" id="npOn" onClick={() => act.on()}>
          알림 켜기
        </button>
      ) : null}
      <button className="muted" id="npLater" style={{ marginTop: 12, padding: 8 }} onClick={() => act.later()}>
        나중에
      </button>
    </div>
  );
}

/* ----- 가족 초대 수락·거절 ----- */
export function PendingInvite({ m }) {
  const act = useActions();
  return (
    <>
      <H>💌 가족 초대</H>
      <div className="sec" style={{ textAlign: 'center' }}>
        <p style={{ fontSize: 'calc(16px*var(--fz,1))', margin: '10px 0 4px' }}>
          <b>{m.fname}네 가족 앨범</b>에서
          <br />
          당신을 <b style={{ color: 'var(--accent)' }}>{m.role}</b>(으)로 초대했어요.
        </p>
        <p className="muted" style={{ fontSize: 'calc(13px*var(--fz,1))' }}>
          수락하면 상단 전환 메뉴에서 이 가족을 오갈 수 있어요.
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button className="ghost" id="invDecline" style={{ flex: 1, padding: 11 }} onClick={() => act.decline()}>
            거절
          </button>
          <button className="primary" id="invAccept" style={{ flex: 1, padding: 11 }} onClick={() => act.accept()}>
            수락
          </button>
        </div>
        {m.count > 1 ? (
          <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', marginTop: 10 }}>
            대기 중인 초대 {m.count}건
          </p>
        ) : null}
      </div>
    </>
  );
}

/* ----- 초대 요청: 먼저 가입한 할머니·할아버지·가족이 "함께하고 싶어요"라고 보낸 것 ----- */
export function JoinAsk({ m }) {
  const act = useActions();
  return (
    <>
      <H>💌 초대 요청</H>
      <div className="sec" style={{ textAlign: 'center' }}>
        <p style={{ fontSize: 'calc(16px*var(--fz,1))', margin: '10px 0 4px' }}>
          <b>{m.who}</b> 님이
          <br />
          <b style={{ color: 'var(--accent)' }}>{m.as}</b>
          <br />
          {m.fname}의 하루를 같이 보고 싶어 해요.
        </p>
        <p className="muted" id="jaWho" style={{ fontSize: 'calc(13px*var(--fz,1))' }}>
          전화번호 끝자리 <b>{m.p4}</b> · 아는 분이 맞는지 확인해 주세요.
          <br />
          초대하면 가족에게 공개한 사진과 기록을 볼 수 있어요.
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button className="ghost" id="jaNo" style={{ flex: 1, padding: 11 }} onClick={() => act.decline()}>
            괜찮아요
          </button>
          <button className="primary" id="jaYes" style={{ flex: 1, padding: 11 }} onClick={() => act.accept()}>
            초대하기
          </button>
        </div>
        {m.count > 1 ? (
          <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', marginTop: 10 }}>
            기다리는 요청 {m.count}건
          </p>
        ) : null}
      </div>
    </>
  );
}

/* ----- 관심온도 ----- */
export function VisitHistory({ m }) {
  const act = useActions();
  const [data, setData] = useState(null); // { note: {t,c}, days: [{label, n}] }
  useEffect(() => {
    let dead = false;
    act.load().then(d => {
      if (!dead) setData(d);
    });
    return () => {
      dead = true;
    };
  }, []);
  return (
    <>
      <H>
        🌡️ {m.nick}님의 {babyName()} 관심온도
      </H>
      <div className="vh-temp" style={{ '--gc': m.band.c }}>
        <div className="vh-deg">{m.temp}°</div>
        <div className="vh-band">
          {m.band.i} {m.band.t}
        </div>
        <div className="vh-bar">
          <span style={{ width: m.temp + '%' }} />
        </div>
      </div>
      {m.badges.length ? (
        <div className="kings" style={{ justifyContent: 'center' }}>
          {m.badges.map(b => (
            <Fragment key={b.cls}>
              {' '}
              <span className={'king ' + b.cls}>
                {b.i} {b.t}
              </span>
            </Fragment>
          ))}
        </div>
      ) : null}
      <div className="vh-stat">
        <div>
          <b>{m.visits}</b>
          <small>방문 횟수</small>
        </div>
        <div>
          <b>{m.dur}</b>
          <small>머문 시간</small>
        </div>
      </div>
      <p className="vh-note" id="vhNote" style={{ textAlign: 'center', fontWeight: 700, margin: '4px 0 2px', color: data ? data.note.c : undefined }}>
        {data ? data.note.t : '불러오는 중…'}
      </p>
      <div className="slab">🏆 실시간 관심온도 랭킹</div>
      <div className="vh-rank">
        {m.rank.map((r, i) => (
          <div key={r.uid} className={'vhr ' + (r.mine ? 'mine' : '')} data-vh={r.uid} style={{ cursor: 'pointer' }} onClick={() => act.open(r.uid)}>
            <span className={'vhr-n ' + (i < 3 ? 'medal' : '')}>{['🥇', '🥈', '🥉'][i] || i + 1}</span>
            <Avatar uid={r.uid} url={r.url} name={r.av || r.name} cls="av-xs" noAct />
            <span className="vhr-name">
              {r.name}
              {r.mine ? (
                <>
                  {' '}
                  <small className="muted">(보는 중)</small>
                </>
              ) : null}
            </span>
            <span className="vhr-t" style={{ color: r.band.c }}>
              {r.band.i} {r.temp}° ›
            </span>
          </div>
        ))}
      </div>
      <div className="slab">최근 방문</div>
      <div id="vhList">
        {!data ? (
          <p className="muted" style={{ padding: '8px 2px' }}>
            불러오는 중…
          </p>
        ) : data.days.length ? (
          data.days.map(d => (
            <div key={d.label} className="vh-row">
              <span>{d.label}</span>
              <span className="muted">{d.n}번</span>
            </div>
          ))
        ) : (
          <p className="muted" style={{ padding: '8px 2px' }}>
            아직 방문 기록이 없어요.
          </p>
        )}
      </div>
    </>
  );
}

/* ----- 👑 모든 가족 보기 (개발자) ----- */
export function GodFamilies() {
  const act = useActions();
  const [st, setSt] = useState(null); // null=불러오는 중, 'err', 배열
  useEffect(() => {
    act.load().then(setSt, () => setSt('err'));
  }, []);
  const msg = t => (
    <div className="empty" style={{ padding: '24px 10px' }}>
      {t}
    </div>
  );
  return (
    <>
      <H flex>👑 모든 가족 보기</H>
      <p className="muted" style={{ fontSize: 'calc(12.5px*var(--fz,1))', lineHeight: 1.6 }}>
        읽기 전용으로 다른 가족을 둘러볼 수 있어요. 작성·수정·삭제는 불가합니다.
      </p>
      <div id="godFamList" className="smlist">
        {st === null
          ? msg('불러오는 중…')
          : st === 'err'
            ? msg('불러오기 실패')
            : !st.length
              ? msg('가족이 없어요.')
              : st.map(f => (
                  <button key={f.id} type="button" className="smrow" data-gfid={f.id} onClick={() => act.pick(f.id)}>
                    <span className="smic">👶</span>
                    <span className="smtx">
                      <b>{f.name}</b>
                      <small>{f.sub}</small>
                    </span>
                    <span className="smar">›</span>
                  </button>
                ))}
      </div>
    </>
  );
}

/* ----- 🛠 개발자 모드: 다른 촌수·쪽으로 보기 ----- */
export function DevPicker({ m: m0 }) {
  const act = useActions();
  const [m, setM] = useState(m0);
  const run = async p => {
    const n = await p;
    if (n) setM(n);
  };
  return (
    <>
      <H>🛠 개발자 모드</H>
      <p className="muted" style={{ margin: '0 0 10px' }}>
        다른 촌수·쪽 가족에게 앱이 어떻게 보이는지 확인해요. 내 화면에서만 바뀌고 실제 권한·데이터는 그대로예요.
        <br />
        고른 뒤 ✕로 닫으면 그 화면으로 둘러볼 수 있어요. 로고를 5번 누르면 원래대로 돌아와요.
      </p>
      <div id="devBody">
        <button
          className={'ghost ' + (m.god ? 'on' : '')}
          data-dc="god"
          style={{ width: '100%', marginBottom: 10, padding: 12 }}
          onClick={() => run(act.pick('god'))}
        >
          <b>👑 모든 권한</b>
          <small style={{ display: 'block', color: 'var(--sub)', fontSize: 'calc(12px*var(--fz,1))', marginTop: 2 }}>
            나만 보기 기록까지 모두 보기 · 모든 게시물·댓글·기록 수정/삭제
          </small>
        </button>
        <div className="devgrid" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
          {m.opts.map(o => (
            <button key={o.c} className={'ghost ' + (m.chon === o.c ? 'on' : '')} data-dc={o.c} onClick={() => run(act.pick(o.c))}>
              <b>{o.n}</b>
              <small>{o.who}</small>
            </button>
          ))}
        </div>
        {m.sideRow ? (
          <>
            <p className="muted" style={{ margin: '14px 0 6px' }}>
              어느 쪽 가족으로 볼까요?
            </p>
            <div className="devgrid" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
              {[
                ['B', '👪', '양쪽'],
                ['P', '👨', '아빠쪽'],
                ['M', '👩', '엄마쪽'],
              ].map(([v, i, t]) => (
                <button key={v} className={'ghost ' + (m.side === v ? 'on' : '')} data-ds={v} onClick={() => run(act.side(v))}>
                  <b>{i}</b>
                  <small>{t}</small>
                </button>
              ))}
            </div>
          </>
        ) : null}
        {m.dev ? (
          <button className="primary" id="devOff" style={{ marginTop: 12 }} onClick={() => act.off()}>
            원래대로 (개발자 모드 끄기)
          </button>
        ) : null}
      </div>
    </>
  );
}
