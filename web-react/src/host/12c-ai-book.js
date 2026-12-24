/* 나모 앨범·달력 만들기 */
// 앨범에 담을 기간. 말 속에 없으면 null → 기간부터 물어봄
function aiSpan(text, range) {
  const now = Date.now(),
    birth = S.fam.baby_birth ? String(S.fam.baby_birth).slice(0, 10) : null,
    t = GiaReact.pastOf(text, now, birth) || GiaReact.whenOf(text, now) || range;
  if (t && t.from < now) return { from: t.from, to: Math.min(t.to, now), label: t.label };
  return null;
}
function aiBookAsk() {
  // 언제 사진으로 만들지 고르는 카드. per: [이름, 시작한 날, 끝난 날]
  const today = dkey(new Date()),
    b0 = S.fam.baby_birth ? String(S.fam.baby_birth).slice(0, 10) : '',
    m1 = today.slice(0, 8) + '01',
    pe = addDays(m1, -1),
    per = [];
  if (b0 && b0 <= today) per.push(['태어나서 지금까지', b0, today]);
  if (per.length && Date.parse(today) - Date.parse(b0) > AI_YEAR) per[0] = ['최근 1년', addDays(today, -364), today];
  if (!b0 || b0 < m1) per.push(['이번 달', m1, today], ['지난달', !b0 || b0 < pe.slice(0, 8) + '01' ? pe.slice(0, 8) + '01' : b0, pe]);
  per.push(['최근 일주일', addDays(today, -6), today]);
  return {
    kind: 'stat',
    body: '언제 사진으로 앨범을 만들까요?',
    data: { intro: true, card: 'book', title: '📕 언제 사진으로 만들까요?', per, max: today },
  };
}
function aiSpanOf(a, b) {
  // 고른 두 날짜 → 기간
  const [, m, d] = a.split('-').map(Number),
    [, m2, d2] = b.split('-').map(Number),
    t = dkey(new Date()),
    b0 = S.fam.baby_birth ? String(S.fam.baby_birth).slice(0, 10) : '',
    full = a.slice(0, 7) === b.slice(0, 7) && d === 1 && (b === t || addDays(b, 1).slice(8) === '01');
  return {
    from: parseKey(a).getTime(),
    to: Math.min(parseKey(b).getTime() + 864e5, Date.now()),
    label:
      a === b0 && b === t
        ? '태어나서 지금까지'
        : full
          ? `${m}월`
          : a === b
            ? `${m}월 ${d}일`
            : `${m}월 ${d}일~${m === m2 && a.slice(0, 4) === b.slice(0, 4) ? '' : m2 + '월 '}${d2}일`,
  };
}
async function aiBookCount(a, b) {
  try {
    const s = aiSpanOf(a, b),
      x = await DB.rpc.aiFind({ p_what: 'album', p_from: new Date(s.from).toISOString(), p_to: new Date(s.to).toISOString(), p_baby: aiBaby().id });
    return x.error ? null : (x.data && x.data.n) || ((x.data && x.data.pics) || []).length;
  } catch (_) {
    return null;
  }
}
async function aiBookPer(id, a, b) {
  const m = AI.msgs.find(x => x.id === id),
    ok = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!m || !m.data || !m.data.per || m.data.perDone || AI.busy || !ok(a) || !ok(b) || a > b) return;
  const patch = { perDone: [a, b] };
  m.data = { ...m.data, ...patch };
  if (typeof id === 'number')
    DB.rpc.aiMark({ p_id: id, p_patch: patch }).then(
      () => {},
      () => {},
    );
  AI.busy = true;
  aiDraw(true);
  let x;
  try {
    x = await aiMakeBook(aiSpanOf(a, b));
  } catch (e) {
    console.warn('book', e);
    x = { body: '앨범을 만들다가 멈췄어요. 다시 한 번 말해 주세요.' };
  }
  return aiPut(x);
}
// 파일 이름: 지아 앨범 2026.12.08-12.25
function aiBookFile(k) {
  const f = t => dkey(new Date(t)).replace(/-/g, '.'),
    a = f(k.from),
    b = f(k.to - 1);
  return `${aiBaby().name} 앨범 ${a}${a === b ? '' : '-' + (a.slice(0, 4) === b.slice(0, 4) ? b.slice(5) : b)}`;
}
// 앨범 PDF 내보내기: save 휴대폰에 바로 저장 · share 다른 앱으로 · send Gia 톡방에 첨부파일로
async function aiBookOut(k, how) {
  try {
    if (how === 'send') return openFileForward(new File([k.book], fileName(k.file, 'pdf'), { type: 'application/pdf' }));
    return await (how === 'share' ? fileShare : fileSave)(k.book, k.file, 'pdf');
  } catch (e) {
    console.warn('book out', e);
    toast(how === 'share' ? '공유하지 못했어요. 다시 눌러 주세요.' : 'PDF를 저장하지 못했어요. 다시 눌러 주세요.');
  }
}
// 앨범에 넣을 장수: 한 주 남짓이면 10장, 한 달까지 15장, 그보다 길면 20장
const aiBookWant = sp => {
  const d = (sp.to - sp.from) / 864e5;
  return d <= 10 ? 10 : d <= 32 ? 15 : d <= 100 ? 20 : d <= 190 ? 30 : 40;
};
// 앨범 하나는 최대 1년. 말로 더 길게 부탁하면 마지막 1년으로 맞춤
const AI_YEAR = 366 * 864e5,
  aiBookYear = sp =>
    sp.to - sp.from > AI_YEAR + 864e5
      ? { ...sp, from: parseKey(addDays(dkey(new Date(sp.to - 1)), -364)).getTime(), label: '최근 1년', cut: true }
      : sp;
// 앨범 테마: 매달 서버에 새로 들어온 것을 받아 둠(12시간에 한 번). 못 받으면 받아 둔 것과 앱에 든 것으로
async function aiThemes(B, need) {
  let c = null;
  try {
    c = JSON.parse(localStorage.getItem('gia_themes') || 'null');
  } catch (_) {}
  if (c && c.l) B.addThemes(c.l);
  if (!c || !(Date.now() - c.at < 12 * 36e5) || (need && need !== 'classic' && !B.themeBy(need)))
    try {
      const r = await Promise.race([DB.rpc.albumThemes(), aiWait(6000)]);
      if (r && Array.isArray(r.data)) {
        B.addThemes(r.data);
        try {
          localStorage.setItem('gia_themes', JSON.stringify({ at: Date.now(), l: r.data }));
        } catch (_) {}
      }
    } catch (_) {}
}
function aiThemeNext(B) {
  let seen = [];
  try {
    seen = JSON.parse(localStorage.getItem('gia_theme_seen') || '[]');
  } catch (_) {}
  const [k, s] = B.nextTheme(seen, dkey(new Date()));
  try {
    localStorage.setItem('gia_theme_seen', JSON.stringify(s));
  } catch (_) {}
  return k;
}
// 예쁜 사진 고르기. ① 휴대폰에서 흐림·어두움을 재고 같은 장면을 추림 ② 켠 사람은 작게 줄인 사진을 높은 모델이 보고 고름(얼굴 자리·한마디까지) ③ 안 되면 ①만으로
async function aiBookPick(B, pics, want, say) {
  const pool = B.pickPhotos(pics, Math.min(100, Math.max(60, Math.round(want * 2.5)))),
    n = pool.length,
    got = new Map();
  let done = 0;
  await signThumbs(
    pool.map(p => p.p),
    800,
  ).catch(() => {});
  const q = [...pool];
  await Promise.all(
    [0, 1, 2, 3, 4, 5].map(async () => {
      for (let p; (p = q.shift());) {
        try {
          got.set(p.p, await B.small(await aiPicSmall(p.p)));
        } catch (_) {}
        say(`사진을 살펴보는 중 (${++done}/${n})`);
      }
    }),
  );
  const seen = pool.filter(p => got.has(p.p)).map(p => ({ ...p, g: got.get(p.p).g }));
  if (!seen.length) return { photos: pool.slice(0, want) };
  const cand = B.sift(seen, want);
  if (AI.consent && AI.consent.chat && AI.consent.photos && cand.length > 1) {
    say('예쁜 사진을 고르는 중');
    try {
      const r = await DB.rpc.giaAlbum({ photos: cand.map(p => got.get(p.p).b64), want: Math.min(want, cand.length) }),
        d = r.error ? null : r.data;
      if (d && Array.isArray(d.picks) && d.picks.length > 1) {
        const at = new Map(d.picks.map(x => [x.i, x])),
          photos = cand.map((p, i) => (at.has(i) ? { ...p, ...at.get(i), i: undefined } : null)).filter(Boolean),
          cv = cand[d.cover];
        return { photos, cover: photos.find(p => cv && p.p === cv.p) || (cv ? { ...cv } : null), line: d.line || '', ai: true };
      }
      return { photos: B.pickLocal(cand, want), why: d && d.off };
    } catch (_) {}
  }
  return { photos: B.pickLocal(cand, want) };
}
// 이미 만든 앨범을 다시 펼칠 때: 그때 고른 사진 그대로(다시 고르지 않음). 그사이 지운 사진은 빠짐
function aiBookAgain(sp, pics) {
  if (!Array.isArray(sp.pick)) return null;
  const by = new Map(pics.map(p => [p.p, p])),
    one = ([p, x, y, s, cap]) => (by.has(p) ? { ...by.get(p), ...(x >= 0 ? { x, y } : {}), star: !!s, cap } : null),
    photos = sp.pick.map(one).filter(Boolean);
  return photos.length ? { photos, cover: photos.find(p => p.p === sp.cv) || by.get(sp.cv) || null, line: sp.line || '', ai: !!sp.ai } : null;
}
// 사진 달력(표지 + 열두 달). 최근 1년 사진에서 고르고, 공휴일·아기 생일·캘린더 일정을 날짜 칸에 적음. 모두 휴대폰 안에서 만듦
async function aiCalMarks(y) {
  const m = {},
    put = (k, t, c) => {
      if (String(k).startsWith(y + '-')) (m[k] = m[k] || []).push({ t, c });
    };
  for (const x of S.babies || []) {
    const d = x.baby_birth ? String(x.baby_birth).slice(0, 10) : '',
      nm = x.baby_first || x.baby_name || '아기',
      n = d ? y - +d.slice(0, 4) : -1;
    if (!d) continue;
    if (n === 0) put(d, `${nm} 태어난 날`, 'baby');
    else if (n > 0)
      put(
        `${y}${d.slice(4) === '-02-29' && (y % 4 || (!(y % 100) && y % 400)) ? '-02-28' : d.slice(4)}`,
        n === 1 ? `${nm} 첫돌` : `${nm} ${n}번째 생일`,
        'baby',
      );
    put(addDays(d, 99), `${nm} 백일`, 'baby');
  }
  let n = 0;
  try {
    const { data } = await DB.babyEvents.select(),
      seen = new Set();
    for (const e of devFilterEvents(data)) {
      const k = dkey(e.starts_at),
        t = String(e.title || '').trim();
      if (
        e.kind === 'todo' ||
        !t ||
        !k.startsWith(y + '-') ||
        seen.has(k + t) ||
        (/백일|첫돌|생일/.test(t) && (m[k] || []).some(q => q.c === 'baby'))
      )
        continue;
      seen.add(k + t);
      put(k, t, 'ev');
      n++;
    }
  } catch (e) {
    console.warn('cal ev', e);
  }
  return { m, n };
}
function aiCalNext(B) {
  let seen = [];
  try {
    seen = JSON.parse(localStorage.getItem('gia_cal_seen') || '[]');
  } catch (_) {}
  const [k, s] = B.nextCal(seen);
  try {
    localStorage.setItem('gia_cal_seen', JSON.stringify(s));
  } catch (_) {}
  return k;
}
async function aiMakeCal(sp) {
  const b = aiBaby(),
    say = t => {
      AI.doing = t;
      aiDraw();
    },
    now = new Date(),
    y = sp.cal,
    B = await GiaReact.book();
  if (!B.calYears.includes(y) || y > now.getFullYear() + 1 || y < now.getFullYear())
    return {
      body: `${now.getFullYear() >= B.calYears[0] ? `${now.getFullYear()}년과 ` : ''}${now.getFullYear() + 1}년 달력을 만들 수 있어요. 예: "${now.getFullYear() + 1}년 달력 만들어줘"`,
      data: { intro: true, card: 'book' },
    };
  if (!AI.consent) {
    try {
      const r = await DB.rpc.aiConsent();
      if (r.data) AI.consent = r.data;
    } catch (_) {}
  }
  const to = sp.to || Date.now(),
    from = sp.from || parseKey(addDays(dkey(now), -364)).getTime();
  if (AI.consent && AI.consent.chat && !AI.consent.photosAsked && !sp.pages)
    return {
      kind: 'stat',
      body: '예쁜 사진을 AI가 골라 드릴까요?',
      data: {
        intro: true,
        card: 'book',
        consent: true,
        cpic: true,
        span: { cal: y, from, to },
        cy: '네, 골라 주세요',
        cn: '그냥 만들어 주세요',
        title: '🗓️ 달력에 넣을 사진을 AI가 골라 드릴까요?',
        note: '사진을 작게 줄여 미국의 AI 회사 Anthropic에 보내면, 잘 나온 사진만 골라 달력을 만들어요. 이름과 날짜는 보내지 않아요.\n한 번만 여쭤보고, 나모 설정에서 언제든 바꿀 수 있어요.',
      },
    };
  say('달력에 넣을 사진을 찾는 중');
  let r = null;
  try {
    const x = await DB.rpc.aiFind({ p_what: 'album', p_from: new Date(from).toISOString(), p_to: new Date(to).toISOString(), p_baby: b.id });
    r = x.error ? null : x.data;
  } catch (_) {}
  if (!r) return { body: '사진을 불러오지 못했어요. 잠시 뒤에 다시 말해 주세요.' };
  if (!(r.pics || []).length)
    return {
      body: '최근 1년 동안 찍은 사진이 없어서 달력을 만들지 못했어요. 앨범에 사진을 올린 뒤 다시 말해 주세요.',
      data: { intro: true, card: 'book' },
    };
  const k = aiBookAgain(sp, r.pics) || (await aiBookPick(B, r.pics, 13, say)),
    photos = k.photos,
    all = r.n || r.pics.length;
  await signUrls([...photos, k.cover].filter(Boolean).map(p => p.p));
  await TAB.load('cal').catch(() => {});
  const mk = await aiCalMarks(y),
    title = `${y}년 ${b.name} 달력`;
  let th = sp.th || (Array.isArray(sp.pick) ? 'season' : '');
  if (!th) th = aiCalNext(B);
  const o = await B.makeBook(
    { cal: { y, th, name: b.name, marks: mk.m }, title, line: k.line, cover: k.cover, photos, dayText: x => [x, ''], load: p => aiPicBlob(p.p) },
    (i, n) => say(i < n ? `사진을 받는 중 (${i}/${n})` : '달력을 그리는 중'),
  );
  if (!o.n) return { body: '사진을 하나도 받아 오지 못했어요. 인터넷 연결을 확인하고 다시 말해 주세요.' };
  const how =
    all > o.n
      ? (k.ai ? `사진은 ${all}장 가운데 AI가 예쁜 ${o.n}장을 골랐어요.` : `사진은 ${all}장 가운데 ${o.n}장을 골랐어요.`) +
        (o.n < 12 ? ' 비슷하거나 흐린 사진을 빼고 나니 모자라서 몇 장은 두 번 넣었어요.' : '')
      : o.n < 12
        ? `사진이 ${o.n}장이라 몇 장은 두 번 넣었어요.`
        : '';
  return {
    kind: 'stat',
    body: `${title} (${o.pages}쪽)`,
    data: {
      intro: true,
      card: 'book',
      title: `🗓️ ${title}을 만들었어요`,
      book: {
        cal: y,
        from,
        to,
        title,
        pages: o.pages,
        n: o.n,
        pick: photos.map(p => [p.p, Math.round(p.x ?? -1), Math.round(p.y ?? -1), p.star ? 1 : 0, p.cap || '']),
        cv: k.cover ? k.cover.p : '',
        line: k.line || '',
        ai: k.ai ? 1 : 0,
        th,
      },
      note: `${o.pages}쪽 · ${B.calName(th)} 테마예요. 공휴일과 ${b.name} 생일${mk.n ? `, 캘린더 일정 ${mk.n}개를` : '을'} 날짜 칸에 적었어요. ${how}${o.bad ? ` ${o.bad}장은 받아 오지 못해서 뺐어요.` : ''} 나중에 정해지는 임시공휴일은 빠져 있을 수 있어요.`,
    },
    keep: { book: o.blob, title, file: `${b.name} 달력 ${y}`, thumb: URL.createObjectURL(o.thumb), imgs: o.imgs.map(x => URL.createObjectURL(x)) },
  };
}
async function aiMakeBook(sp) {
  if (sp.cal) return aiMakeCal(sp);
  sp = aiBookYear(sp);
  const b = aiBaby(),
    say = t => {
      AI.doing = t;
      aiDraw();
    };
  if (!AI.consent) {
    try {
      const r = await DB.rpc.aiConsent();
      if (r.data) AI.consent = r.data;
    } catch (_) {}
  }
  if (AI.consent && AI.consent.chat && !AI.consent.photosAsked && !sp.pages)
    return {
      kind: 'stat',
      body: '예쁜 사진을 AI가 골라 드릴까요?',
      data: {
        intro: true,
        card: 'book',
        consent: true,
        cpic: true,
        span: { from: sp.from, to: sp.to, label: sp.label, ...(sp.cut ? { cut: true } : {}) },
        cy: '네, 골라 주세요',
        cn: '그냥 만들어 주세요',
        title: '📕 예쁜 사진을 AI가 골라 드릴까요?',
        note: '사진을 작게 줄여 미국의 AI 회사 Anthropic에 보내면, 잘 나온 사진만 골라 앨범을 만들어요. 이름과 날짜는 보내지 않아요.\n한 번만 여쭤보고, 나모 설정에서 언제든 바꿀 수 있어요.',
      },
    };
  say('앨범에 넣을 사진을 찾는 중');
  let r = null;
  try {
    const x = await DB.rpc.aiFind({ p_what: 'album', p_from: new Date(sp.from).toISOString(), p_to: new Date(sp.to).toISOString(), p_baby: b.id });
    r = x.error ? null : x.data;
  } catch (_) {}
  if (!r) return { body: '사진을 불러오지 못했어요. 잠시 뒤에 다시 말해 주세요.' };
  if (!(r.pics || []).length)
    return {
      body: `${sp.label}에 찍은 사진이 없어서 앨범을 만들지 못했어요. 다른 기간을 말해 주세요. 예: "이번 달 앨범 만들어줘"`,
      data: { intro: true, card: 'book' },
    };
  const B = await GiaReact.book(),
    k = aiBookAgain(sp, r.pics) || (await aiBookPick(B, r.pics, aiBookWant(sp), say)),
    photos = k.photos;
  await signUrls([...photos, k.cover].filter(Boolean).map(p => p.p));
  let logs = [],
    days = [],
    facts = [],
    stats = [];
  if (b.born)
    try {
      days = aiDaysOf(sp.from, sp.to, 10);
      logs = await aiLogs(parseKey(days[0]).getTime(), sp.to);
      if (logs.length < 10) days = [];
      else {
        const near = Date.now() - sp.to < 2 * 864e5,
          i = near ? await DB.rpc.aiInsight({ p_baby: b.id }) : null;
        facts = i && i.data ? B.facts(i.data, b.name) : [];
        const s = sp.to - sp.from <= 62 * 864e5 ? await aiStat(sp.from, sp.to) : null;
        if (s)
          stats = [
            ['수유', s.feeds + '번'],
            ...(s.ml > 0 ? [['젖병으로', (s.ml / 1000).toFixed(1) + 'L']] : []),
            ['기저귀', s.diapers + '번'],
            ['찍은 사진', (r.n || r.pics.length) + '장'],
          ].filter(x => !/^0(?:번|장)$/.test(x[1]));
      }
    } catch (e) {
      console.warn('book logs', e);
      days = [];
    }
  const all = sp.label === '태어나서 지금까지',
    mon = sp.label === '이번 달' || sp.label === '지난달' ? new Date(sp.from).getMonth() + 1 + '월' : sp.label,
    title = all ? `${b.name}의 앨범` : `${b.name}의 ${mon} 앨범`,
    Y = k => {
      const [y, m, d] = k.split('-');
      return `${y}년 ${+m}월 ${+d}일`;
    },
    D0 = photos[0].d,
    D1 = photos[photos.length - 1].d,
    g = (S.babies.find(x => x.id === b.id) || {}).baby_gender || S.fam.baby_gender;
  await aiThemes(B, sp.th);
  const th = sp.th ? (sp.th === 'classic' || B.themeBy(sp.th) ? sp.th : 'classic') : Array.isArray(sp.pick) ? 'classic' : aiThemeNext(B); // 예전에 만든 앨범은 그때 모습(기본)으로
  const o = await B.makeBook(
    {
      theme: th,
      title,
      sub: D0 === D1 ? Y(D0) : `${Y(D0)} ~ ${D0.slice(0, 4) === D1.slice(0, 4) ? Y(D1).replace(/^\d+년 /, '') : Y(D1)}`,
      foot: '우리 가족의 기록',
      line: k.line,
      gender: g,
      cover: k.cover,
      photos,
      logs,
      days,
      facts,
      stats,
      dayText: k => {
        const n = S.fam.baby_birth ? Math.round((parseKey(k) - parseKey(String(S.fam.baby_birth).slice(0, 10))) / 864e5) : -1;
        return [`${+k.slice(5, 7)}월 ${+k.slice(8)}일`, n === 0 ? '태어난 날' : n === 99 ? '백일' : n > 0 ? GiaReact.ageText(n) : ''];
      },
      load: p => aiPicBlob(p.p),
    },
    (i, n) => say(i < n ? `사진을 받는 중 (${i}/${n})` : '책으로 엮는 중'),
  );
  if (!o.n) return { body: '사진을 하나도 받아 오지 못했어요. 인터넷 연결을 확인하고 다시 말해 주세요.' };
  const all1 = r.n || r.pics.length,
    how =
      all1 > o.n
        ? (k.ai ? `${all1}장 가운데 AI가 예쁜 ${o.n}장을 골랐어요.` : `${all1}장 가운데 ${o.n}장을 골랐어요.`) +
          (k.why === 'daily' ? ' 오늘은 AI로 고르는 횟수를 다 써서 휴대폰이 골랐어요.' : '')
        : `사진 ${o.n}장이에요.`;
  return {
    kind: 'stat',
    body: `${title} (${o.pages}쪽)`,
    data: {
      intro: true,
      card: 'book',
      title: `📕 ${title}을 만들었어요`,
      book: {
        from: sp.from,
        to: sp.to,
        label: sp.label,
        title,
        pages: o.pages,
        n: o.n,
        pick: photos.map(p => [p.p, Math.round(p.x ?? -1), Math.round(p.y ?? -1), p.star ? 1 : 0, p.cap || '']),
        cv: k.cover ? k.cover.p : '',
        line: k.line || '',
        ai: k.ai ? 1 : 0,
        th,
      },
      note: `${o.pages}쪽 · ${B.themeName(th)} 테마예요. ${sp.cut ? '앨범은 최대 1년까지라 최근 1년으로 만들었어요. ' : ''}${how}${o.bad ? ` ${o.bad}장은 받아 오지 못해서 뺐어요.` : ''}`,
    },
    keep: { book: o.blob, title, file: aiBookFile(sp), thumb: URL.createObjectURL(o.thumb), imgs: o.imgs.map(b => URL.createObjectURL(b)) },
  };
}
async function aiPicSmall(p) {
  const u = (S.urls['t800:' + p] || {}).url;
  if (u)
    try {
      const f = await fetch(u);
      if (f.ok) return await f.blob();
    } catch (_) {}
  return aiPicBlob(p);
} // 살펴볼 때는 작은 사진이면 충분
// 앨범에 넣을 사진 한 장: 원본을 세 번까지(두 번째부터는 주소를 새로 받아 저장해 둔 것 없이), 그래도 안 되면 작은 사진으로라도
async function aiPicBlob(p) {
  const get = async (u, o) => {
    if (!u) throw new Error('no url');
    const c = new AbortController(),
      t = setTimeout(() => c.abort(), 25000);
    try {
      const f = await fetch(u, { ...o, signal: c.signal });
      if (!f.ok) throw new Error('img ' + f.status);
      const b = await f.blob();
      if (b.size < 200 || /^text\//.test(b.type)) throw new Error('img empty');
      return b;
    } finally {
      clearTimeout(t);
    }
  };
  for (let i = 0; i < 3; i++) {
    try {
      if (i) {
        await aiWait(500 * i);
        delete S.urls[p];
        await signUrls([p]);
      }
      return await get(urlOf(p), i ? { cache: 'reload' } : {});
    } catch (e) {
      if (i === 2) console.warn('book pic', p, e);
    }
  }
  await signThumbs([p], 800);
  return get((S.urls['t800:' + p] || {}).url);
}
// 앨범을 앱 안에서 한 장씩 넘겨 봄
function aiBookView(k) {
  if (k && k.imgs && k.imgs.length) openViewer(k.imgs.map(src => ({ src, name: k.title || 'gia', book: k })));
}
function aiBookKeep(k) {
  const old = Object.entries(AI.keep).filter(([, x]) => x && x.imgs && x !== k);
  old.slice(0, Math.max(0, old.length - 1)).forEach(([id, x]) => {
    [...x.imgs, x.thumb].forEach(u => {
      try {
        URL.revokeObjectURL(u);
      } catch (_) {}
    });
    delete AI.keep[id];
  });
} // 휴대폰 메모리: 최근 두 권만 들고 있음
async function aiBookTheme(m) {
  // 같은 사진으로 테마만 바꿔 다시 엮음 (사진을 다시 고르지 않아 돈이 안 듦)
  AI.busy = true;
  AI.seen = true;
  aiDraw(true);
  let r;
  try {
    const B = await GiaReact.book();
    const nx = m.data.book.cal ? aiCalNext : aiThemeNext;
    if (!m.data.book.cal) await aiThemes(B);
    let th = nx(B);
    if (th === (m.data.th || m.data.book.th)) th = nx(B);
    r = await aiMakeBook({ ...m.data.book, cut: false, th });
  } finally {
    AI.busy = false;
    AI.doing = '';
  }
  if (!r.keep) {
    aiDraw(true);
    return toast(r.body);
  }
  const k = (AI.keep[m.id] = r.keep),
    th = r.data.book.th;
  aiBookKeep(k);
  m.data = { ...m.data, th, note: r.data.note };
  if (typeof m.id === 'number')
    DB.rpc.aiMark({ p_id: m.id, p_patch: { th, note: r.data.note } }).then(
      () => {},
      () => {},
    );
  aiDraw(true);
  return aiBookView(k);
}
async function aiBookGet(id, how) {
  // 카드의 단추. how: save·share·send, 없으면 앱 안에서 보기
  const m = AI.msgs.find(x => x.id === id);
  if (!m || !m.data || !m.data.book || AI.busy) return;
  let k = AI.keep[id];
  try {
    if (how === 'theme') return await aiBookTheme(m);
    if (!k || !k.book) {
      // 앱을 다시 켠 뒤에는 새로 만듦(파일은 서버에 남기지 않으므로)
      AI.busy = true;
      AI.seen = true;
      aiDraw(true);
      let r;
      try {
        r = await aiMakeBook(m.data.th ? { ...m.data.book, th: m.data.th } : m.data.book);
      } finally {
        AI.busy = false;
        AI.doing = '';
      }
      if (!r.keep) {
        aiDraw(true);
        return toast(r.body);
      }
      k = AI.keep[id] = r.keep;
      aiBookKeep(k);
      m.data = { ...m.data, note: r.data.note };
      aiDraw();
    }
    return how ? await aiBookOut(k, how) : aiBookView(k);
  } catch (e) {
    console.warn('book', e);
    aiDraw();
    toast('앨범을 열지 못했어요. 다시 눌러 주세요.');
  }
}
