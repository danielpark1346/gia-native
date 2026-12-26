// 화면 계산: feed — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.

// 수유 가이드: 생후 날짜(주차)에 맞는 일반 참고 정보. 의학적 판단은 담당 소아청소년과에.
// g = [시기 이름, 하루 횟수, 간격], tips = 그 시기에 도움이 되는 것
const GUIDE = [
  [
    7,
    ['생후 1주', '8~12회', '2~3시간'],
    [
      '처음 며칠은 몸무게가 조금 줄어드는 게 보통이고, 생후 10~14일쯤 태어날 때 몸무게로 돌아와요.',
      '소변 횟수가 날마다 늘어서 일주일쯤엔 하루 6회 이상이 돼요.',
      '피부·눈 흰자가 노랗게 점점 진해지거나 잘 안 먹고 처지면 바로 진료받으세요.',
    ],
  ],
  [
    14,
    ['생후 2주', '8~12회', '2~3시간'],
    [
      '태어날 때 몸무게를 되찾는 시기예요. 영유아 검진에서 확인해요.',
      '2~3주 무렵 급성장기가 오면 갑자기 자주 찾아요. 며칠 지나면 다시 돌아와요.',
      '먹다가 자주 쉬면 트림을 한 번 시키고 이어서 먹여 보세요.',
    ],
  ],
  [
    28,
    ['생후 3~4주', '8~12회', '2~3시간'],
    [
      '급성장기로 수유가 잦아질 수 있어요. 배고픔 신호에 맞춰 주세요.',
      '먹은 뒤 조금 게워내는 건 흔해요. 뿜듯이 세게 토하면 진료받으세요.',
      '첫 달에 4~5시간 넘게 안 먹고 자는 게 반복되면 소아청소년과와 상의하세요.',
    ],
  ],
  [
    60,
    ['생후 1~2개월', '8~10회', '2~3시간'],
    [
      '6주 무렵 또 한 번 급성장기가 올 수 있어요.',
      '밤에 한 번 조금 길게 자기 시작하는 아기도 있어요.',
      '소변 하루 6회 이상이면 잘 먹고 있다는 신호예요.',
    ],
  ],
  [
    90,
    ['생후 2~3개월', '7~9회', '2.5~3.5시간'],
    [
      '수유 간격이 조금씩 늘어나요. 아기마다 차이가 커요.',
      '먹다가 주변을 두리번거리면 조용하고 어두운 곳에서 먹여 보세요.',
      '눈을 맞추고 웃기 시작하는 시기라 수유 시간이 좋은 놀이 시간이 돼요.',
    ],
  ],
  [
    120,
    ['생후 3~4개월', '6~8회', '3~4시간'],
    [
      '한 번에 먹는 양이 늘고 횟수는 줄어요.',
      '밤잠이 길어지는 아기가 많아요. 억지로 깨워 먹일 필요는 보통 없어요.',
      '이유식은 아직 일러요. 4~6개월 사이에 시작 시기를 소아청소년과와 상의하세요.',
    ],
  ],
  [
    180,
    ['생후 4~6개월', '5~7회', '3~4시간'],
    [
      '목을 잘 가누고, 받쳐 주면 앉고, 음식에 관심을 보이면 이유식 준비 신호예요.',
      '이유식을 시작해도 아직은 모유·분유가 주된 영양이에요.',
      '첫 이유식은 쌀미음처럼 한 가지씩, 며칠 간격으로 새 음식을 더해요.',
    ],
  ],
  [
    Infinity,
    ['생후 6개월 이후', '4~6회', '4~5시간'],
    [
      '이유식을 하루 2~3번으로 늘려가요. 철분이 든 고기·채소를 챙겨 주세요.',
      '모유·분유는 계속 함께 먹여요.',
      '컵으로 물 마시기를 조금씩 연습해 봐요.',
    ],
  ],
];
export function guideFor(n) {
  const [, g, tips] = GUIDE.find(([d]) => n <= d);
  return { g, tips, week: Math.floor(n / 7) + 1 };
}

export function createFeed(deps) {
  const D = deps; // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function cardModel(p) {
    const photos = [...p.post_photos].sort((a, b) => a.sort - b.sort);
    const cmts = [...p.post_comments].filter(D.devCommentVis).sort((a, b) => a.created_at.localeCompare(b.created_at));
    const name = D.nameOf(p.created_by);
    const f = photos[0];
    const ar = f?.width && f?.height ? Math.min(1.91, Math.max(0.8, f.width / f.height)) : 0.8;
    // 좋아요는 지금 가족 명단에 있는 사람만 셈·표시 (가족을 나간 사람·손님 계정은 '가족님'으로 안 보이게).
    // 명단에 없는 사람이 있으면 명단을 다시 받음 → 방금 들어온 가족은 곧 이름으로 보임
    const allLikeU = D.likeUids(p.post_likes);
    D.noteUnknownPeople(allLikeU);
    const likeU = allLikeU.filter(u => D.isMember(u));
    const likers = likeU.map(u => D.nameOf(u));
    const cat = p.category || 'baby';
    const capTags = D.captionTags(p.caption);
    const v = {
      id: p.id,
      createdBy: p.created_by,
      name,
      avUrl: D.avUrl(p.created_by) || '',
      time: D.fmtTime(p.created_at),
      badge:
        D.canEdit(p) && ((p.max_chon ?? 99) !== 99 || p.vis_side)
          ? p.max_chon === -1
            ? { cls: 'vb-all', text: '🔒 지정한 사람만' }
            : { cls: D.vbClass(p.vis_side), text: '🔒 ' + D.visShort(p.max_chon) }
          : null,
      tags: [
        ...(cat === 'baby' ? [{ c: 'baby', label: D.babyTagName() }] : []),
        ...(p.tags || []).slice(0, cat === 'baby' ? 1 : 2).map(t => ({ c: 't:' + t, label: t })),
      ],
      slides: photos.map(ph =>
        D.isVid(ph)
          ? {
              key: ph.path,
              video: true,
              src: D.urlOf(ph.path),
              poster: ph.poster ? D.urlOf(ph.poster) : '',
              dur: ph.duration ? D.clock(ph.duration) : '',
            }
          : { key: ph.path, src: D.dispUrl(ph.path, 800), fallback: D.urlOf(ph.path) },
      ),
      ar,
      caption: p.caption || '',
      linkUrl: D.firstUrlOf(p.caption) || '',
      babyTag: D.babyTagName(),
      poll: D.pollModel(p),
      liked: D.iLiked(p.post_likes),
      likeN: likeU.length,
      cmtN: (p._cmtLoaded ? cmts.length : p._cmtN) || 0,
      likersText: likers.length ? `${likers[0]}님${likers.length > 1 ? ` 외 ${likers.length - 1}명` : ''}이 좋아합니다` : '',
      extraTags: (p.tags || []).filter(t => !capTags.includes(t)),
    };
    v.sig = JSON.stringify(v); // 내용이 같으면 React가 이 카드를 다시 그리지 않음
    return v;
  }
  function feedSlotModel(i) {
    // feedSlotHTML과 같은 규칙(공구 우선 → 쿠팡), 노출 집계·첫 자리 1회 고정도 동일
    const L = D.S.gg || [];
    if (L.length) {
      const idx = (i - 1) % L.length,
        g = L[idx];
      D.ggTrackLater(g.id, 'view', 'feed');
      const off = g.price != null && g.orig_price && g.orig_price > g.price ? Math.round((1 - g.price / g.orig_price) * 100) : 0;
      return {
        kind: 'gg',
        idx,
        dday: D.ggDday(g),
        image: g.image_url || '',
        brand: g.brand || '',
        title: g.title,
        descr: g.descr || '',
        price: g.price == null ? null : { off, won: D.ggWon(g.price), orig: off ? D.ggWon(g.orig_price) : '' },
      };
    }
    const C = D.S.cp || [];
    if (!C.length) return null;
    const idx = (i - 1) % C.length,
      g = C[idx];
    D.ggTrackLater(g.id, 'view', 'feed');
    if (g.id === D.S.cpPin) {
      D.S.cpPin = null;
      const sn = (D.LS.get('jia_cp_pin') || '').split(',').filter(Boolean);
      sn.push(g.id);
      D.LS.set('jia_cp_pin', sn.slice(-50).join(','));
    }
    return {
      kind: 'cp',
      idx,
      title: g.title,
      descr: g.descr || '',
      won: g.price != null ? D.ggWon(g.price) : '',
      orig: g.price != null && g.orig_price && g.orig_price > g.price ? D.ggWon(g.orig_price) : '',
      image: g.image_url || '',
      notice: D.CP_NOTICE,
    };
  }
  function feedModel(groups, view) {
    const out = { view, hasMore: !!D.S.postsHasMore, groups: [], env: D.reactEnv(), focus: D.FEED_FOCUS };
    let cc = 0,
      lastY = null;
    for (const g of groups) {
      const n = D.ageDays(g.k),
        G = { k: g.k, label: D.fmtDate(g.k), age: n != null && n >= 0 ? D.ageLabel(n) : '' };
      if (view === 'grid') {
        const y = String(g.k).slice(0, 4);
        if (y !== lastY) G.year = y;
        lastY = y;
      } // 앨범: 해가 바뀌는 곳에 연도 구분선
      if (view === 'grid') {
        let pi = 0;
        G.cells = [];
        g.items.forEach(p => {
          const phs = [...p.post_photos].sort((a, b) => a.sort - b.sort);
          if (phs.length)
            phs.forEach(ph => {
              if (D.isVid(ph))
                G.cells.push({
                  key: ph.path,
                  kind: 'video',
                  date: g.k,
                  i: pi++,
                  poster: ph.poster ? D.urlOf(ph.poster) : '',
                  src: D.urlOf(ph.path) || '',
                });
              else G.cells.push({ key: ph.path, kind: 'image', date: g.k, i: pi++, src: D.dispUrl(ph.path, 800), fallback: D.urlOf(ph.path) });
            });
          else if (!p.album_only) G.cells.push({ key: 't-' + p.id, kind: 'text', pid: p.id, text: (p.caption || '').slice(0, 80) });
        });
      } else {
        G.items = [];
        g.items.forEach(p => {
          G.items.push({ v: cardModel(p) });
          cc++;
          if (D.FEED_SLOT_EVERY > 0 && cc % D.FEED_SLOT_EVERY === 0) {
            const ad = feedSlotModel(cc / D.FEED_SLOT_EVERY);
            if (ad) G.items.push({ slot: cc / D.FEED_SLOT_EVERY, ad });
          }
        });
      }
      out.groups.push(G);
    }
    return out;
  }
  function cmtModel(pid) {
    const p = D.S.posts.find(x => x.id === pid);
    if (!p) return null;
    const all = [...(p.post_comments || [])].filter(D.devCommentVis).sort((a, b) => a.created_at.localeCompare(b.created_at));
    const ids = new Set(all.map(c => c.id));
    const one = c => {
      const mine = D.isMyUid(c.created_by) || D.isGod(),
        vmax = D.cmtVisOf(c), // 199 = 친구끼리만
        restricted = vmax !== 99 || c.vis_side;
      return {
        id: c.id,
        author: D.personM(c.created_by),
        body: c.body,
        ...(c.sticker ? { stk: D.stkSrc(c.sticker) } : {}),
        ago: D.shortAgo(c.created_at),
        edited: !!c.edited_at,
        badge: restricted && (mine || D.isParent() || D.isGod()) ? D.cmtBadge(vmax, c.vis_side) : null,
        mine,
        canDel: mine || D.isParent(),
        max: vmax,
        side: c.vis_side || null,
      };
    };
    const comments = all
      .filter(c => !c.parent_id || !ids.has(c.parent_id))
      .map(c => {
        const rs = all.filter(x => x.parent_id === c.id);
        return { ...one(c), replies: rs.map(one), open: rs.length <= 2 || D.S.openReplies.has(c.id) };
      });
    const dcv = D.defaultCmtVis();
    return {
      key: pid,
      pid,
      rev: ++D._cmtRev,
      loaded: !!p._cmtLoaded,
      comments,
      env: D.reactEnv(),
      me: D.personM(D.S.me.user_id),
      defVis: { max: dcv.max_chon, side: dcv.vis_side || null },
    };
  }
  function feedTabModel() {
    let parent = null,
      cf = null,
      name = '아기';
    try {
      if (D.S.me) {
        parent = D.isParent();
        cf = D.canFeed();
      }
      name = D.shortName();
    } catch (_) {}
    const m = {
      key: 'feedtab',
      parent,
      canFeed: cf,
      babyName: name,
      wd: D.WD.split(''),
      lullaby: D.Lullaby.current,
      pet: null,
      hint: null,
      sides: null,
      timer: null,
      sleep: null,
      bot: null,
      week: null,
      guide: null,
    };
    if (!D.S.me) return m;
    if (D.FT.pet) {
      const st = D.petState(),
        P = D.PET[st],
        full = D.fullness();
      if (st !== D._petKey) {
        D._petKey = st;
        D._petSay = P.say[Math.floor(Math.random() * P.say.length)].replace('지아', D.shortName());
      }
      const nx = D.nextFeedAt(),
        rem = nx ? (nx - Date.now()) / 6e4 : null;
      m.pet = {
        st,
        face: P.face,
        fx: P.fx,
        mood: P.mood,
        say: D._petSay,
        full,
        name: D.shortName(),
        meName: D.nameOf(D.S.me.user_id),
        last: D.lastFeed() ? `마지막 맘마 ${D.ago(D.lastFeed().started_at)}` : '아직 맘마 기록이 없어요',
        next: nx ? `다음 예정 ${D.fmtTime(nx)} · ${rem >= 0 ? D.hm(rem) + ' 후' : D.hm(-rem) + ' 지남'}` : '',
      };
    }
    if (D.FT.status) {
      const lastB = D.S.feeds.find(f => f.kind === 'breast');
      if ((D.isParent() || D.isGod()) && lastB?.detail)
        m.hint = `지난번 ${lastB.detail === 'L' ? '왼쪽' : '오른쪽'}으로 끝 → 이번엔 ${lastB.detail === 'L' ? '오른쪽' : '왼쪽'}부터 시작해요`;
    }
    if (D.FT.timers) {
      m.sides = {};
      for (const s of ['L', 'R', 'B'])
        m.sides[s] = {
          run: D.BT.side === s,
          t: D.clock(D.sideSec(s)),
          sub: D.BT.side === s ? (s === 'B' ? '먹는 중 · 탭하면 정지' : '수유 중 · 탭하면 일시정지') : D.BT.start ? '탭해서 계속' : '탭해서 시작',
        };
      const tot = D.sideSec('L') + D.sideSec('R');
      m.timer = { start: !!D.BT.start };
      if (D.BT.start) {
        const el = D.clock((Date.now() - D.BT.start) / 1000),
          remain = 60 - (Date.now() - D.BT.start) / 6e4;
        Object.assign(m.timer, {
          startAt: D.fmtTime(D.BT.start),
          el,
          bf: tot > 0 ? D.clock(tot) : null,
          f1: { over: remain <= 0, el, remain: D.hm(remain) },
        });
      }
      m.sleep = D.SL.start
        ? { t: D.clock((Date.now() - D.SL.start) / 1000), sub: `${D.fmtTime(D.SL.start)}에 잠들었어요`, btn: '깼어요 · 저장' }
        : { t: '—', sub: '아기가 잠들면 눌러주세요', btn: '잠들었어요' };
    }
    if (D.FT.bot && D.BT.botOn) m.bot = `${D.KINDS[D.BT.botKind || 'formula'].name}${D.BT.botMl ? ' ' + D.BT.botMl + 'ml' : ''}`;
    if (D.FW) {
      const { days, feeds } = D.FW,
        d0 = new Date(days[0] + 'T00:00:00+09:00'),
        d6 = new Date(days[6] + 'T00:00:00+09:00');
      m.week = {
        range: `${d0.getMonth() + 1}/${d0.getDate()} ~ ${d6.getMonth() + 1}/${d6.getDate()}`,
        atToday: D.fwEnd >= D.dkey(new Date()),
        feedsN: (feeds || []).length,
        parent: D.isParent() || D.isGod(),
        data: days.map(dk => {
          const fs = (feeds || []).filter(f => D.dkey(f.started_at) === dk),
            br = fs.filter(f => f.kind === 'breast');
          // 밤 수유 = 밤 9시~아침 7시 사이 시작한 수유, 낮 수유 = 그 밖 (유축 제외)
          const real = fs.filter(f => f.kind !== 'pump'),
            isNight = f => {
              const h = new Date(f.started_at).getHours();
              return h >= 21 || h < 7;
            },
            nCnt = real.filter(isNight).length;
          const fMl = fs.filter(f => f.kind === 'formula').reduce((a, f) => a + (f.amount_ml || 0), 0),
            pMl = fs.filter(f => f.kind === 'pumped').reduce((a, f) => a + (f.amount_ml || 0), 0);
          const lMin = Math.round(br.reduce((a, f) => a + (f.left_sec || 0) / 60, 0)),
            rMin = Math.round(br.reduce((a, f) => a + (f.right_sec || 0) / 60, 0));
          const dd = new Date(dk + 'T00:00:00+09:00');
          return {
            dk,
            cnt: real.length,
            nCnt,
            dCnt: real.length - nCnt,
            fMl,
            pMl,
            brN: br.length,
            brMin: lMin + rMin,
            lMin,
            rMin,
            lbl: dd.getMonth() + 1 + '/' + dd.getDate(),
            date: dd.getDate(),
            dow: dd.getDay(),
          };
        }),
      };
    }
    if (D.FT.guide) {
      const n = Math.max(0, D.ageDays(D.dkey(new Date())) ?? 0);
      m.guide = {
        name: D.shortName(),
        n,
        ...guideFor(n),
        today: D.S.feeds.filter(f => D.dkey(f.started_at) === D.dkey(new Date())).length,
        interval: D.hm(D.intervalMin()),
      };
    }
    return m;
  }
  return { cardModel, feedSlotModel, feedModel, cmtModel, feedTabModel };
}
