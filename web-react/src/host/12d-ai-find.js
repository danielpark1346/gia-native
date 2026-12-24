/* 나모 사진·기록 찾기 */
async function aiPicSign(l) {
  const v = (l || []).filter(x => x.v),
    i = (l || []).filter(x => !x.v);
  await Promise.all([
    signThumbs(
      i.map(x => x.p),
      800,
    ),
    signUrls([...(l || []).map(x => x.p), ...v.map(x => x.o).filter(Boolean)]),
  ]).catch(() => {});
}
function aiPic(id, idx) {
  const m = AI.msgs.find(x => x.id === id),
    l = (m && m.data && m.data.pics) || [];
  if (!l.length) return;
  aiPicSign(l).then(() =>
    openViewer(
      l.map(x => ({
        src: urlOf(x.p),
        video: !!x.v,
        poster: x.o ? urlOf(x.o) : '',
        name: 'gia',
        date: x.d || null,
        taken: x.t || null,
        fwd: { path: x.p, poster: x.o || null, w: x.w || null, h: x.h || null, video: !!x.v },
      })),
      { idx },
    ),
  );
}
const AI_FIND = {
  photo: '사진첩을 살펴보는 중',
  comment: '댓글을 살펴보는 중',
  like: '좋아요를 세는 중',
  event: '캘린더를 넘겨 보는 중',
  growth: '성장 기록을 찾는 중',
  visit: '누가 다녀갔는지 보는 중',
  health: '건강 기록을 찾는 중',
};
async function aiFind(what, text, opt = {}) {
  const past = what === 'photo' || what === 'taken' ? GiaReact.pastOf(text, Date.now(), S.fam.baby_birth) || opt.range || null : null,
    near = past ? null : GiaReact.whenOf(text),
    up = /올라|올린|올렸/.test(text) && !/찍/.test(text),
    taken =
      what === 'taken' || (what === 'photo' && (/찍/.test(text) || (!up && (!!past || !!(near && near.to <= parseKey(dkey(new Date())).getTime())))));
  if (taken) what = 'photo';
  const who = what === 'photo' ? opt.who || aiWho(text) : '',
    whoG = who && who + ((who.charCodeAt(who.length - 1) - 44032) % 28 > 0 ? '이' : '가'),
    pw = (taken ? 'taken' : what) + (who ? ':' + who : '');
  if (past && !opt.when) opt = { ...opt, when: past }; // '오늘 찍은'과 '오늘 올라온'은 다름
  const b = aiBaby(),
    now = Date.now(),
    ev = what === 'event',
    d0 = parseKey(dkey(new Date())).getTime(),
    data = x => ({ intro: true, app: true, ctx: { k: 'find', what: taken ? 'taken' : what }, ...x }); // intro: 가족 자료가 든 답은 AI 회사로 보내는 대화에서 빠짐
  if (what === 'age' && S.fam.baby_birth && /백일|돌|\d+일/.test(text)) {
    const bd = String(S.fam.baby_birth).slice(0, 10),
      m = /(\d{2,3})일/.exec(text),
      k = /백일/.test(text) ? addDays(bd, 99) : /돌/.test(text) ? `${+bd.slice(0, 4) + 1}${bd.slice(4)}` : m ? addDays(bd, +m[1] - 1) : null;
    if (k) {
      const n = Math.round((parseKey(k) - parseKey(dkey(new Date()))) / 864e5),
        nm = /백일/.test(text) ? '백일' : /돌/.test(text) ? '첫돌' : `${+m[1]}일`;
      return {
        body: `${b.name}의 ${nm}은 ${fmtDate(k)}이에요. ${n === 0 ? '바로 오늘이에요! 🎉' : n > 0 ? `${n}일 남았어요.` : `${-n}일 지났어요.`}`,
        data: data(),
      };
    }
  }
  if (what === 'age') {
    const d = aiDays();
    return {
      body:
        d == null
          ? '아직 태어난 날이 적혀 있지 않아요.'
          : d < 0
            ? '아직 태어나기 전이에요.'
            : `${b.name}${(b.name.charCodeAt(b.name.length - 1) - 44032) % 28 > 0 ? '이는' : '는'} 오늘로 ${GiaReact.ageText(d)}이에요.`,
      data: data(),
    };
  }
  const one = ev && (opt.day || (GiaReact.dayOf(text, now) || {}).day),
    w =
      opt.when ||
      (one
        ? {
            from: parseKey(one).getTime(),
            to: parseKey(one).getTime() + 864e5,
            label: one === dkey(new Date()) ? '오늘' : one === addDays(dkey(new Date()), 1) ? '내일' : fmtDate(one),
            one: true,
          }
        : null) ||
      GiaReact.whenOf(text, now, ev) ||
      (ev
        ? { from: d0, to: d0 + 31 * 864e5, label: '앞으로 한 달' }
        : what === 'photo' && (who || !/올라왔|올렸|있/.test(text))
          ? { from: d0 - (who ? 365 : 30) * 864e5, to: d0 + 864e5, label: '최근' }
          : { from: d0, to: d0 + 864e5, label: '오늘', one: true });
  AI.doing = AI_FIND[what] || '';
  aiDraw();
  let r = null;
  try {
    const x = await DB.rpc.aiFind({ p_what: pw, p_from: new Date(w.from).toISOString(), p_to: new Date(w.to).toISOString(), p_baby: b.id });
    r = x.error ? null : x.data;
  } catch (_) {}
  if (!r) return { body: '지금은 자료를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 물어봐 주세요.' };
  const ago = t => {
      const a = shortAgo(t);
      return a === '방금' ? '방금' : a + ' 전';
    },
    hm2 = t => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }),
    dayT = t => fmtDate(dkey(new Date(t))),
    topic = w.label + (/^(?:오늘|내일)$/.test(w.label) ? '은' : /^(?:어제|그제|모레)$/.test(w.label) ? '는' : '에는');
  if (what === 'photo') {
    // 앨범으로 보내지 않고, 사진을 방에 바로 보여줌. 누르면 크게 보임
    const n = r.photos + r.videos,
      verb = taken ? '찍은' : '올라온',
      cnt = x => [x.photos ? `사진 ${x.photos}장` : '', x.videos ? `영상 ${x.videos}개` : ''].filter(Boolean).join(', '),
      by = l => {
        const c = {};
        (l || []).forEach(x => {
          c[x.by] = 1;
        });
        return Object.keys(c).slice(0, 3).join(', ');
      };
    const card = async (l, title, note, body) => {
      await aiPicSign(l);
      return { kind: 'stat', body, data: data({ title, pics: l.slice(0, 24), picn: Math.max(l.length, 0), note }) };
    };
    if (n && (r.pics || []).length)
      return card(
        r.pics,
        `📷 ${w.label === '최근' ? '최근에' : w.label} ${who ? whoG + ' 올린' : verb} ${cnt(r)}`,
        `올린 사람: ${by(r.pics)}`,
        `${w.label} ${verb} ${cnt(r)}`,
      );
    let z = null;
    try {
      const x = await DB.rpc.aiFind({
        p_what: pw,
        p_from: new Date(past ? w.from - 45 * 864e5 : now - 365 * 864e5).toISOString(),
        p_to: new Date(past ? Math.min(w.to + 45 * 864e5, now + 6e4) : now + 6e4).toISOString(),
        p_baby: b.id,
      });
      z = x.error ? null : x.data;
      if (past && !((z && z.pics) || []).length) {
        const y = await DB.rpc.aiFind({
          p_what: 'taken' + (who ? ':' + who : ''),
          p_from: new Date(now - 365 * 864e5).toISOString(),
          p_to: new Date(now + 6e4).toISOString(),
          p_baby: b.id,
        });
        z = y.error ? z : y.data;
      }
    } catch (_) {} // 없으면 그 무렵, 그것도 없으면 가장 최근 것이라도
    const l = ((z && z.pics) || []).slice(0, 4),
      no = who ? `${w.label === '최근' ? '' : topic + ' '}${whoG} 올린 사진이 없어요.` : `${topic} ${past ? '' : '아직 '}${verb} 사진이 없어요.`,
      dt = l[0] && fmtDate(taken && l[0].t ? dkey(new Date(l[0].t)) : l[0].d || dkey(new Date(l[0].at)));
    return l.length
      ? card(
          l,
          `📷 ${no}`,
          past
            ? `대신 가장 가까운 사진을 가져왔어요. ${dt} 사진이에요.`
            : `대신 가장 최근 사진을 가져왔어요. ${ago(taken && l[0].t ? l[0].t : l[0].at)} 사진이에요.`,
          no,
        )
      : { body: `${no} 앨범에 올려 주시면 여기서도 보여드릴게요.`, data: data() };
  }
  if (what === 'comment')
    return r.n
      ? {
          kind: 'stat',
          body: `${w.label} 댓글 ${r.n}개`,
          data: data({
            title: `💬 ${w.label} 댓글이 ${r.n}개 달렸어요`,
            rows: r.items.map(x => ({ h: '', t: x.body, s: `${x.by} · ${ago(x.at)}`, u: '' })),
            go: 'album',
            goText: '앨범 보기',
          }),
        }
      : { body: `${topic} 새 댓글이 없어요.${r.last ? ` 마지막 댓글은 ${ago(r.last)}에 달렸어요.` : ''}`, data: data() };
  if (what === 'like')
    return {
      body: r.n ? `${w.label} 좋아요를 ${r.n}개 받았어요.\n${r.by.map(x => `${x.name} ${x.n}개`).join(', ')}` : `${topic} 새 좋아요가 없어요.`,
      data: data(),
    };
  if (ev) {
    const it = r.items || [];
    if (!it.length)
      return {
        kind: 'stat',
        body: `${w.label} 일정이 없어요`,
        data: data({ title: `📅 ${topic} 적어 둔 일정이 없어요`, go: 'cal', goText: '캘린더 보기' }),
      };
    return {
      kind: 'stat',
      body: `${w.label} 일정 ${r.n}개`,
      data: data({
        title: `📅 ${w.label} 일정 ${r.n}개`,
        rows: it.map(x => ({ h: '', t: x.t, s: dayT(x.at) + (x.all ? '' : ' ' + hm2(x.at)) + (x.done ? ' · 완료' : ''), u: '' })),
        go: 'cal',
        goText: '캘린더 보기',
      }),
    };
  }
  if (what === 'growth') {
    const one = (l, ic, a, u, dg) => {
      if (!a || !a.length) return null;
      const p = a[1],
        df = p ? Math.round((a[0].v - p.v) * 100) / 100 : 0;
      return aiKpi(
        `${ic} ${l}`,
        `${a[0].v}${u}`,
        `${fmtDate(String(a[0].on))}${df ? ` · ${fmtDate(String(p.on))}보다 ${dg(Math.abs(df))} ${df > 0 ? '늘었어요' : '줄었어요'}` : ''}`,
        null,
      );
    };
    const k = [
      one('몸무게', '⚖️', r.w, 'kg', x => (x < 1 ? Math.round(x * 1000) + 'g' : x + 'kg')),
      one('키', '📏', r.h, 'cm', x => x + 'cm'),
    ].filter(Boolean);
    return k.length
      ? {
          kind: 'stat',
          body: `${b.name} 성장: ${k.map(x => x.v).join(', ')}`,
          data: data({ title: `🌱 ${b.name}의 가장 최근 성장 기록`, kpis: k, go: 'today', goText: '성장 기록 보기' }),
        }
      : { body: '아직 적어 둔 몸무게와 키가 없어요. 오늘 화면의 성장 기록에서 남길 수 있어요.', data: data() };
  }
  if (what === 'visit') {
    const all = r.items || [],
      nm = all.filter(
        x =>
          String(text).replace(/\s+/g, '').includes(String(x.name).replace(/\s+/g, '')) ||
          (/할머니|할아버지|이모|고모|삼촌|엄마|아빠/.exec(text) || []).some(z => String(x.name).includes(z)),
      ),
      one = nm.length > 0 && nm.length < all.length;
    const l = one ? nm : all.filter(x => +new Date(x.at) >= w.from && +new Date(x.at) < w.to);
    if (one)
      return {
        body: l
          .slice(0, 4)
          .map(x => `${x.name}님은 ${ago(x.at)}에 마지막으로 다녀갔어요.`)
          .join('\n'),
        data: data(),
      };
    return {
      kind: 'stat',
      body: l.length ? `${w.label} ${l.length}명이 다녀갔어요` : `${topic} 아직 다녀간 가족이 없어요`,
      data: data({
        title: l.length ? `👀 ${w.label} ${l.length}명이 다녀갔어요` : `👀 ${topic} 아직 다녀간 가족이 없어요`,
        rows: (l.length ? l : all.slice(0, 1)).slice(0, 8).map(x => ({ h: '', t: x.name, s: `마지막 ${ago(x.at)}`, u: '' })),
      }),
    };
  }
  if (what === 'health') {
    const it = r.items || [];
    return it.length
      ? {
          kind: 'stat',
          body: `건강 기록 ${it.length}개`,
          data: data({
            title: '🏥 최근 건강 기록',
            rows: it.map(x => ({ h: '', t: x.t, s: x.on ? fmtDate(String(x.on)) : '', u: '' })),
            go: 'cal',
            goText: '캘린더 보기',
          }),
        }
      : { body: '아직 남겨 둔 건강 기록이 없어요.', data: data() };
  }
  return { body: '아직 그 자료는 찾아볼 수 없어요.' };
}
