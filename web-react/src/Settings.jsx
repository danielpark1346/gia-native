import { Foot } from './Forms.jsx';
import { useState, useEffect, useRef } from 'react';
import { useActions } from './actions.js';

// 설정 바텀시트 (기존 settingsNav의 모든 화면). 서버 저장·공유 같은 실제 동작은 기존 앱 함수(actions)로 호출.

const Close = () => {
  const act = useActions();
  return (
    <button data-close="" onClick={() => act.close()}>
      ✕
    </button>
  );
};
const BackHead = ({ title }) => {
  const act = useActions();
  return (
    <div className="sheet-h">
      <button className="smback" id="smBack" aria-label="뒤로" onClick={() => act.back()}>
        ‹
      </button>
      <h3 style={{ flex: 1 }}>{title}</h3>
      <Close />
    </div>
  );
};
const Row = ({ id, ic, label, sub, onClick }) => (
  <button className="smrow" id={id} onClick={onClick}>
    <span className="smic">{ic}</span>
    <span className="smtx">
      <b>{label}</b>
      {sub ? <small>{sub}</small> : null}
    </span>
    <span className="smar">›</span>
  </button>
);
// 켜고 끄는 줄 (큰 글씨 모드·밝은 화면)
const Toggle = ({ id, ic, label, sub, on, onChange }) => (
  <button className="smrow" id={id} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
    <span className="smic">{ic}</span>
    <span className="smtx">
      <b>{label}</b>
      {sub ? <small>{sub}</small> : null}
    </span>
    <span className={'smsw' + (on ? ' on' : '')}>
      <i />
    </span>
  </button>
);
const Opt = ({ v, t }) => <option value={v}>{t}</option>;

/* ----- 메인 메뉴 ----- */
function Menu({ m }) {
  const act = useActions();
  const [ver, setVer] = useState(null);
  const [disp, setDisp] = useState({ bigText: m.bigText, theme: m.theme });
  const loadVer = () =>
    act
      .version()
      .then(setVer)
      .catch(() => setVer({ text: '알 수 없음' }));
  useEffect(() => {
    loadVer();
  }, []);
  return (
    <>
      <div className="sheet-h">
        <h3>⚙️ 설정</h3>
        <Close />
      </div>
      <div className="sec" style={{ paddingBottom: 6 }}>
        <div className="inv" style={{ border: 0, padding: '4px 2px' }}>
          <div className="grow">
            {m.nickname}
            <small>
              {m.phoneText} · {m.chonName} · {m.roleText}
            </small>
          </div>
        </div>
      </div>
      {m.keeper ? (
        <div className="sec gpnote" id="mKeeper" style={{ marginTop: 0, marginBottom: 8 }}>
          <b>🏡 지금은 내가 이 공간을 맡고 있어요</b>
          <small>아이 엄마·아빠를 초대하면 관리 권한이 엄마·아빠에게 넘어가요. 올린 사진과 기록은 그대로예요.</small>
          <button type="button" className="primary" id="mKeeperInv" onClick={() => act.nav('invite')}>
            엄마·아빠 초대하기
          </button>
        </div>
      ) : null}
      <div className="smlist">
        <Row id="mProfile" ic="👤" label="내 프로필" onClick={() => act.profile()} />
        {m.parent ? <Row id="mBaby" ic="👶" label="아기 프로필" sub={m.babySub} onClick={() => act.nav('babies')} /> : null}
        {m.parent ? <Row id="mInvite" ic="💌" label="가족 초대" sub="번호로 초대" onClick={() => act.nav('invite')} /> : null}
        {m.parent ? <Row id="mCode" ic="🔗" label="초대코드" sub="코드로 바로 참여" onClick={() => act.nav('invitecode')} /> : null}
        <Row id="mNoti" ic="🔔" label="알림 설정" onClick={() => act.noti()} />
        {m.widget ? <Row id="mWidget" ic="📱" label="홈 화면 위젯" sub="앱을 안 열고 보기·기록" onClick={() => act.nav('widget')} /> : null}
        <div className="smrow smseg-row" id="mBig">
          <span className="smic">🔠</span>
          <span className="smtx">
            <b>글자 크기</b>
            <small>글과 댓글·대화</small>
          </span>
          <span className="smseg" role="radiogroup">
            {['보통', '크게', '더 크게'].map((t, i) => (
              <button
                key={i}
                id={'mBig' + i}
                role="radio"
                aria-checked={disp.bigText === i}
                className={disp.bigText === i ? 'on' : ''}
                onClick={() => setDisp(act.setBigText(i))}
              >
                {t}
              </button>
            ))}
          </span>
        </div>
        <div className="smrow smseg-row" id="mLight">
          <span className="smic">🌗</span>
          <span className="smtx">
            <b>화면 테마</b>
          </span>
          <span className="smseg" role="radiogroup">
            {[
              ['라이트', 'light', 'mThemeLight'],
              ['다크', 'dark', 'mThemeDark'],
            ].map(([t, v, id]) => (
              <button
                key={v}
                id={id}
                role="radio"
                aria-checked={disp.theme === v}
                className={disp.theme === v ? 'on' : ''}
                onClick={() => setDisp(act.setTheme(v))}
              >
                {t}
              </button>
            ))}
          </span>
        </div>
        <Row id="mBlocks" ic="🚫" label="차단 목록" onClick={() => act.nav('blocks')} />
        {m.admin ? <Row id="mBroadcast" ic="📢" label="공지 보내기" sub="전체 알림 (관리자)" onClick={() => act.nav('broadcast')} /> : null}
        {m.standalone ? null : <Row id="mInstall" ic="📲" label="앱으로 설치하기" onClick={() => act.nav('install')} />}
      </div>
      <div className="sec" style={{ marginTop: 12, textAlign: 'center' }}>
        <p className="muted" id="sVer">
          {ver ? (
            <>
              앱 버전 <b>{ver.text}</b>
              {ver.build ? (
                <>
                  {' '}
                  · 설치한 앱 <b>{ver.build}</b>
                </>
              ) : null}
            </>
          ) : (
            '버전 확인 중…'
          )}
        </p>
        {ver && ver.old ? (
          <p id="sOld" style={{ margin: '8px 2px 4px', lineHeight: 1.55, color: 'var(--accent)', fontWeight: 600 }}>
            새로 나온 앱이 있어요. {ver.ios ? 'TestFlight나 App Store' : 'Play 스토어'}에서 Gia를 업데이트해 주세요. 업데이트해야 잠금화면 카드와
            백그라운드 라디오를 쓸 수 있어요.
          </p>
        ) : null}
        <button
          className="ghost"
          id="sUpd"
          style={{ width: '100%', marginTop: 6 }}
          onClick={async () => {
            await act.checkUpdate();
            loadVer();
          }}
        >
          지금 업데이트 확인
        </button>
      </div>
      <div className="sec">
        <button className="danger" id="sOut" style={{ width: '100%', padding: 8 }} onClick={() => act.logout()}>
          이 기기에서 나가기
        </button>
        <p className="muted" style={{ textAlign: 'center', margin: '6px 0 0' }}>
          다시 들어오려면 전화번호 인증이 필요해요.
        </p>
      </div>
      <div className="sec" style={{ marginTop: 6 }}>
        <button className="ghost" id="sDelAcc" style={{ width: '100%', padding: 8, color: '#d33' }} onClick={() => act.deleteAccount()}>
          회원탈퇴
        </button>
        <p className="muted" style={{ textAlign: 'center', margin: '6px 0 0', fontSize: 'calc(12px*var(--fz,1))' }}>
          내 계정과 내가 만든 가족·사진·기록·대화가 모두 삭제돼요. 되돌릴 수 없어요.
        </p>
      </div>
    </>
  );
}

/* ----- 아기 목록 ----- */
function Babies({ m }) {
  const act = useActions();
  return (
    <>
      <BackHead title="👶 아기" />
      <div className="sec">
        <div className="smlist">
          {m.babies.map(b => (
            <button key={b.id} type="button" className="smrow" data-bid={b.id} onClick={() => act.nav('baby', b.id)}>
              <img src={b.avatar} style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', flex: 'none' }} />
              <span className="smtx">
                <b>
                  {b.first}
                  {b.viewing ? (
                    <>
                      {' '}
                      <span className="muted" style={{ fontWeight: 400, fontSize: 'calc(12px*var(--fz,1))' }}>
                        · 보는 중
                      </span>
                    </>
                  ) : null}
                </b>
                <small>{b.sub}</small>
              </span>
              <span className="smar">›</span>
            </button>
          ))}
        </div>
        {m.parent ? (
          <button className="ghost" id="addBaby" style={{ width: '100%', marginTop: 10 }} onClick={() => act.nav('baby', 'new')}>
            ＋ 내 가족에 아기 추가
          </button>
        ) : null}
        {m.canNewSpace ? (
          <button className="ghost" id="newSpace" style={{ width: '100%', marginTop: 8 }} onClick={() => act.newSpace()}>
            ✨ 내 아기 등록 (새 스페이스 만들기)
          </button>
        ) : null}
        <p className="muted" style={{ marginTop: 8, fontSize: 'calc(12px*var(--fz,1))' }}>
          아기를 추가하면 상단에서 전환할 수 있어요.
          {m.canNewSpace ? (
            <>
              <br />
              초대받은 가족과 별개로, 내 아기 공간을 새로 만들 수 있어요.
            </>
          ) : null}
        </p>
      </div>
    </>
  );
}

/* ----- 아기 입력 칸 (설정·온보딩 공용). footer(values)로 아래 버튼을 그림 ----- */
// 아기 정보 칸 (가입·아기 추가·수정에서 같이 씀). 이름·날짜·성별은 필수, 태어나기 전이면 출산 예정일을 받고 성별은 몰라도 됨
const ymd = (n = 0) => {
  const d = new Date(Date.now() + n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function babyMiss(v) {
  // 빠진 것 하나를 [칸 id, 안내]로. 다 됐으면 null
  if (v.born == null) return ['fBorn', '아기가 태어났는지 골라 주세요.'];
  if (!v.first) return ['fFirst', v.born ? '아기 이름을 입력해 주세요.' : '이름이나 태명을 입력해 주세요.'];
  if (v.born) {
    if (!v.birth) return ['fBirth', '생년월일을 입력해 주세요.'];
    if (v.birth > ymd()) return ['fBirth', '생년월일이 오늘보다 뒤예요. 아직 태어나기 전이면 위에서 ‘태어나기 전’을 눌러 주세요.'];
    if (v.birth < '1990-01-01') return ['fBirth', '생년월일을 다시 확인해 주세요.'];
    if (!v.gender) return ['fGender', '성별을 골라 주세요.'];
  } else {
    if (!v.due) return ['fDue', '출산 예정일을 입력해 주세요.'];
    if (v.due < ymd(-42) || v.due > ymd(310)) return ['fDue', '출산 예정일을 다시 확인해 주세요.'];
    if (!v.gender && !v.noGender) return ['fGender', '성별을 골라 주세요. 모르면 ‘아직 몰라요’를 누르면 돼요.'];
  }
  return null;
}
export function BabyFields({ m, footer }) {
  const act = useActions(),
    b = m.baby,
    fileRef = useRef(null);
  const [born, setBorn] = useState(b.birth ? true : b.due ? false : m.isNew ? null : true);
  const [gender, setGender] = useState(b.gender || null),
    [noG, setNoG] = useState(!b.gender && !!b.due);
  const [sur, setSur] = useState(b.surname || ''),
    [first, setFirst] = useState(b.first || '');
  const [birth, setBirth] = useState(b.birth || ''),
    [due, setDue] = useState(b.due || ''),
    [intv, setIntv] = useState(String(b.interval ?? 180)); // 0 = 알림 없음
  const [newFile, setNewFile] = useState(null); // 새 아기: 추가 후 올릴 사진
  const [avatar, setAvatar] = useState(m.isNew ? m.defaultAvatar[b.gender || 'none'] : b.avatar),
    [err, setErr] = useState('');
  const pickGender = g => {
    setErr('');
    setGender(g);
    setNoG(!g);
    act.previewTheme(g);
    if (!newFile && (m.isNew || !b.photo)) setAvatar(m.defaultAvatar[g || 'none']);
  }; // 사진을 따로 안 넣었으면 성별 기본 이미지로 미리보기
  const pickBorn = v => {
    setErr('');
    setBorn(v);
    if (v && noG) setNoG(false);
  };
  const v = {
    id: b.id,
    isNew: m.isNew,
    first: first.trim(),
    surname: sur.trim(),
    gender,
    noGender: noG,
    born,
    birth: born ? birth || null : null,
    due: born === false ? due || null : null,
    interval: +intv,
    newFile,
  };
  const run = fn => () => {
    const x = babyMiss(v);
    if (!x) {
      setErr('');
      return fn(v);
    }
    setErr(x[1]);
    const el = document.getElementById(x[0]);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      if (el.tagName === 'INPUT' && el.type !== 'date') el.focus({ preventScroll: true });
    }
  };
  const small = { fontWeight: 400, fontSize: 'calc(12px*var(--fz,1))' };
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, margin: '2px 0 14px' }}>
        <img id="bpAv" className="bp-av" src={avatar} alt="" />
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="ghost" id="bpPick" style={{ padding: '7px 14px' }} onClick={() => fileRef.current?.click()}>
            📷 사진 {m.isNew ? '선택' : '변경'}
          </button>
          {!m.isNew && b.photo ? (
            <button type="button" className="ghost" id="bpReset" style={{ padding: '7px 14px' }} onClick={() => act.resetBabyPhoto(b.id)}>
              기본 이미지
            </button>
          ) : null}
        </div>
        <input
          type="file"
          id="bpFile"
          accept="image/*"
          hidden
          ref={fileRef}
          onChange={e => {
            const f = e.target.files[0];
            if (!f) return;
            if (m.isNew) {
              setNewFile(f);
              try {
                setAvatar(URL.createObjectURL(f));
              } catch (_) {}
            } else act.uploadBabyPhoto(b.id, f);
          }}
        />
      </div>
      <div className="segpick" id="fBorn">
        <button type="button" data-b="1" className={'spk' + (born === true ? ' on' : '')} aria-pressed={born === true} onClick={() => pickBorn(true)}>
          👶 태어났어요
        </button>
        <button
          type="button"
          data-b="0"
          className={'spk' + (born === false ? ' on' : '')}
          aria-pressed={born === false}
          onClick={() => pickBorn(false)}
        >
          🤰 태어나기 전
        </button>
      </div>
      {born == null ? null : (
        <>
          <div className="crow" style={{ marginTop: 4 }}>
            <div style={{ flex: 1 }}>
              <label>아기 성</label>
              <input id="fSur" value={sur} onChange={e => setSur(e.target.value)} placeholder="박" maxLength={10} />
            </div>
            <div style={{ flex: 2 }}>
              <label>{born ? '아기 이름' : '이름 또는 태명'}</label>
              <input
                id="fFirst"
                value={first}
                onChange={e => {
                  setErr('');
                  setFirst(e.target.value);
                }}
                placeholder={born ? '지아' : '예: 콩이'}
                maxLength={20}
              />
            </div>
          </div>
          {born ? (
            <>
              <label>생년월일</label>
              <input
                id="fBirth"
                type="date"
                max={ymd()}
                value={birth}
                onChange={e => {
                  setErr('');
                  setBirth(e.target.value);
                }}
              />
            </>
          ) : (
            <>
              <label>출산 예정일</label>
              <input
                id="fDue"
                type="date"
                min={ymd(-42)}
                max={ymd(310)}
                value={due}
                onChange={e => {
                  setErr('');
                  setDue(e.target.value);
                }}
              />
            </>
          )}
          <p className="muted" id="fWhy" style={{ ...small, margin: '6px 2px 0', lineHeight: 1.5 }}>
            {born ? '개월 수에 맞춰 예방접종과 성장을 알려드려요.' : '태어나면 생년월일로 바꿔 주세요. 그때부터 개월 수를 세요.'}
          </p>
          <label>
            성별{' '}
            <span className="muted" style={small}>
              · 앱 색이 바뀌어요
            </span>
          </label>
          <div className="segpick" id="fGender">
            <button type="button" data-g="M" className={'spk boy' + (gender === 'M' ? ' on' : '')} onClick={() => pickGender('M')}>
              👦 남아
            </button>
            <button type="button" data-g="F" className={'spk girl' + (gender === 'F' ? ' on' : '')} onClick={() => pickGender('F')}>
              👧 여아
            </button>
            {born ? null : (
              <button type="button" data-g="" className={'spk' + (noG ? ' on' : '')} onClick={() => pickGender(null)}>
                아직 몰라요
              </button>
            )}
          </div>
          {born ? (
            <>
              <label>수유 알림 간격</label>
              <select id="fInt" value={intv} onChange={e => setIntv(e.target.value)}>
                {m.intervals.map(o => (
                  <Opt key={o.v} v={o.v} t={o.t} />
                ))}
              </select>
            </>
          ) : null}
        </>
      )}
      {err ? (
        <div className="err" id="fErr" role="alert">
          {err}
        </div>
      ) : null}
      {footer(run)}
    </>
  );
}

/* ----- 아기 추가·수정 ----- */
function Baby({ m }) {
  const act = useActions(),
    b = m.baby;
  return (
    <>
      <BackHead title={m.isNew ? '👶 아기 추가' : '👶 ' + (b.first || '아기')} />
      <div className="sec">
        <BabyFields
          m={m}
          footer={run => (
            <>
              {!m.isNew && m.canDelete ? (
                <button
                  className="danger"
                  id="bDel"
                  style={{ width: '100%', marginTop: 8, padding: 8 }}
                  onClick={() => act.deleteBaby(b.id, b.first)}
                >
                  이 아기 삭제
                </button>
              ) : null}
              <Foot>
                <button className="primary" id="fSave" onClick={run(act.saveBaby)}>
                  {m.isNew ? '추가' : '저장'}
                </button>
              </Foot>
            </>
          )}
        />
      </div>
    </>
  );
}

/* ----- 가족 초대 (번호) ----- */
function InviteRow({ i, chonOpts, sideOpts, reload }) {
  const act = useActions();
  const [label, setLabel] = useState(i.label || ''),
    [chon, setChon] = useState(i.chon === 0 ? (i.kind === 'mom' ? '0m' : i.kind === 'dad' ? '0d' : '0') : String(i.chon)),
    [side, setSide] = useState(i.side === 'M' ? 'M' : 'P');
  const opts = chon === '0' ? [{ v: '0', t: '엄마·아빠 (엄마/아빠를 골라주세요)' }, ...chonOpts] : chonOpts;
  return (
    <div className="inv" data-p={i.phone}>
      <div className="grow">
        {i.self ? (
          i.title
        ) : (
          <input
            data-a="label"
            value={label}
            placeholder="관계·호칭 (예: 외할머니)"
            maxLength={20}
            style={{
              fontWeight: 700,
              fontSize: 'calc(15px*var(--fz,1))',
              width: '100%',
              padding: '4px 6px',
              background: 'var(--s2)',
              border: '1px solid var(--line)',
              borderRadius: 7,
            }}
            onChange={e => setLabel(e.target.value)}
            onBlur={() => {
              if (label !== (i.label || '')) act.inviteLabel(i.phone, label.trim() || null);
            }}
          />
        )}{' '}
        {i.parent ? '👑' : ''}
        <small>
          {i.phoneText} · {i.joined ? `✅ ${i.joined}` : '⏳ 아직 안 들어옴'}
        </small>
        {i.self ? (
          <small>{i.chonName}</small>
        ) : (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            <select
              data-a="chon"
              style={{ padding: '5px 30px 5px 8px', fontSize: 'calc(16px*var(--fz,1))', width: 'auto', maxWidth: '100%' }}
              value={chon}
              onChange={e => {
                setChon(e.target.value);
                act.inviteScope(i.phone, e.target.value, side);
              }}
            >
              {opts.map(o => (
                <Opt key={o.v} v={o.v} t={o.t} />
              ))}
            </select>
            {chon[0] !== '0' || chon.length > 2 ? (
              <select
                data-a="side"
                style={{ padding: '5px 30px 5px 8px', fontSize: 'calc(16px*var(--fz,1))', width: 'auto', maxWidth: '100%' }}
                value={side}
                onChange={e => {
                  setSide(e.target.value);
                  act.inviteScope(i.phone, chon, e.target.value);
                }}
              >
                {sideOpts.map(o => (
                  <Opt key={o.v} v={o.v} t={o.t} />
                ))}
              </select>
            ) : null}
          </div>
        )}
      </div>
      <button data-a="share" onClick={() => act.shareInvite(i.phone)}>
        초대 보내기
      </button>
      {i.self ? null : (
        <button
          data-a="del"
          className="danger"
          onClick={async () => {
            if (await act.deleteInvite(i.phone)) reload();
          }}
        >
          {i.joined ? '내보내기' : '삭제'}
        </button>
      )}
    </div>
  );
}
function Invite({ m }) {
  const act = useActions();
  const [phone, setPhone] = useState(''),
    [label, setLabel] = useState(''),
    [chon, setChon] = useState('2'),
    [side, setSide] = useState('P');
  const [list, setList] = useState(null);
  const reload = () => act.loadInvites().then(setList);
  useEffect(() => {
    reload();
  }, []);
  const isPar = chon === '0m' || chon === '0d',
    ex = m.chonInfo.find(c => String(c.v) === (isPar ? '0' : chon));
  return (
    <>
      <BackHead title="💌 가족 초대" />
      <div className="sec">
        <p className="muted">등록한 번호로 인증하면 들어와요.</p>
        <div className="row">
          <input id="iPhone" type="tel" inputMode="numeric" placeholder="010-0000-0000" value={phone} onChange={e => setPhone(e.target.value)} />
          {m.canPick ? (
            <button
              type="button"
              className="ghost"
              id="iPick"
              title="연락처에서 불러오기"
              style={{ flex: '0 0 auto', padding: '0 14px', fontSize: 'calc(20px*var(--fz,1))' }}
              onClick={async () => {
                const r = await act.pickContact();
                if (r) {
                  if (r.phone) setPhone(r.phone);
                  if (r.name) setLabel(r.name);
                }
              }}
            >
              📇
            </button>
          ) : null}
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <input id="iLabel" placeholder="관계·호칭 (예: 외할머니)" value={label} onChange={e => setLabel(e.target.value)} />
        </div>
        <label>공개 단계 (볼 수 있는 사진이 달라져요)</label>
        <select id="iChon" value={chon} onChange={e => setChon(e.target.value)}>
          {m.chonOpts.map(o => (
            <Opt key={o.v} v={o.v} t={o.t} />
          ))}
        </select>
        <p className="muted" id="iChonEx" style={{ margin: '6px 2px 0' }}>
          {ex ? `예) ${ex.ex}` : ''}
        </p>
        <div id="iSideBox" style={isPar ? { display: 'none' } : undefined}>
          <label>아빠쪽 / 엄마쪽</label>
          <select id="iSide" value={side} onChange={e => setSide(e.target.value)}>
            {m.sideOpts.map(o => (
              <Opt key={o.v} v={o.v} t={o.t} />
            ))}
          </select>
          <p className="muted" style={{ margin: '6px 2px 0', fontSize: 'calc(12px*var(--fz,1))' }}>
            나누면 친가·외가 대화방이 자동으로 생겨요.
          </p>
        </div>
        <details style={{ marginTop: 8 }}>
          <summary className="muted" style={{ cursor: 'pointer' }}>
            공개 단계 설명 보기
          </summary>
          <div style={{ fontSize: 'calc(13px*var(--fz,1))', lineHeight: 1.6, marginTop: 6 }}>
            {m.chonInfo.map(c => (
              <div key={c.v}>
                <b>{c.t}</b> {c.who} <span className="muted">— {c.ex}</span>
              </div>
            ))}
            <p className="muted">가까울수록(엄마·아빠 → 가족 → 친척 → 친구) 더 많은 사진을 봐요. 엄마·아빠는 관리자예요.</p>
          </div>
        </details>
        <button
          className="ghost"
          id="iAdd"
          style={{ width: '100%', marginTop: 8 }}
          onClick={async () => {
            const ok = await act.addInvite(phone, label.trim() || null, chon, isPar ? 'B' : side || 'B');
            if (ok) {
              setPhone('');
              setLabel('');
              reload();
            }
          }}
        >
          초대 명단에 추가
        </button>
        <div id="invList" style={{ marginTop: 6 }}>
          {(list || []).map(i => (
            <InviteRow key={i.phone + ':' + i.chon + ':' + i.side} i={i} chonOpts={m.chonOpts} sideOpts={m.sideOpts} reload={reload} />
          ))}
        </div>
      </div>
    </>
  );
}

/* ----- 초대코드 ----- */
function InviteCode({ m }) {
  const act = useActions();
  const [chon, setChon] = useState('2'),
    [side, setSide] = useState('P'),
    [label, setLabel] = useState(''),
    [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState(null);
  const reload = () => act.loadCodes().then(setCodes);
  useEffect(() => {
    reload();
  }, []);
  return (
    <>
      <BackHead title="🔗 초대코드" />
      <div className="sec">
        <p className="muted" style={{ fontSize: 'calc(13px*var(--fz,1))', lineHeight: 1.6 }}>
          번호를 하나하나 넣지 않아도 돼요. 아래에서 <b>사이·쪽</b>을 고르고 코드를 발급해 전해주면, 받은 사람은 번호 인증 후 <b>코드만 입력</b>하면
          바로 그 권한으로 들어와요.
        </p>
        <label>
          공개 단계{' '}
          <span className="muted" style={{ fontWeight: 400, fontSize: 'calc(12px*var(--fz,1))' }}>
            (볼 수 있는 사진 범위)
          </span>
        </label>
        <select id="cdChon" value={chon} onChange={e => setChon(e.target.value)}>
          <option value="1">가족 (가장 가까운 가족)</option>
          <option value="2">친척 (할머니·삼촌 등)</option>
          <option value="99">친구 (모두 공개)</option>
        </select>
        <label style={{ marginTop: 6 }}>아빠쪽 / 엄마쪽</label>
        <select id="cdSide" value={side} onChange={e => setSide(e.target.value)}>
          {m.sideOpts.map(o => (
            <Opt key={o.v} v={o.v} t={o.t} />
          ))}
        </select>
        <label style={{ marginTop: 6 }}>
          이름·호칭{' '}
          <span className="muted" style={{ fontWeight: 400, fontSize: 'calc(12px*var(--fz,1))' }}>
            (받는 분의 처음 표시 이름이 돼요)
          </span>
        </label>
        <input id="cdLabel" maxLength={30} placeholder="예: 외할머니, 큰삼촌" value={label} onChange={e => setLabel(e.target.value)} />
        <button
          className="primary"
          id="cdMake"
          style={{ marginTop: 12 }}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await act.issueCode(+chon, side || 'P', label.trim() || null);
            setBusy(false);
            if (ok) {
              setLabel('');
              reload();
            }
          }}
        >
          초대코드 발급
        </button>
        <div id="cdList" style={{ marginTop: 14 }}>
          {codes && !codes.length ? (
            <p className="muted" style={{ textAlign: 'center', fontSize: 'calc(13px*var(--fz,1))', padding: '8px 0' }}>
              아직 발급한 코드가 없어요.
            </p>
          ) : null}
          {codes && codes.length ? (
            <>
              <label>발급한 코드</label>
              {codes.map(c => (
                <div key={c.code} className="inv" data-code={c.code} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="grow">
                    <b style={{ fontSize: 'calc(20px*var(--fz,1))', letterSpacing: 2 }}>{c.code}</b>
                    <small>{c.sub}</small>
                  </div>
                  <button type="button" className="ghost ic-copy" style={{ padding: '6px 10px' }} onClick={() => act.copyCode(c.code)}>
                    복사
                  </button>
                  <button type="button" className="ghost ic-share" style={{ padding: '6px 10px' }} onClick={() => act.shareCode(c.code)}>
                    공유
                  </button>
                  <button
                    type="button"
                    className="ghost ic-del"
                    style={{ padding: '6px 9px', color: '#d33' }}
                    onClick={async () => {
                      if (await act.revokeCode(c.code)) reload();
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}

/* ----- 공지 보내기 (관리자) ----- */
function Broadcast() {
  const act = useActions();
  const [title, setTitle] = useState(''),
    [body, setBody] = useState(''),
    [url, setUrl] = useState(''),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <>
      <BackHead title="📢 공지 보내기" />
      <div className="sec">
        <p className="muted" style={{ fontSize: 'calc(13px*var(--fz,1))', lineHeight: 1.6 }}>
          알림을 켠(소식·이벤트 수신 동의) <b>모든 사용자</b>에게 푸시 공지를 보내요. 공동구매·이벤트 안내에 사용하세요.
        </p>
        <label>제목</label>
        <input
          id="bcTitle"
          maxLength={40}
          placeholder="예: 🧦 겨울 아기 양말 공동구매 오픈!"
          value={title}
          onChange={e => setTitle(e.target.value)}
        />
        <label style={{ marginTop: 8 }}>내용</label>
        <textarea
          id="bcBody"
          maxLength={200}
          rows={3}
          placeholder="예: 오늘 밤 10시까지, 앱에서 확인하세요!"
          style={{ width: '100%', resize: 'vertical' }}
          value={body}
          onChange={e => setBody(e.target.value)}
        />
        <label style={{ marginTop: 8 }}>
          연결 링크{' '}
          <span className="muted" style={{ fontWeight: 400, fontSize: 'calc(12px*var(--fz,1))' }}>
            (선택)
          </span>
        </label>
        <input id="bcUrl" placeholder="눌렀을 때 열 주소 (비우면 앱 홈)" value={url} onChange={e => setUrl(e.target.value)} />
        <div className="err" id="bcErr">
          {err}
        </div>
        <button
          className="primary"
          id="bcSend"
          style={{ marginTop: 12 }}
          disabled={busy}
          onClick={async () => {
            const t = title.trim();
            if (!t) {
              setErr('제목을 입력해주세요.');
              return;
            }
            setErr('');
            setBusy(true);
            const r = await act.sendBroadcast(t, body.trim(), url.trim());
            if (r && r.error) {
              setErr(r.error);
              setBusy(false);
            } else if (!r) setBusy(false);
          }}
        >
          전체에게 보내기
        </button>
        <p className="muted" style={{ fontSize: 'calc(11px*var(--fz,1))', marginTop: 8 }}>
          ※ 수신 거부한 사용자에게는 가지 않아요. 발송 후 취소할 수 없어요.
        </p>
      </div>
    </>
  );
}

/* ----- 차단 목록 ----- */
function Blocks() {
  const act = useActions();
  const [list, setList] = useState(null);
  const reload = () => act.loadBlocks().then(setList);
  useEffect(() => {
    reload();
  }, []);
  return (
    <>
      <BackHead title="🚫 차단 목록" />
      <div className="sec">
        <div id="blkList">
          {list === null ? (
            <p className="muted" style={{ textAlign: 'center', padding: '16px 0' }}>
              불러오는 중…
            </p>
          ) : !list.length ? (
            <p className="muted" style={{ textAlign: 'center', padding: '16px 0', fontSize: 'calc(13px*var(--fz,1))' }}>
              차단한 사람이 없어요.
            </p>
          ) : (
            list.map(b => (
              <div key={b.phone} className="inv" data-ph={b.phone} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="grow">
                  <b>{b.name}</b>
                  <small>{b.phoneText}</small>
                </div>
                <button
                  type="button"
                  className="ghost blk-un"
                  style={{ padding: '6px 12px' }}
                  onClick={async () => {
                    await act.unblock(b.phone);
                    reload();
                  }}
                >
                  차단 해제
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}

/* ----- 앱으로 설치 ----- */
function Install({ m }) {
  const act = useActions();
  return (
    <>
      <BackHead title="📲 앱으로 설치하기" />
      <div className="sec">
        <p className="muted" style={{ lineHeight: 1.6 }}>
          {m.ios ? (
            <>
              Safari 아래쪽 <b>공유 버튼(□↑)</b> → <b>홈 화면에 추가</b>를 누르세요.
              <br />홈 화면 앱에서만 수유 알림을 받을 수 있어요.
            </>
          ) : (
            <>
              브라우저 메뉴(⋮) → <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르세요.
            </>
          )}
        </p>
        {m.canPrompt ? (
          <button className="ghost" id="sInstall" onClick={() => act.installNow()}>
            지금 설치하기
          </button>
        ) : null}
      </div>
    </>
  );
}

/* ----- 홈 화면 위젯 ----- */
function WidgetPage({ m }) {
  const act = useActions();
  const [quick, setQuick] = useState(m.quick),
    [live, setLive] = useState(m.live === 1),
    [baby, setBaby] = useState(m.baby),
    [guide, setGuide] = useState(false),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState('');
  const add = async () => {
    if (busy) return;
    setBusy(true);
    setMsg('');
    const r = await act.add();
    setBusy(false);
    if (r === 'guide') setGuide(true);
    else if (r === 'asked') setMsg('휴대폰이 묻는 창에서 ‘추가’를 눌러 주세요.');
    else setMsg('위젯을 준비하지 못했어요. 잠시 뒤 다시 해 주세요.');
  };
  // 아이폰은 앱이 위젯을 대신 붙일 수 없음(애플 제한) → 준비만 조용히 해 두고 붙이는 방법을 바로 보여줌
  useEffect(() => {
    if (m.ios ? m.here : m.auto) add();
  }, []);
  const can = m.role === 'parent' ? '수유·수면·기저귀를' : '수유를';
  return (
    <>
      <BackHead title="📱 홈 화면 위젯" />
      <div className="sec">
        <p className="muted" style={{ lineHeight: 1.6, margin: '0 2px 12px' }}>
          앱을 열지 않아도 {m.ios ? '홈 화면과 잠금화면' : '홈 화면'}에서 {m.name}의 수유·수면·기저귀를 볼 수 있어요.
        </p>
        {m.here ? null : (
          <div className="wg-note" id="wgOther">
            <span>
              지금 위젯은 <b>{m.otherName}</b> 기록을 보여주고 있어요.
            </span>
            <button className="ghost sm" id="wgHere" onClick={() => act.useHere()}>
              여기로 바꾸기
            </button>
          </div>
        )}
        {m.ios ? (
          <div id="wgIos">
            <p className="wg-h">🏠 홈 화면에 넣기</p>
            <ol className="wg-steps">
              <li>
                홈 화면 빈 곳을 <b>길게</b> 눌러요.
              </li>
              <li>
                왼쪽 위 <b>편집</b> → <b>위젯 추가</b>를 눌러요.
              </li>
              <li>
                <b>Gia</b>를 찾아 크기를 고르고 <b>위젯 추가</b>를 눌러요.
              </li>
            </ol>
            {m.live != null ? (
              <>
                <p className="wg-h">🔒 잠금화면 큰 카드</p>
                {m.live === -1 ? (
                  <p className="muted" id="wgLiveSay" style={{ lineHeight: 1.6, margin: '0 2px 4px' }}>
                    지금은 꺼져 있어요. 아이폰 <b>설정 → 앱 → Gia → 실시간 현황</b>을 켜면 쓸 수 있어요.
                  </p>
                ) : (
                  <ol className="wg-steps" id="wgLiveSay">
                    <li>
                      아래 <b>잠금화면 큰 카드</b>를 켜요.
                    </li>
                    <li>휴대폰을 잠그면 큰 카드가 떠 있어요. 왼쪽·오른쪽·분유·수면·기저귀를 눌러 기록해요.</li>
                  </ol>
                )}
                {m.row ? (
                  <>
                    <p className="wg-h">🔒 시계 아래 칸에 넣기</p>
                    <ol className="wg-steps" id="wgRow">
                      <li>
                        잠금화면을 <b>길게</b> 누르고 <b>사용자화</b> → <b>잠금화면</b>을 눌러요.
                      </li>
                      <li>
                        시계 <b>아래 칸</b>을 누르고 <b>Gia</b>를 찾아요.
                      </li>
                      <li>
                        <b>수유 (왼쪽 칸)</b>, <b>분유·수면·기저귀 (오른쪽 칸)</b>을 차례로 눌러 둘 다 넣고 <b>완료</b>를 눌러요.
                      </li>
                    </ol>
                    {m.now ? (
                      <p className="muted" id="wgNow" style={{ lineHeight: 1.6, margin: '6px 2px 0' }}>
                        <b style={{ color: 'var(--ink)' }}>현황판</b>은 마지막 수유·다음 수유·수면을 보여 줘요. 아래 칸에는 네모가 두 개까지 들어가니,
                        셋을 다 보려면 현황판은 <b>시계 위 날짜 줄</b>을 눌러 넣어요.
                      </p>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : (
              <>
                <p className="wg-h">🔒 잠금화면에 넣기</p>
                <ol className="wg-steps">
                  <li>
                    잠금화면을 <b>길게</b> 누르고 <b>사용자화</b>를 눌러요.
                  </li>
                  <li>
                    <b>잠금화면</b>을 고르고, 시계 <b>아래 칸</b>을 눌러요.
                  </li>
                  <li>
                    <b>Gia</b>를 찾아 네모난 위젯을 누르고 <b>완료</b>를 눌러요.
                  </li>
                </ol>
              </>
            )}
            <p className="muted" style={{ lineHeight: 1.6, margin: '10px 2px 0' }}>
              {m.live != null
                ? '큰 카드는 위젯 고르는 목록에는 없어요. 여기서 켜면 돼요. 아이폰이 8시간쯤 뒤에 치우는데, 수유를 시작하거나 앱을 열면 다시 떠요.'
                : '아이폰은 앱에서 위젯을 바로 붙일 수 없어서 직접 넣어야 해요.'}{' '}
              잠금화면에는 아기 이름이 안 나와요.
            </p>
          </div>
        ) : (
          <button className="primary" id="wgAdd" disabled={busy} onClick={add}>
            {m.placed ? '위젯 하나 더 추가' : '홈 화면에 위젯 추가'}
          </button>
        )}
        {msg ? (
          <p className="muted" id="wgMsg" style={{ textAlign: 'center', margin: '8px 0 0' }}>
            {msg}
          </p>
        ) : null}
        {guide && !m.ios ? (
          <ol className="wg-steps" id="wgGuide">
            <li>
              홈 화면 빈 곳을 <b>길게</b> 눌러요.
            </li>
            <li>
              <b>위젯</b>을 눌러요.
            </li>
            <li>
              <b>Gia</b>를 찾아 길게 눌러 원하는 곳에 놓아요.
            </li>
          </ol>
        ) : null}
        {!m.ios && !guide && !msg ? (
          <button className="wg-how" id="wgHow" onClick={() => setGuide(true)}>
            직접 추가하는 방법 보기
          </button>
        ) : null}
        {m.card ? (
          <div id="wgCard">
            <p className="wg-h">🔒 수유 중 잠금화면 카드</p>
            <p className="muted" style={{ lineHeight: 1.6, margin: '0 2px' }}>
              수유 타이머를 켜면 잠금화면에 시간이 떠요. 폰을 열지 않고 왼쪽·오른쪽을 바꾸고 저장할 수 있어요. 위젯이 없어도 되고, 아기 이름은 안
              나와요.
            </p>
          </div>
        ) : null}
      </div>
      <div className="smlist">
        {m.role === 'view' ? (
          <p className="muted" id="wgView" style={{ lineHeight: 1.6, margin: '4px 10px' }}>
            위젯에서는 나에게 공개된 기록을 볼 수 있어요. 기록은 엄마·아빠와 가까운 가족만 할 수 있어요.
          </p>
        ) : (
          <Toggle
            id="wgQuick"
            ic="👆"
            label="위젯에서 바로 기록하기"
            sub={quick ? `${can} 눌러서 바로 남겨요` : '지금은 누르면 앱이 열려요'}
            on={quick}
            onChange={async v => {
              setQuick(v);
              const r = await act.setQuick(v);
              setQuick(r);
            }}
          />
        )}
        {m.live != null && m.live !== -1 ? (
          <Toggle
            id="wgLive"
            ic="🔒"
            label="잠금화면 큰 카드"
            sub={live ? '잠금화면에서 바로 기록해요' : '잠금화면에 카드를 띄우지 않아요'}
            on={live}
            onChange={async v => {
              setLive(v);
              const r = await act.setLive(v);
              setLive(r);
            }}
          />
        ) : null}
        {m.babies ? (
          <div className="smrow smseg-row" id="wgBabyRow">
            <span className="smic">👶</span>
            <span className="smtx">
              <b>위젯에 보일 아기</b>
            </span>
            <select
              id="wgBaby"
              style={{ width: 'auto', maxWidth: '46%' }}
              value={baby}
              onChange={async e => {
                const v = e.target.value;
                setBaby(v);
                await act.setBaby(v);
              }}
            >
              {m.babies.map(b => (
                <Opt key={b.v} v={b.v} t={b.t} />
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {m.siri && m.role === 'parent' ? (
        <div className="sec" id="wgSiri">
          <b>🎙️ 시리로 기록하기</b>
          <ol className="wg-steps">
            <li>
              <b>“시리야, 지아 기록”</b>이라고 불러요.
            </li>
            <li>
              “무엇을 기록할까요?”라고 물으면 <b>“분유 80 먹었어”</b>처럼 말해요.
            </li>
          </ol>
          <p className="muted" style={{ lineHeight: 1.6, margin: '8px 2px 0' }}>
            앱을 안 열어도 {m.name}의 기록에 남아요. 말한 것은 아이폰이 글로 바꿔 주고, Gia는 소리를 저장하지 않아요.
          </p>
        </div>
      ) : null}
      <div className="sec">
        <p className="muted" style={{ fontSize: 'calc(12px*var(--fz,1))', lineHeight: 1.6, margin: '0 2px' }}>
          위젯을 없애려면 홈 화면에서 위젯을 길게 눌러 지우면 돼요.{m.ios ? ' 아이폰은 iOS 17부터 쓸 수 있어요.' : ''}
          <br />
          잘못 눌렀으면 잠깐 동안 위젯에서 되돌릴 수 있어요. 수유는 누른 시각만 남고, 양·시간은 앱에서 고칠 수 있어요.
        </p>
      </div>
    </>
  );
}

const PAGES = {
  widget: WidgetPage,
  menu: Menu,
  babies: Babies,
  baby: Baby,
  invite: Invite,
  invitecode: InviteCode,
  broadcast: Broadcast,
  blocks: Blocks,
  install: Install,
};
export function Settings({ m }) {
  const P = PAGES[m.page] || Menu;
  return <P m={m} />;
}
