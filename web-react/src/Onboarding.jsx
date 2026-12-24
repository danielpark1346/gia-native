import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useActions } from './actions.js';

// 로그인·가입·첫 설정 화면: 설정 필요 / 초대 입장(로그인) / 새 가족 1단계(본인) · 2단계(닉네임·프로필) · 3단계(아기) / 가족 초대 / 초대받은 사람 닉네임.
// 화면 전환은 앱이 정하고(m.cur), 입력값·인증 진행·목록은 여기서 들고 있음. 서버 일은 act.*가 함.

const onlyDigits = s => String(s || '').replace(/\D/g, '');
const sendErrText = m => {
  m = String(m || '').toLowerCase();
  return m.includes('rate') || m.includes('limit') || m.includes('many')
    ? '너무 자주 요청했어요. 잠시 후 다시 시도해주세요.'
    : '문자 발송에 실패했어요. 잠시 후 다시 시도해주세요.';
};
const verifyErrText = (m, raw) => {
  m = String(m || '').toLowerCase();
  return m.includes('expired')
    ? '인증번호가 만료됐어요. 다시 받아주세요.'
    : m.includes('invalid') || m.includes('token') || m.includes('wrong')
      ? '인증번호가 맞지 않아요.'
      : '인증 실패: ' + raw;
};
const PEN = sz => ({
  fontFamily: "'Nanum Pen Script',cursive",
  fontSize: sz,
  lineHeight: 1.15,
  color: 'var(--ink)',
  fontWeight: 400,
  display: 'inline-block',
  marginBottom: 2,
});

/* ----- 전화번호 인증 (인증받기 → 6자리 → 확인). 재전송은 3분 뒤 ----- */
function usePhoneVerify(setErr, kind) {
  const act = useActions();
  const phoneRef = useRef(null),
    codeRef = useRef(null);
  const [st, setSt] = useState({ open: false, hint: false, verified: false, note: null, sending: false, left: null, verifying: false });
  const set = o => setSt(s => ({ ...s, ...o }));
  const tm = useRef(null);
  useEffect(() => () => clearInterval(tm.current), []);
  const countdown = secs => {
    clearInterval(tm.current);
    let s = Math.max(1, Math.ceil(secs));
    set({ left: s });
    tm.current = setInterval(() => {
      s--;
      if (s <= 0) {
        clearInterval(tm.current);
        set({ left: 0 });
      } else set({ left: s });
    }, 1000);
  };
  const phone = () => {
    let d = onlyDigits(phoneRef.current && phoneRef.current.value);
    if (d.startsWith('82')) d = '0' + d.slice(2).replace(/^0+/, '');
    return d;
  }; // 아이폰 자동 입력(+82 10-…)도 010…으로
  const send = async () => {
    setErr('');
    if (phone().length < 10) {
      setErr('전화번호를 정확히 입력해주세요.');
      return;
    }
    set({ sending: true });
    const r = await act.otpSend(phone());
    if (r && r.error != null) {
      setErr(sendErrText(r.error));
      set({ sending: false });
      return;
    }
    set({ open: true, hint: true, sending: false });
    countdown(180);
    setTimeout(() => codeRef.current && codeRef.current.focus(), 0);
  };
  const vBusy = useRef(false); // 자동 입력이 글자 입력을 여러 번 알려도 확인은 한 번만(같은 번호를 두 번 보내면 두 번째가 실패로 뜸)
  const verify = async () => {
    if (vBusy.current) return;
    vBusy.current = true;
    try {
      setErr('');
      set({ verifying: true });
      const r = await act.otpVerify(phone(), ((codeRef.current && codeRef.current.value) || '').trim(), kind);
      if (r && r.error != null) {
        setErr(verifyErrText(r.error, r.error));
        set({ verifying: false });
        return;
      }
      set({ verified: true, verifying: false, note: (r && r.note) || null });
    } finally {
      vBusy.current = false;
    }
  };
  const reset = () => {
    clearInterval(tm.current);
    setSt({ open: false, hint: false, verified: false, note: null, sending: false, left: null, verifying: false });
    if (phoneRef.current) phoneRef.current.value = '';
    if (codeRef.current) codeRef.current.value = '';
  };
  const sendLabel =
    st.left == null ? '인증받기' : st.left > 0 ? `재전송 (${Math.floor(st.left / 60)}:${String(st.left % 60).padStart(2, '0')})` : '재전송';
  return { st, phone, phoneRef, codeRef, send, verify, reset, sendLabel, sendDisabled: st.sending || (st.left != null && st.left > 0) };
}
// 전화번호 칸 + 인증번호 칸 (id는 기존 그대로: 초대 입장 g*, 새 가족 c*)
function PhoneVerify({ v, ids, notes }) {
  return (
    <>
      <div className="pwbox">
        <input id={ids.phone} type="tel" inputMode="numeric" placeholder="010-1234-5678" required ref={v.phoneRef} />
        <button type="button" className="pweye" id={ids.send} disabled={v.sendDisabled} onClick={v.send}>
          {v.sendLabel}
        </button>
      </div>
      <div id={ids.wrap} className={v.st.open || v.st.verified ? undefined : 'hidden'} style={{ marginTop: 8 }}>
        {v.st.verified ? (
          <>
            <div className="ok-line">✅ 인증되었습니다</div>
            {notes && v.st.note ? notes(v.st.note) : null}
          </>
        ) : (
          <>
            <label>인증번호</label>
            <div className="pwbox">
              <input
                id={ids.code}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6자리 숫자"
                maxLength={6}
                ref={v.codeRef}
                onInput={e => {
                  if (onlyDigits(e.target.value).length >= 6 && !v.st.verifying) v.verify();
                }}
              />
              <button type="button" className="pweye" id={ids.verify} disabled={v.st.verifying} onClick={v.verify}>
                확인
              </button>
            </div>
            <small className="muted" id={ids.hint}>
              {v.st.hint ? (
                <>
                  문자로 받은 <b>인증번호</b>를 입력해주세요.
                </>
              ) : null}
            </small>
          </>
        )}
      </div>
    </>
  );
}
// 프로필 사진 고르기 (선택)
function AvPick({ id, file, setFile }) {
  const ref = useRef(null);
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div className="ob-avwrap">
      <button type="button" className={'ob-av' + (file ? ' has' : '')} id={id + 'AvBtn'} onClick={() => ref.current && ref.current.click()}>
        <span id={id + 'AvPrev'}>{url ? <img src={url} alt="" /> : '＋'}</span>
      </button>
      <small>프로필 사진 (선택)</small>
      <input
        type="file"
        id={id + 'AvFile'}
        accept="image/*"
        hidden
        ref={ref}
        onChange={e => {
          const f = e.target.files[0];
          if (f) setFile(f);
        }}
      />
    </div>
  );
}
/* 약관 동의 묶음: 전체 동의 + 필수 2개 + 선택 1개(광고성 정보). 가입 화면과 '처음 들어왔을 때 동의' 창에서 같이 씀
   나모(AI)는 이용약관 제13조에 있고, 무엇을 보내는지는 나모를 처음 열 때 한 번 알려 줌(Ai.jsx AiConsent)
   v: { agPriv, agTerms, agAd }, set(patch), legal(doc) */
export function ConsentBox({ v, set, legal, idp = '' }) {
  const all = v.agPriv && v.agTerms && v.agAd;
  const row = (id, k, label, doc, need) => (
    <label key={k} className="ag-row">
      <input type="checkbox" id={idp + id} checked={!!v[k]} onChange={e => set({ [k]: e.target.checked })} />
      <span>
        {need ? <b className="ag-need">[필수]</b> : <b className="ag-opt">[선택]</b>}{' '}
        {doc ? (
          <>
            <span
              id={idp + id + 'Link'}
              className="ag-link"
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                legal(doc);
              }}
            >
              {label}
            </span>
            에 동의합니다
          </>
        ) : (
          label
        )}
      </span>
    </label>
  );
  return (
    <div className="ag-box">
      <label className="ag-row ag-all">
        <input
          type="checkbox"
          id={idp + 'agAll'}
          checked={all}
          onChange={e => {
            const c = e.target.checked;
            set({ agPriv: c, agTerms: c, agAd: c });
          }}
        />
        <span>
          <b>전체 동의</b> <small className="muted">(선택 항목 포함)</small>
        </span>
      </label>
      {row('agPriv', 'agPriv', '개인정보처리방침', 'privacy', true)}
      {row('agTerms', 'agTerms', '이용약관', 'terms', true)}
      {row('agAd', 'agAd', '이벤트·공동구매 광고 알림 받기', null, false)}
      <p className="muted ag-note">선택 항목은 동의하지 않아도 되고, 설정 › 알림에서 바꿀 수 있어요.</p>
    </div>
  );
}
// 처음 들어왔을 때 동의 기록이 없으면(초대로 들어온 사람·예전 가입자) 한 번 받는 창
export function ConsentSheet({ m }) {
  const act = useActions();
  const [v, setV] = useState({ agPriv: false, agTerms: false, agAd: false }),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  const ok = async () => {
    if (!v.agPriv || !v.agTerms) {
      setErr('필수 항목에 동의해주세요.');
      return;
    }
    setBusy(true);
    const e = await act.save(v);
    if (e) {
      setErr(e);
      setBusy(false);
    }
  };
  return (
    <div id="consentBox">
      <div className="sheet-h">
        <h3>📄 서비스 이용 동의</h3>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        Gia를 계속 쓰려면 아래 필수 항목에 동의해주세요.
      </p>
      <ConsentBox v={v} set={p => setV(o => ({ ...o, ...p }))} legal={act.legal} idp="cs" />
      <div className="err">{err}</div>
      <button className="primary" id="csOk" disabled={busy} onClick={ok}>
        동의하고 계속하기
      </button>
    </div>
  );
}

const Sec = ({ id, cur, children }) => (
  <section id={'s-' + id} className={'screen' + (cur === id ? '' : ' hidden')}>
    {children}
  </section>
);

const joinErr = (r, c) => {
  const m = String(r.error);
  return r.noSession || m.includes('phone_not_verified')
    ? '전화번호 인증을 먼저 해주세요.'
    : m.includes('bad_code')
      ? '초대코드가 맞지 않아요. 코드를 다시 확인해주세요.'
      : m.includes('not_invited')
        ? c
          ? '이 코드로는 들어갈 수 없어요. 가족에게 새 초대코드를 받아 주세요.'
          : '이 번호로 온 초대가 없어요.'
        : m.includes('too_many')
          ? '시도가 너무 많아요. 10분 후 다시 시도해주세요.'
          : '접속에 실패했어요: ' + m;
};
// 가족 초대코드 칸 (가입 화면·스페이스가 없는 화면에서 같이 씀)
const CodeIn = ({ id, v, set }) => (
  <input
    id={id}
    type="text"
    placeholder="예: 835CF6"
    autoCapitalize="characters"
    autoCorrect="off"
    autoComplete="off"
    spellCheck="false"
    maxLength={6}
    style={{ textTransform: 'uppercase' }}
    value={v}
    onChange={e => set(e.target.value)}
  />
);
/* ===== 첫 화면: 번호 인증 → 약관 동의 → (선택) 가족 초대코드 → 가입하고 입장하기 ===== */
function Gate({ cur }) {
  const act = useActions();
  const [err, setErr] = useState(''),
    [busy, setBusy] = useState(false),
    [code, setCode] = useState(''),
    [old, setOld] = useState(false),
    [g, setG] = useState({ agPriv: false, agTerms: false, agAd: false });
  const v = usePhoneVerify(setErr, 'gate');
  const enter = async was => {
    setErr('');
    setBusy(true);
    const c = code.trim().toUpperCase() || null,
      r = await act.join({ phone: v.phone(), code: c, agree: was ? null : g });
    if (r && r.error != null) setErr(joinErr(r, c));
    setBusy(false); // 들어간 뒤 로그아웃해서 이 화면으로 돌아와도 버튼이 잠겨 있지 않게
  };
  const submit = e => {
    e.preventDefault();
    setErr('');
    if (!v.st.verified) return setErr('전화번호 인증을 먼저 해주세요.');
    if (!old && (!g.agPriv || !g.agTerms)) return setErr('필수 항목(개인정보처리방침·이용약관)에 동의해주세요.');
    enter(old);
  };
  // 이미 가입한(동의한) 사람은 문자 인증만 하면 바로 들어감
  const tried = useRef(false);
  useEffect(() => {
    if (!v.st.verified) {
      tried.current = false;
      return;
    }
    if (tried.current) return;
    tried.current = true;
    (async () => {
      setBusy(true);
      const k = await act.known();
      setBusy(false);
      if (k && k.agreed) {
        setOld(true);
        if (!code.trim()) enter(true);
      }
    })();
  }, [v.st.verified]);
  return (
    <Sec id="gate" cur={cur}>
      <div className="gate-side desk-only" aria-hidden="true">
        <div className="gs-brand">
          <img src="icons/gia-192.png" alt="" />
          <b className="wordmark">Gia</b>
        </div>
        <h2>
          <em>지</em>금, 우리
          <br />
          <em>아</em>이는?
        </h2>
        <p>지아 아빠가 만든 우리 가족만의 육아 SNS</p>
        <ul>
          <li>
            <span>📸</span>사진·영상은 찍은 날짜대로 가족 앨범에
          </li>
          <li>
            <span>🍼</span>수유·수면·이유식 기록을 온 가족이 함께
          </li>
          <li>
            <span>🔒</span>게시물마다 볼 사람을 직접 골라요
          </li>
        </ul>
      </div>
      <div className="gate">
        <img
          src="icons/gia-192.png"
          alt="Gia"
          style={{ width: 96, height: 96, borderRadius: 24, marginBottom: 18, boxShadow: '0 12px 44px rgba(255,79,139,.38)' }}
        />
        <p style={{ marginTop: 0 }}>
          <b style={PEN(30)}>
            지아 아빠가 만든
            <br />
            우리 가족 첫 육아 SNS
          </b>
          <br />
          <span style={{ color: 'var(--sub)' }}>
            아기의 오늘을 남기고,
            <br />
            사진은 믿는 가족끼리만 함께 봐요.
          </span>
        </p>
        <form id="gateForm" autoComplete="off" onSubmit={submit}>
          <label>
            전화번호{' '}
            <span className="muted" style={{ fontWeight: 400 }}>
              (문자 인증)
            </span>
          </label>
          <PhoneVerify v={v} ids={{ phone: 'gPhone', send: 'gSend', wrap: 'gCodeWrap', code: 'gCodeNum', verify: 'gVerify', hint: 'gCodeHint' }} />
          <label>
            가족 초대코드{' '}
            <span className="muted" style={{ fontWeight: 400 }}>
              (선택)
            </span>
          </label>
          <CodeIn id="gCode" v={code} set={setCode} />
          <small className="muted gate-hint" id="gInvHint">
            코드가 없으면 비워 두세요. 가입한 뒤에 넣어도 돼요.
          </small>
          {old ? null : (
            <ConsentBox
              v={g}
              set={o => {
                setErr('');
                setG(x => ({ ...x, ...o }));
              }}
              legal={act.legal}
              idp="g"
            />
          )}
          <div className="err" id="gErr">
            {err}
          </div>
          <button className="primary" id="gGo" style={{ marginTop: 10 }} disabled={busy}>
            {busy ? '들어가는 중…' : old ? '입장하기' : '가입하고 입장하기'}
          </button>
        </form>
        <div style={{ marginTop: 20, textAlign: 'center', fontSize: 'calc(11px*var(--fz,1))', color: 'var(--sub)', opacity: 0.5, lineHeight: 1.6 }}>
          {' © BONDI · '}
          <span id="lgPriv" style={{ textDecoration: 'underline', cursor: 'pointer' }} onClick={() => act.legal('privacy')}>
            개인정보처리방침
          </span>{' '}
          <span style={{ opacity: 0.5 }}>|</span>{' '}
          <span id="lgTerms" style={{ textDecoration: 'underline', cursor: 'pointer' }} onClick={() => act.legal('terms')}>
            이용약관
          </span>
        </div>
      </div>
    </Sec>
  );
}

/* ===== 회원이지만 들어갈 스페이스가 없는 사람 (방금 가입했거나, 내보내졌거나, 아직 초대를 못 받음) ===== */
function Lost({ cur, phone }) {
  const act = useActions(),
    [busy, setBusy] = useState(''),
    [code, setCode] = useState(''),
    [err, setErr] = useState('');
  const go = async e => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c) return setErr('가족에게 받은 초대코드를 넣어 주세요.');
    setErr('');
    setBusy('code');
    const r = await act.enterCode(c);
    setBusy('');
    if (r && r.error != null) setErr(joinErr(r, c));
  };
  return (
    <Sec id="lost" cur={cur}>
      <div className="gate">
        <div className="hero">🏡</div>
        <h1>스페이스가 없습니다</h1>
        <p>
          스페이스를 새로 만들거나
          <br />
          가족에게 받은 초대코드로 들어갈 수 있어요.
        </p>
        <form id="lostForm" autoComplete="off" onSubmit={go}>
          <button type="button" className="primary" id="loCreate" disabled={!!busy} onClick={() => act.newSpace()}>
            스페이스 만들기
          </button>
          <div className="gate-or">
            <span>또는</span>
          </div>
          <label>가족 초대코드</label>
          <CodeIn
            id="loCodeIn"
            v={code}
            set={x => {
              setCode(x);
              setErr('');
            }}
          />
          <div className="err" id="loErr">
            {err}
          </div>
          <button className="ghost" id="loCode" style={{ width: '100%', marginTop: 8 }} disabled={!!busy}>
            {busy === 'code' ? '들어가는 중…' : '가족코드로 입장하기'}
          </button>
        </form>
        <div className="lostlinks">
          <button
            type="button"
            id="loAgain"
            disabled={!!busy}
            onClick={async () => {
              setBusy('again');
              await act.recheck();
              setBusy('');
            }}
          >
            {busy === 'again' ? '확인하는 중…' : '받은 초대 확인'}
          </button>
          <button type="button" id="loOther" onClick={() => act.otherPhone()}>
            다른 번호로 로그인
          </button>
          <button type="button" id="loDel" onClick={() => act.deleteAccount()}>
            회원 탈퇴
          </button>
        </div>
        {phone ? <small className="muted">{phone} 번호로 가입되어 있어요</small> : null}
      </div>
    </Sec>
  );
}

/* ===== 새 가족 만들기: 1단계 본인 → 2단계 닉네임·프로필 → 3단계 아기 → 가족 초대 ===== */
const FRESH = () => ({ real: '', role: null, agPriv: false, agTerms: false, agAd: false, nick: '', av: null, babies: [] });
// acct: 이미 가입한 사람이 '스페이스 만들기'를 누른 경우 { phone, real, nick } → 번호 인증·약관·이름을 다시 묻지 않음
function CreateFlow({ cur, resetN, acct }) {
  const act = useActions();
  const [f, setF] = useState(FRESH),
    set = o => setF(s => ({ ...s, ...o }));
  const [err, setErr] = useState(''),
    [wcErr, setWcErr] = useState(''),
    [err2, setErr2] = useState(''),
    [busy, setBusy] = useState(false);
  const v = usePhoneVerify(setErr, 'create');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setF({ ...FRESH(), real: (acct && acct.real) || '', nick: (acct && acct.nick) || '' });
    setErr('');
    setWcErr('');
    setErr2('');
    setBusy(false);
    v.reset();
  }, [resetN]); // 새 스페이스 만들기: 처음부터
  const next1 = e => {
    e.preventDefault();
    setErr('');
    const real = f.real.trim();
    if (!real) {
      setErr('본인 실명을 입력해주세요.');
      return;
    }
    if (!f.role) {
      setErr('엄마·아빠 중에서 선택해주세요.');
      return;
    }
    if (acct) return act.show(acct.nick ? 'baby' : 'welcome');
    if (!v.st.verified) {
      setErr('전화번호 인증을 먼저 해주세요.');
      return;
    }
    if (!f.agPriv || !f.agTerms) {
      setErr('필수 항목(개인정보처리방침·이용약관)에 동의해주세요.');
      return;
    }
    act.show('welcome');
  };
  const next2 = e => {
    e.preventDefault();
    if (!f.nick.trim()) {
      setWcErr('닉네임을 입력해주세요.');
      return;
    }
    setWcErr('');
    act.show('baby');
  };
  const create = async e => {
    e.preventDefault();
    if (!acct && !v.st.verified) {
      setErr2('전화번호 인증을 먼저 해주세요.');
      return;
    }
    if (!f.babies.length) {
      setErr2('＋ 아기 추가를 눌러 한 명 이상 등록해주세요.');
      return;
    }
    setBusy(true);
    setErr2('');
    const r = await act.createFamily({
      keep: !!acct,
      phone: acct ? acct.phone : v.phone(),
      role: f.role,
      real: f.real.trim() || null,
      nick: f.nick.trim(),
      av: f.av,
      babies: f.babies,
      marketing: !!f.agAd,
    });
    if (r && r.error != null) {
      const m = String(r.error);
      setErr2(
        m.includes('already_has_space')
          ? '이미 내 스페이스가 있어요. 기존 스페이스에서 아기를 추가해주세요.'
          : m.includes('already_member')
            ? '이미 가족에 속해 있어요.'
            : m.includes('phone_not_verified')
              ? '전화번호 인증을 먼저 해주세요.'
              : m.includes('need_real_name')
                ? '본인 실명을 입력해주세요.'
                : m.includes('need_name')
                  ? '아기 이름을 입력해주세요.'
                  : '가족 생성 실패: ' + m,
      );
      setBusy(false);
      return;
    }
    setBusy(false);
  };
  const ok = !!(f.role && (acct || v.st.verified) && f.babies.length);
  const regNote = n => (
    <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', marginTop: 6, color: '#E8893B' }}>
      {n === 'space' ? (
        <>
          이미 이 번호로 만든 가족이 있어요. 새로 만들면 또 다른 가족이 생겨요. 기존 가족으로 들어가려면 <b>‹ 이미 초대받았어요(참여하기)</b>를
          눌러주세요.
        </>
      ) : (
        <>
          이미 가입된 번호예요. 초대받은 가족으로 들어가려면 <b>‹ 참여하기</b>를 눌러주세요.
        </>
      )}
    </p>
  );
  return (
    <>
      <Sec id="create" cur={cur}>
        <div className="gate">
          <img
            src="icons/gia-192.png"
            alt="Gia"
            style={{ width: 84, height: 84, borderRadius: 21, marginBottom: 14, boxShadow: '0 10px 36px rgba(255,79,139,.34)' }}
          />
          <p style={{ marginTop: 0 }}>
            <b style={PEN(28)}>우리 가족 SNS를 시작해요</b>
            <br />
            <span style={{ color: 'var(--sub)' }}>{acct ? '아기에게 나는 누구인가요?' : '먼저 본인 정보를 입력해주세요.'}</span>
          </p>
          <form id="createForm" autoComplete="off" onSubmit={next1}>
            {acct && acct.real ? null : (
              <>
                <label>본인 실명</label>
                <input id="cReal" maxLength={20} placeholder="홍길동" required value={f.real} onChange={e => set({ real: e.target.value })} />
              </>
            )}
            <label>나는</label>
            <div className="segpick" id="cRole">
              {[
                ['mom', '🤱 엄마'],
                ['dad', '🧑 아빠'],
              ].map(([r, t]) => (
                <button key={r} type="button" data-r={r} className={'spk' + (f.role === r ? ' on' : '')} onClick={() => set({ role: r })}>
                  {t}
                </button>
              ))}
            </div>
            {acct ? null : (
              <>
                <label>
                  내 전화번호{' '}
                  <span className="muted" style={{ fontWeight: 400 }}>
                    (인증 필요)
                  </span>
                </label>
                <PhoneVerify
                  v={v}
                  ids={{ phone: 'cPhone', send: 'cSend', wrap: 'cCodeWrap', code: 'cCode', verify: 'cVerify', hint: 'cCodeHint' }}
                  notes={regNote}
                />
                <ConsentBox v={f} set={set} legal={act.legal} />
              </>
            )}
            <div className="err" id="cErr">
              {err}
            </div>
            <button className="primary" id="cNext1" style={{ marginTop: 12 }}>
              다음
            </button>
            <button type="button" className="ghost" id="cBack" style={{ marginTop: 8 }} onClick={() => act.show(acct ? 'lost' : 'gate')}>
              {acct ? '← 이전' : '← 이미 초대받았어요 (참여하기)'}
            </button>
          </form>
        </div>
      </Sec>
      <Sec id="welcome" cur={cur}>
        <div className="gate">
          <div className="hero">🎉</div>
          <h1>본인 프로필을 설정해요</h1>
          <p>
            가족들이 알아볼 수 있게
            <br />
            닉네임과 프로필 사진을 정해주세요.
          </p>
          <form id="welcomeForm" onSubmit={next2}>
            <AvPick id="wc" file={f.av} setFile={av => set({ av })} />
            <label>
              내 닉네임{' '}
              <span className="muted" style={{ fontWeight: 400 }}>
                (가족에게 보이는 호칭)
              </span>
            </label>
            <input
              id="wcNick"
              maxLength={20}
              placeholder={f.role === 'mom' ? '예: 지아 엄마' : '예: 지아 아빠'}
              autoComplete="off"
              value={f.nick}
              onChange={e => set({ nick: e.target.value })}
            />
            <div className="err" id="wcErr">
              {wcErr}
            </div>
            <button className="primary" style={{ marginTop: 10 }}>
              다음
            </button>
          </form>
        </div>
      </Sec>
      <Sec id="baby" cur={cur}>
        <div className="gate">
          <div className="hero">👶</div>
          <h1>아기 프로필</h1>
          <p>
            우리 아기를 등록해 주세요.
            <br />
            아직 태어나기 전이어도 괜찮아요.
          </p>
          <form id="babyForm" autoComplete="off" onSubmit={create}>
            <div id="obBabyList">
              {f.babies.length ? (
                <div className="smlist">
                  {f.babies.map((b, i) => (
                    <div key={i} className="smrow" style={{ cursor: 'default' }}>
                      <img src={b.img} style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', flex: 'none' }} />
                      <span className="smtx">
                        <b>{(b.sur || '') + b.first}</b>
                        <small>
                          {b.due ? `🤰 예정일 ${b.due}` : b.birth || ''}
                          {b.gender ? (b.gender === 'M' ? ' · 남아' : ' · 여아') : b.due ? ' · 성별은 아직 몰라요' : ''}
                        </small>
                      </span>
                      <button
                        type="button"
                        className="ghost cbDel"
                        data-i={i}
                        style={{ flex: 'none', padding: '7px 11px' }}
                        onClick={() => set({ babies: f.babies.filter((_, j) => j !== i) })}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ textAlign: 'center', padding: '16px 0', fontSize: 'calc(13px*var(--fz,1))' }}>
                  아직 등록된 아기가 없어요.
                  <br />
                  아래 ＋ 아기 추가를 눌러주세요.
                </p>
              )}
            </div>
            <button
              type="button"
              className="ghost"
              id="obAddBaby"
              style={{ width: '100%', marginTop: 4 }}
              onClick={() => act.addBaby(b => setF(s => ({ ...s, babies: [...s.babies, b] })))}
            >
              ＋ 아기 추가{' '}
              <span className="muted" style={{ fontWeight: 400, fontSize: 'calc(12px*var(--fz,1))' }}>
                (쌍둥이·형제자매는 더 추가)
              </span>
            </button>
            <div className="err" id="cErr2">
              {err2}
            </div>
            <button className="primary" id="cGo" style={{ marginTop: 12 }} disabled={busy || !ok}>
              가족 만들기
            </button>
            <button
              type="button"
              className="ghost"
              id="cBabyBack"
              style={{ marginTop: 8 }}
              onClick={() => act.show(acct && acct.nick ? 'create' : 'welcome')}
            >
              ← 이전
            </button>
          </form>
        </div>
      </Sec>
    </>
  );
}

/* ===== 가족 초대 (새 가족 마지막 단계) ===== */
function Invite({ cur, n }) {
  const act = useActions();
  const phoneRef = useRef(null);
  const [label, setLabel] = useState(''),
    [chon, setChon] = useState('2'),
    [side, setSide] = useState('P'),
    [list, setList] = useState([]),
    [err, setErr] = useState('');
  useEffect(() => {
    setList([]);
  }, [n]); // 가족을 새로 만들 때마다 명단 비움
  const sideL = s => (s === 'P' ? '아빠쪽' : s === 'M' ? '엄마쪽' : '양쪽');
  const add = async () => {
    const phone = onlyDigits(phoneRef.current && phoneRef.current.value);
    setErr('');
    if (phone.length < 10) {
      setErr('전화번호를 정확히 입력해주세요.');
      return;
    }
    if (list.some(x => x.phone === phone)) {
      setErr('이미 추가된 번호예요.');
      return;
    }
    const par = chon === '0m' || chon === '0d',
      c = par ? 0 : +chon || 2,
      row = { phone, label: label.trim() || null, chon: c, side: c === 0 ? 'B' : side || 'B', kind: par ? (chon === '0m' ? 'mom' : 'dad') : null };
    const e = await act.addInvite(row);
    if (e) {
      setErr('추가 실패: ' + e);
      return;
    }
    setList(l => [...l, row]);
    if (phoneRef.current) phoneRef.current.value = '';
    setLabel('');
  };
  const pick = async () => {
    const r = await act.pickContact();
    if (!r) return;
    if (r.phone && phoneRef.current) phoneRef.current.value = act.fmtPhone(r.phone);
    if (r.name) setLabel(r.name);
  };
  return (
    <Sec id="invite" cur={cur}>
      <div className="gate">
        <div className="hero">👨‍👩‍👧</div>
        <h1>가족을 초대해요</h1>
        <p>
          초대할 가족의 전화번호를 등록해주세요.
          <br />
          초대받은 가족은 <b>본인 번호 인증</b>으로 입장해요.
          <br />
          <span className="muted">나중에 설정에서도 할 수 있어요.</span>
        </p>
        <form id="inviteForm" autoComplete="off" onSubmit={e => e.preventDefault()}>
          <label>
            가족 초대{' '}
            <span className="muted" style={{ fontWeight: 400 }}>
              (선택)
            </span>
          </label>
          <div className="row">
            <input id="obPhone" type="tel" inputMode="numeric" placeholder="010-0000-0000" ref={phoneRef} />
            <button
              type="button"
              className="ghost"
              id="obPick"
              title="연락처에서 불러오기"
              style={{ flex: '0 0 auto', padding: '0 14px', fontSize: 'calc(20px*var(--fz,1))' }}
              onClick={pick}
            >
              📇
            </button>
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <input id="obLabel" placeholder="관계·호칭 (예: 외할머니)" value={label} onChange={e => setLabel(e.target.value)} />
          </div>
          <label style={{ marginTop: 8 }}>
            공개 단계{' '}
            <span className="muted" style={{ fontWeight: 400, fontSize: 'calc(12px*var(--fz,1))' }}>
              (볼 수 있는 사진 범위)
            </span>
          </label>
          <select id="obChon" value={chon} onChange={e => setChon(e.target.value)}>
            <option value="0m">👩 엄마 (배우자 · 관리자)</option>
            <option value="0d">👨 아빠 (배우자 · 관리자)</option>
            <option value="1">가족 (가장 가까운 가족)</option>
            <option value="2">친척 (할머니·삼촌 등)</option>
            <option value="99">친구 (모두 공개)</option>
          </select>
          <div id="obSideBox" style={{ marginTop: 6, ...(chon === '0m' || chon === '0d' ? { display: 'none' } : {}) }}>
            <label>아빠쪽 / 엄마쪽</label>
            <select id="obSide" value={side} onChange={e => setSide(e.target.value)}>
              <option value="P">👨 아빠쪽</option>
              <option value="M">👩 엄마쪽</option>
            </select>
          </div>
          <button type="button" className="ghost" id="obAdd" style={{ width: '100%', marginTop: 8 }} onClick={add}>
            ＋ 초대 명단에 추가
          </button>
          <div id="obList" className="ob-list">
            {list.map((x, i) => (
              <div key={x.phone} className="ob-row">
                <b>{x.label || act.fmtPhone(x.phone)}</b>
                <small>
                  {act.fmtPhone(x.phone)} · {x.chon === 0 && x.kind ? (x.kind === 'mom' ? '엄마' : '아빠') : act.chonName(x.chon)}
                  {x.chon === 0 ? '' : ' · ' + sideL(x.side)}
                </small>
                <button
                  type="button"
                  data-rm={i}
                  onClick={async () => {
                    await act.rmInvite(x.phone);
                    setList(l => l.filter(y => y !== x));
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className="err" id="obErr">
            {err}
          </div>
          <button type="button" className="primary" id="obDone" style={{ marginTop: 12 }} onClick={() => act.finish()}>
            시작하기
          </button>
          <button type="button" className="ghost" id="obSkip" style={{ marginTop: 8 }} onClick={() => act.finish()}>
            나중에 하기
          </button>
        </form>
      </div>
    </Sec>
  );
}

/* ===== 초대받은 사람: 실명·닉네임 ===== */
function Nick({ cur, nk }) {
  const act = useActions();
  const [nick, setNick] = useState(''),
    [real, setReal] = useState(''),
    [av, setAv] = useState(null),
    [err, setErr] = useState('');
  useEffect(() => {
    if (nk) setNick(nk.label || '');
  }, [nk && nk.n]); // 초대 때 정해둔 호칭을 미리 채움
  const submit = async e => {
    e.preventDefault();
    const n = nick.trim();
    if (!n) return;
    const r = real.trim();
    if (!r) {
      setErr('본인 실명을 입력해주세요.');
      return;
    }
    const res = await act.saveNick({ nick: n, real: r, av }, () => setErr('프로필 사진 올리는 중...'));
    setErr(res ? '저장 실패: ' + res : '');
  };
  return (
    <Sec id="nick" cur={cur}>
      <div className="gate">
        <div className="hero">🙌</div>
        <h1>환영해요!</h1>
        <p>
          가족들이 알아볼 수 있게
          <br />
          이름과 닉네임을 알려주세요.
          <br />
          <b style={{ color: 'var(--accent)' }} id="nickChon">
            {nk ? nk.chonText : ''}
          </b>
        </p>
        <form id="nickForm" onSubmit={submit}>
          <AvPick id="nck" file={av} setFile={setAv} />
          <label>본인 실명</label>
          <input id="nickReal" maxLength={20} placeholder="홍길동" required value={real} onChange={e => setReal(e.target.value)} />
          <label style={{ marginTop: 12 }}>
            닉네임{' '}
            <span className="muted" style={{ fontWeight: 400 }}>
              (가족에게 보이는 호칭)
            </span>
          </label>
          <input
            id="nickIn"
            maxLength={20}
            placeholder={(nk && nk.label) || '예: 외할머니, 큰삼촌'}
            required
            value={nick}
            onChange={e => setNick(e.target.value)}
          />
          <div className="chips" id="nickChips" />
          <div className="err" id="nErr">
            {err}
          </div>
          <button className="primary" id="nickGo" style={{ marginTop: 10 }}>
            {nk && nk.solo ? '다음' : '시작하기'}
          </button>
        </form>
      </div>
    </Sec>
  );
}

export function Screens({ m }) {
  // 앱 본 화면(#s-app)은 로그인 화면들과 번갈아 보임
  useLayoutEffect(() => {
    const app = document.getElementById('s-app');
    if (app) app.classList.toggle('hidden', m.cur !== 'app');
  }, [m.cur]);
  return (
    <>
      <Sec id="setup" cur={m.cur}>
        <div className="gate">
          <div className="hero">🔧</div>
          <h1>설정이 필요해요</h1>
          <p>
            index.html 상단의 <b>SUPABASE_ANON_KEY</b> 에<br />
            Supabase 대시보드 → Project Settings → API 의<br />
            <b>anon / publishable key</b> 를 붙여넣어 주세요.
          </p>
        </div>
      </Sec>
      <Gate key={'g' + (m.gateN || 0)} cur={m.cur} />
      <Lost cur={m.cur} phone={(m.lost || {}).phone} />
      <CreateFlow cur={m.cur} resetN={m.reset || 0} acct={m.acct || null} />
      <Invite cur={m.cur} n={m.inviteN} />
      <Nick cur={m.cur} nk={m.nick} />
    </>
  );
}
