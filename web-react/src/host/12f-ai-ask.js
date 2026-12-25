/* 나모 물음에 답하기·설정 창 */

// ----- 물음에 답하기: 숫자는 서버가 센 것 그대로 -----
async function aiStat(from, to) {
  const b = aiBaby();
  if (!b.id) return null;
  const { data, error } = await DB.rpc.aiStats({ p_baby: b.id, p_from: new Date(from).toISOString(), p_to: new Date(to).toISOString() });
  return error ? null : data;
}
const aiFeedText = s => `${s.feeds}회` + (s.ml > 0 ? ` · ${s.ml}ml` : '');
async function aiAsk(kind, opt = {}) {
  if (kind.startsWith('e:del:')) {
    await TAB.load('cal');
    const e = await aiEvGet(kind.slice(6));
    return e ? aiEvCard({ ...aiEvOf(e), op: 'del' }) : { body: '그 일정을 찾지 못했어요. 이미 지워졌을 수 있어요.' };
  }
  if (kind === 'insight') return aiInsight();
  if (kind === 'cal') return aiMakeCal({ cal: opt.year || GiaReact.brain.calAsk('달력 만들어줘') });
  if (kind === 'book') {
    const sp = aiSpan(opt.text || '', opt.range);
    return sp ? aiMakeBook(sp) : aiBookAsk();
  }
  if (kind.startsWith('f:')) return aiFind(kind.slice(2), kind === 'f:event' ? '이번 주' : '오늘');
  const b = aiBaby(),
    now = Date.now(),
    day0 = parseKey(dkey(new Date())).getTime();
  if (kind === 'help')
    return {
      body: '이런 걸 할 수 있어요.\n· "분유 80 먹었어", "기저귀 갈았어", "방금 잠들었어"처럼 말하면 바로 기록해요. 잘못 남겼으면 카드의 되돌리기를 누르세요.\n· 오늘 수유량, 어젯밤 잠, 이번 주 리포트, 다음 예방접종을 알려드려요.\n· "작년 이맘때 사진 보여줘"처럼 말하면 그때 사진을 여기로 보내드려요.\n· 기록에서 재미있는 점을 찾아 그림으로 보여드리고, "이번 달 앨범 만들어줘"라고 하면 PDF 앨범을 만들어 드려요.\n· 육아하다 궁금한 것은 편하게 물어보세요(진단이나 약 용량은 알려드리지 않아요).\n· "오늘 사진 올라왔어?", "내일 일정 뭐야?", "몸무게 몇이야?"처럼 우리 앱에 있는 것도 물어보세요.\n· "내일 3시 소아과 넣어줘"처럼 말하면 캘린더에 넣어 드려요.\n· 지금 문 연 동네 소아과를 찾아드려요.\n· 정부 혜택, 청약 공고, 아이 적금과 대출 금리를 찾아드려요.\n· 아침마다 밤사이 기록을 정리해서 보내드려요. 오른쪽 위 ⓘ에서 시각을 바꾸거나 끌 수 있어요.',
    };
  if (kind === 'loan') {
    // 신생아 특례대출: 숫자(금리·한도·소득 기준)는 자주 바뀌어서 말하지 않고, 정부 공식 안내로 연결만 함
    const d = aiDays(),
      in2y = d != null && d >= 0 && d < 730,
      M = 'https://www.myhome.go.kr/hws/portal/cont/';
    const when = in2y
      ? `${b.name} 기준으로는 태어난 지 2년이 안 돼서 시기 조건에 들어요(${fmtDate(addDays(String(S.fam.baby_birth).slice(0, 10), 729))}까지).`
      : d == null
        ? '아기가 태어난 뒤 2년 안에 신청하는 제도예요.'
        : `${b.name} 기준으로는 태어난 지 2년이 지나서 시기 조건에 들지 않아요. 일반 버팀목·디딤돌은 아래 주택금융 안내에서 볼 수 있어요.`;
    return {
      kind: 'stat',
      body: '신생아 특례대출 안내',
      data: {
        title: '🏠 신생아 특례대출 (주택도시기금)',
        rows: [
          { t: '신생아 특례 버팀목대출', s: '전세 자금 · 국토교통부 마이홈 공식 안내', u: M + 'selectBabySpecialCaseCrutchLoneView.do', g: 3 },
          { t: '신생아 특례 디딤돌대출', s: '집 살 때 · 국토교통부 마이홈 공식 안내', u: M + 'selectBabySpecialCaseStepStoneLoneView.do', g: 3 },
          { t: '주택금융 전체 안내', s: '버팀목·디딤돌 등 · 국토교통부 마이홈', u: M + 'selectHousingFinanceView.do', g: 3 },
        ],
        note: `대출을 신청하는 날 기준으로 2년 안에 아기를 낳은 집(2023년 1월 1일 이후 출생)이 대상인 제도예요. ${when} 소득·자산 기준도 있으니 되는지는 공식 안내와 은행에서 꼭 확인해 주세요. 저는 대출을 권하거나 가능 여부를 판단하지 않아요.`,
      },
    };
  }
  if (kind === 'wed') {
    // 신혼·부부 혜택 (혼인신고를 했다고 알려준 사람에게)
    let g = null;
    try {
      const r = await DB.rpc.govList();
      g = r.error ? null : r.data;
    } catch (_) {}
    if (!g) return { body: '혜택 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.as_of) return { body: '혜택 정보를 아직 받아오지 못했어요. 준비되면 여기서 바로 보여드릴게요.' };
    const asks = [{ k: 'home', t: '🏢 청약 공고 보기' }];
    if (AI.prefs && AI.prefs.married === false)
      return {
        kind: 'stat',
        body: '혼인신고 전이라고 적어 두셨어요',
        data: {
          title: '💍 신혼·부부 혜택',
          note: '혼인신고는 아직 안 하셨다고 적어 두셨어요. 부부 혜택은 대부분 신고한 뒤에 받을 수 있어서, 지금은 아이 기준 혜택과 청약 공고를 보시는 게 좋아요. 신고하셨다면 바꿔 주세요.',
          go: 'region',
          goText: '혼인신고 했어요',
          asks: [{ k: 'gov', t: '🎁 아이 혜택 보기' }, ...asks],
        },
      };
    if (!(AI.prefs && AI.prefs.married === true))
      return {
        kind: 'stat',
        body: '혼인신고 여부를 알려주세요',
        data: {
          title: '💍 신혼·부부 혜택',
          note: '혼인신고를 했는지, 언제 했는지 알려주시면 신혼·부부에게 해당할 수 있는 혜택을 골라 드려요.',
          go: 'region',
          goText: '우리 집 정보 알려주기',
          asks,
        },
      };
    const rows = aiGovRows(g.wed),
      asOf = fmtDate(dkey(new Date(g.as_of))),
      src = `출처: 행정안전부 공공서비스(혜택) 정보 · ${asOf}에 받아옴`;
    const where = g.sgg || g.sido,
      ask = where ? '' : ' 사는 곳을 알려주시면 우리 동네 혜택도 찾아드려요.';
    if (!rows.length)
      return {
        kind: 'stat',
        body: '지금 보여드릴 신혼·부부 혜택이 없어요',
        data: {
          title: '💍 신혼·부부 혜택',
          note: `조건에 맞는 혜택을 찾지 못했어요.${ask} ${src}`,
          asks,
          ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }),
        },
      };
    return {
      kind: 'stat',
      body: `신혼·부부 혜택 ${rows.length}건`,
      data: {
        title: '💍 확인해 볼 신혼·부부 혜택',
        rows,
        note: `혼인 기간·소득 같은 조건은 각 안내에서 꼭 확인해 주세요.${ask}`,
        src,
        asks,
        ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }),
      },
    };
  }
  if (kind === 'hosp') {
    // 동네 소아과: 공공 자료의 진료시간으로 지금 여는 곳, 늦게까지 하는 곳 먼저. 후기는 네이버 지도로 연결만 함(점수·순위를 매기지 않음)
    const rg = opt.region || null,
      on = opt.day && opt.day !== dkey(new Date()) ? opt.day : null;
    let g = null;
    try {
      const r = await DB.rpc.giaHosp({ ...(rg ? { sido: rg.sido, sgg: rg.sgg } : {}), ...(on ? { on } : {}) });
      g = r.error ? null : r.data;
    } catch (_) {}
    const em = '숨쉬기 힘들어하거나 축 처지는 등 급하면 바로 119에 전화하세요.',
      ctx = { k: 'hosp', region: rg, day: on };
    if (g && (g.off === 'region' || g.off === 'sgg'))
      return {
        kind: 'stat',
        body: '사는 곳을 알려주세요',
        data: {
          title: '🏥 동네 소아과',
          note: `"송파구 소아과"처럼 동네를 말해 주세요. 사는 곳을 적어 두면 다음부터 바로 찾아드려요. ${em}`,
          go: 'region',
          goText: '사는 곳 적어 두기',
          ctx,
        },
      };
    if (!g || !g.items)
      return {
        body: '병원 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요. 급하면 119에 전화하면 지금 문 연 병원을 알려줘요.',
        data: { ctx },
      };
    const nv = x => `https://map.naver.com/p/search/${encodeURIComponent((String(x.addr).split(' ').slice(1, 3).join(' ') + ' ' + x.name).trim())}`,
      dong = x => {
        const m = /\(([^,)]*(?:동|읍|면|리|가))[,)]/.exec(x.addr);
        return m ? m[1] : String(x.addr).split(' ').slice(2, 4).join(' ').replace(/,$/, '');
      };
    const row = (x, h) => ({
      h,
      t: x.name,
      u: nv(x),
      tel: x.tel,
      s: [
        on ? x.hours || '쉬는 날' : x.now ? `진료 중 · ${String(x.hours).split('~')[1] || ''}까지` : x.hours ? `오늘 ${x.hours}` : '오늘 쉬어요',
        x.moon ? '달빛어린이병원' : '',
        dong(x),
      ]
        .filter(Boolean)
        .join(' · '),
    });
    const place = String(g.region).split(' ').pop(),
      when = on ? fmtDate(on) : '';
    const rows = on
      ? g.items.filter(x => x.hours).map(x => row(x, ''))
      : [
          ...g.items.filter(x => x.now).map(x => row(x, '')),
          ...(g.moon || []).map(x => row(x, '조금 멀지만 지금 여는 달빛어린이병원')),
          ...g.items
            .filter(x => !x.now)
            .slice(0, g.open >= 4 ? 0 : 4)
            .map(x => row(x, '지금은 닫은 곳')),
        ];
    const title = on
      ? `🏥 ${when} 여는 ${place} 소아과`
      : g.open
        ? `🏥 ${place}에 지금 ${g.open}곳이 진료 중이에요`
        : `🏥 ${place}에 지금 연 소아과가 없어요`;
    const note = `${on ? '' : g.now + ' 기준, 늦게까지 하는 곳부터예요. '}누르면 네이버 지도에서 후기를 볼 수 있어요. 임시 휴진이 있을 수 있으니 전화해 보고 가세요.${g.hol ? ' 공휴일 진료시간으로 봤어요.' : ''} ${em}`,
      src = '출처: 국립중앙의료원 병·의원 정보';
    if (!rows.length)
      return {
        kind: 'stat',
        body: '소아과를 찾지 못했어요',
        data: {
          title: on ? `🏥 ${when}에 여는 ${place} 소아과를 못 찾았어요` : title,
          note: `다른 동네를 말해 주시면 거기서 찾아볼게요. ${em}`,
          ctx,
        },
      };
    return { kind: 'stat', body: title.slice(3), data: { title, rows: rows.slice(0, 12), few: 3, note, src, ctx } };
  }
  if (kind === 'home') {
    // 청약·분양 공고 (LH·청약홈)
    const links = { t: '청약홈 열기', u: 'https://www.applyhome.co.kr' };
    let g = null;
    try {
      const r = await DB.rpc.homeList();
      g = r.error ? null : r.data;
    } catch (_) {}
    if (!g) return { body: '청약 공고를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.sido)
      return {
        kind: 'stat',
        body: '사는 곳을 알려주세요',
        data: {
          title: '🏢 청약 공고',
          note: '사는 시·도를 알려주시면 지금 열려 있는 아파트 청약과 LH 분양·임대 공고를 찾아드려요. 새 공고가 나오면 아침 브리핑에서도 알려드려요.',
          go: 'region',
          goText: '사는 곳 알려주기',
          link: links,
        },
      };
    const src = `출처: LH 분양임대공고${g.ah ? ' · 한국부동산원 청약홈' : ''}${g.as_of ? ' · ' + fmtDate(dkey(new Date(g.as_of))) + '에 받아옴' : ''}`,
      rows = aiHomeRows(g.items);
    if (!rows.length)
      return {
        kind: 'stat',
        body: '지금 열려 있는 청약 공고가 없어요',
        data: { title: `🏢 ${g.sido} 청약 공고`, note: `지금 접수 중이거나 예정인 공고를 찾지 못했어요. ${src}`, link: links },
      };
    return {
      kind: 'stat',
      body: `${g.sido} 청약 공고 ${rows.length}건`,
      data: {
        title: `🏢 ${g.sido} 청약 공고`,
        rows,
        note: '자격과 일정은 공고문에서 꼭 확인해 주세요. 바뀌거나 취소될 수 있어요.',
        src,
        link: links,
      },
    };
  }
  if (kind === 'fin' || kind === 'finRent' || kind === 'finMort') {
    // 은행 상품: 금융감독원에 공시된 값만 보여줌(추천·판단·신청 연결 없음)
    const pk = kind === 'fin' ? 'saving' : kind === 'finRent' ? 'rent' : 'mortgage',
      title = { saving: '🏦 아이·출산 우대가 있는 적금', rent: '🏦 은행 전세자금대출 금리', mortgage: '🏦 은행 주택담보대출 금리' }[pk];
    const asks = [
      { k: 'fin', t: '아이 적금' },
      { k: 'finRent', t: '전세대출 금리' },
      { k: 'finMort', t: '주택담보대출 금리' },
    ]
      .filter(x => x.k !== kind)
      .concat(pk === 'saving' ? [] : [{ k: 'loan', t: '신생아 특례대출' }]);
    const link = { t: '금융상품한눈에 열기', u: 'https://finlife.fss.or.kr' };
    let g = null;
    try {
      const r = await DB.rpc.finList({ p_kind: pk });
      g = r.error ? null : r.data;
    } catch (_) {}
    if (!g) return { body: '금리 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    const pct = v => `연 ${Number(v).toFixed(2)}%`,
      items = g.items || [];
    if (!items.length)
      return {
        kind: 'stat',
        body: '금리 정보를 아직 받아오지 못했어요',
        data: { title, note: '준비되면 여기서 보여드릴게요. 그 전에는 금융감독원 금융상품한눈에에서 볼 수 있어요.', link },
      };
    const rows = items.map(x => ({
      t: `${x.bank} · ${x.name}`,
      h: '',
      u: '',
      s:
        pk === 'saving'
          ? [
              `${x.term ? x.term + '개월 ' : ''}기본 ${pct(x.rate_lo)}`,
              x.rate_hi > x.rate_lo ? `우대 조건을 모두 채우면 ${pct(x.rate_hi)}` : '',
              x.detail ? '대상: ' + x.detail : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : `${pct(x.rate_lo)} ~ ${pct(x.rate_hi)}`,
    }));
    const src = `출처: 금융감독원 금융상품한눈에${g.as_of ? ' · ' + fmtDate(dkey(new Date(g.as_of))) + '에 받아옴' : ''}`;
    return {
      kind: 'stat',
      body: title.slice(3),
      data: {
        title,
        rows,
        asks,
        link,
        note:
          (pk === 'saving' ? '우대 조건까지 채웠을 때 금리가 높은 순서예요.' : '은행별 최저 금리가 낮은 순서예요. 실제 금리는 사람마다 달라요.') +
          ' 가입 전에 은행에서 꼭 확인해 주세요. 상품을 권하는 것은 아니에요.',
        src,
      },
    };
  }
  if (kind === 'gov') {
    let g = null;
    try {
      const r = await DB.rpc.govList();
      g = r.error ? null : r.data;
    } catch (_) {}
    if (!g) return { body: '혜택 정보를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!g.as_of) return { body: '혜택 정보를 아직 받아오지 못했어요. 준비되면 여기서 바로 보여드릴게요.' };
    const rows = aiGovRows(g.items),
      asOf = fmtDate(dkey(new Date(g.as_of))),
      src = `출처: 행정안전부 공공서비스(혜택) 정보 · ${asOf}에 받아옴`;
    const where = g.sgg || g.sido,
      ask = where ? '' : ' 사는 곳을 알려주시면 우리 동네 혜택도 찾아드려요.';
    if (!rows.length)
      return {
        kind: 'stat',
        body: '지금 보여드릴 혜택이 없어요',
        data: {
          title: '🎁 받을 수 있는 혜택',
          note: `조건에 맞는 혜택을 찾지 못했어요.${ask} ${src}`,
          ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }),
        },
      };
    return {
      kind: 'stat',
      body: `확인해 볼 혜택 ${rows.length}건`,
      data: {
        title: `🎁 ${b.name}네가 받을 수 있을지 확인해 볼 혜택`,
        rows,
        note: `도움이 큰 것부터 골랐어요. 누르면 신청 방법까지 자세히 볼 수 있어요. 조건은 신청할 때 한 번 더 확인해 주세요.${ask}`,
        src,
        ...(where ? {} : { go: 'region', goText: '사는 곳 알려주기' }),
      },
    };
  }
  if (kind === 'due') {
    const left = aiDueLeft(),
      d = aiDays();
    if (left != null)
      return {
        kind: 'due',
        body: `부모급여·아동수당 신청 기한이 ${left === 0 ? '오늘까지예요' : left + '일 남았어요'}`,
        data: { left, until: addDays(String(S.fam.baby_birth).slice(0, 10), 59), name: b.name },
      };
    return { kind: 'due', body: '부모급여·아동수당 신청 안내', data: { ...(d != null && d > 59 ? { late: true } : {}) } };
  }
  if (!b.born || !b.id) return { body: '아기가 태어나고 기록이 쌓이면 알려드릴게요.' };
  if (kind === 'vax') {
    let v = null;
    try {
      v = await aiVaxNext();
    } catch (_) {}
    if (!v || !v.length)
      return {
        kind: 'stat',
        body: '다가오는 예방접종이 없어요',
        data: {
          title: '💉 다음 예방접종',
          note: '앞으로 두 달 안에 예정된 접종·검진이 없어요. 캘린더에서 전체 일정을 볼 수 있어요.',
          go: 'cal',
          goText: '캘린더 보기',
        },
      };
    return {
      kind: 'stat',
      body: `다음 예방접종: ${v[0].t}`,
      data: {
        title: '💉 다음 예방접종',
        kpis: v.slice(0, 3).map(x => aiKpi(x.when, x.t)),
        note: '표준 예방접종 일정으로 계산한 날짜예요. 실제 접종일은 병원과 상의해 주세요.',
        go: 'cal',
        goText: '캘린더 보기',
      },
    };
  }
  if (kind === 'week') {
    const a = await aiStat(day0 - 6 * 864e5, now),
      p = await aiStat(day0 - 13 * 864e5, day0 - 6 * 864e5);
    if (!a) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!(a.feeds || a.diapers || a.sleep_n))
      return { kind: 'stat', body: '이번 주 기록이 없어요', data: { title: '📊 이번 주 리포트', note: '최근 7일 동안 남긴 기록이 없어요.' } };
    const per = x => Math.round((x / 7) * 10) / 10,
      had = p && (p.feeds || p.diapers || p.sleep_n);
    const diff = (x, y, unit, whole) => {
      if (!had) return ['', null];
      const dv = whole ? Math.round((x - y) / 7) : Math.round(((x - y) / 7) * 10) / 10;
      return dv === 0 ? ['지난주와 같아요', null] : [`지난주보다 ${Math.abs(dv)}${unit} ${dv > 0 ? '많아요' : '적어요'}`, dv > 0];
    };
    const k = [];
    {
      const [d, up] = diff(a.feeds, p ? p.feeds : 0, '회');
      k.push(aiKpi('🍼 하루 수유', `${per(a.feeds)}회`, d, up));
    }
    if (a.ml > 0) {
      const [d, up] = diff(a.ml, p ? p.ml : 0, 'ml', true);
      k.push(aiKpi('🍼 하루 분유·유축', `${Math.round(a.ml / 7)}ml`, d, up));
    }
    if (a.sleep_min > 0) {
      const dm = had ? Math.round((a.sleep_min - p.sleep_min) / 7) : 0;
      k.push(
        aiKpi(
          '😴 하루 수면',
          hm(a.sleep_min / 7),
          had ? (dm === 0 ? '지난주와 같아요' : `지난주보다 ${hm(Math.abs(dm))} ${dm > 0 ? '많아요' : '적어요'}`) : '',
          had && dm !== 0 ? dm > 0 : null,
        ),
      );
    }
    {
      const [d, up] = diff(a.diapers, p ? p.diapers : 0, '회');
      k.push(aiKpi('🧷 하루 기저귀', `${per(a.diapers)}회`, d, up));
    }
    return {
      kind: 'stat',
      body: `이번 주 리포트: 하루 수유 ${per(a.feeds)}회`,
      data: {
        title: '📊 이번 주 리포트 (최근 7일 하루 평균)',
        kpis: k,
        note: '남긴 기록만으로 계산했어요. 빠진 기록이 있으면 실제와 다를 수 있어요.',
      },
    };
  }
  if (kind === 'night') {
    const from = day0 - 5 * 3600e3,
      to = Math.min(now, day0 + 9 * 3600e3),
      s = await aiStat(from, to); // 어제 저녁 7시 ~ 오늘 아침 9시
    if (!s) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
    if (!s.sleep_n)
      return {
        kind: 'stat',
        body: '어젯밤 수면 기록이 없어요',
        data: {
          title: '🌙 어젯밤 잠',
          note: `어제 저녁 7시부터 남긴 수면 기록이 없어요.${s.feeds ? ` 그 사이 수유는 ${aiFeedText(s)}였어요.` : ''}`,
        },
      };
    return {
      kind: 'stat',
      body: `어젯밤 ${hm(s.sleep_min)} 잤어요`,
      data: {
        title: '🌙 어젯밤 잠 (어제 저녁 7시 ~ 오늘 아침 9시)',
        kpis: [
          aiKpi('모두', hm(s.sleep_min)),
          aiKpi('가장 길게', hm(s.sleep_max)),
          aiKpi('잠든 횟수', `${s.sleep_n}번`),
          aiKpi('밤 수유', `${s.feeds}회`),
        ],
      },
    };
  }
  const w = opt.when && opt.when.from < now && !(opt.when.label === '오늘') ? opt.when : null,
    lb = w ? w.label : '오늘',
    days = w && !w.one ? Math.max(1, Math.round((Math.min(w.to, now) - w.from) / 864e5)) : 1,
    ctx = { k: 'stat', what: kind },
    avg = (v, f) => (days > 1 ? { d: `하루 평균 ${f(v / days)}`, up: null } : {}),
    none = `${lb}${w ? '에는' : '은 아직'}`;
  const s = await aiStat(w ? w.from : day0, w ? Math.min(w.to, now + 1000) : now + 1000),
    n1 = v => `${Math.round(v * 10) / 10}회`,
    K = (l, v, a) => ({ ...aiKpi(l, v), ...(a || {}) });
  if (!s) return { body: '기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.' };
  if (kind === 'sleep')
    return s.sleep_n
      ? {
          kind: 'stat',
          body: `${lb} ${hm(s.sleep_min)} 잤어요`,
          data: {
            title: `😴 ${lb} 잠`,
            kpis: [K('모두', hm(s.sleep_min), avg(s.sleep_min, hm)), aiKpi('가장 길게', hm(s.sleep_max)), aiKpi('잠든 횟수', `${s.sleep_n}번`)],
            ctx,
          },
        }
      : { kind: 'stat', body: `${lb} 수면 기록이 없어요`, data: { title: `😴 ${lb} 잠`, note: `${none} 수면 기록이 없어요.`, ctx } };
  if (kind === 'diaper')
    return s.diapers
      ? {
          kind: 'stat',
          body: `${lb} 기저귀 ${s.diapers}회`,
          data: {
            title: `🧷 ${lb} 기저귀`,
            kpis: [
              K('모두', `${s.diapers}회`, avg(s.diapers, n1)),
              ...(s.pee || s.poo ? [aiKpi('소변', `${s.pee}회`), aiKpi('대변', `${s.poo}회`)] : []),
            ],
            ctx,
          },
        }
      : { kind: 'stat', body: `${lb} 기저귀 기록이 없어요`, data: { title: `🧷 ${lb} 기저귀`, note: `${none} 기저귀 기록이 없어요.`, ctx } };
  if (w && kind === 'feed')
    return {
      kind: 'stat',
      body: s.feeds ? `${lb} 수유 ${aiFeedText(s)}` : `${lb} 수유 기록이 없어요`,
      data: {
        title: `🍼 ${lb} 수유`,
        ...(s.feeds
          ? {
              kpis: [
                K('모두', `${s.feeds}회`, avg(s.feeds, n1)),
                ...(s.bottle
                  ? [K('분유·유축', `${s.bottle}회` + (s.ml > 0 ? ` · ${s.ml}ml` : ''), s.ml > 0 ? avg(s.ml, v => Math.round(v) + 'ml') : null)]
                  : []),
                ...(s.breast ? [aiKpi('모유', `${s.breast}회` + (s.breast_min > 0 ? ` · ${hm(s.breast_min)}` : ''))] : []),
              ],
            }
          : { note: `${none} 수유 기록이 없어요.` }),
        ctx,
      },
    };
  // 수유(오늘) · 다음 수유
  const r = await aiStat(now - 48 * 3600e3, now + 1000),
    last = r && r.last_feed;
  const lastNote = last
    ? `마지막 수유는 ${hm((now - last) / 6e4)} 전(${fmtTime(new Date(last).toISOString())})이에요. 다음 수유는 ${fmtTime(new Date(last + intervalMin() * 6e4).toISOString())}쯤이에요.`
    : '최근 이틀 동안 수유 기록이 없어요.';
  if (kind === 'next')
    return {
      kind: 'stat',
      body: last ? `마지막 수유 ${hm((now - last) / 6e4)} 전` : '수유 기록이 없어요',
      data: { title: '🍼 다음 수유', note: lastNote, ctx },
    };
  if (!s.feeds)
    return {
      kind: 'stat',
      body: '오늘 수유 기록이 없어요',
      data: { title: '🍼 오늘 수유', note: '오늘은 아직 수유 기록이 없어요. ' + lastNote, ctx },
    };
  return {
    kind: 'stat',
    body: `오늘 수유 ${aiFeedText(s)}`,
    data: {
      title: '🍼 오늘 수유',
      kpis: [
        aiKpi('모두', `${s.feeds}회`),
        ...(s.bottle ? [aiKpi('분유·유축', `${s.bottle}회` + (s.ml > 0 ? ` · ${s.ml}ml` : ''))] : []),
        ...(s.breast ? [aiKpi('모유', `${s.breast}회` + (s.breast_min > 0 ? ` · ${hm(s.breast_min)}` : ''))] : []),
      ],
      note: lastNote,
      ctx,
    },
  };
}

// ----- 혜택 '관심 없음' -----
const aiGovMsg = id => AI.msgs.find(m => m.id === id);
const aiGovShown = m => {
  const it = aiItem(m);
  return [...(it.tips || []), ...(it.gov || []), ...(it.rows || [])].filter(aiIsBen);
};
// 그 자리에 대신 보여줄 혜택 하나: 이 카드와 최근 아침 소식에 이미 나온 것은 빼고, 도움이 큰 것부터
async function aiGovNext(m, r) {
  let g = null;
  try {
    const x = await DB.rpc.govList();
    g = x.error ? null : x.data;
  } catch (_) {}
  if (!g) return null;
  const d = (m && m.data) || {},
    out = new Set([aiKey(r.t), ...((AI.prefs && AI.prefs.gov_no) || []).map(aiKey)]);
  [...(d.rows || []), ...Object.values(d.sw || {})].forEach(x => out.add(aiKey(x.t)));
  if (m) aiGovShown(m).forEach(x => out.add(aiKey(x.t)));
  const wed = r.k === 'wed' || /^💍/.test(d.title || ''),
    tip = !m || m.kind === 'brief';
  if (tip) AI.msgs.forEach(x => x.kind === 'brief' && x.data && [].concat(x.data.tip || []).forEach(t => out.add(aiKey(t.name))));
  const pick = l => aiGovRows(l, 99).find(x => aiIsBen(x) && !out.has(aiKey(x.t))) || null;
  return wed ? pick(g.wed) : pick(g.items) || (tip ? pick(g.wed) : null);
}
let _govNoQ = Promise.resolve(); // 연달아 눌러도 차례대로
function aiGovNo(id, r, quiet) {
  if (roGuard() || !r) return Promise.resolve(null);
  const k = aiKey(r.t);
  AI.prefs = { ...(AI.prefs || {}), gov_no: [...((AI.prefs && AI.prefs.gov_no) || []).filter(x => aiKey(x) !== k), r.t] }; // 누르자마자 빠짐
  aiDraw();
  return (_govNoQ = _govNoQ.then(async () => {
    const m = aiGovMsg(id);
    let next = null;
    const swap = async () => {
        next = await aiGovNext(m, r);
        if (m && next) m.data = { ...m.data, sw: { ...(m.data && m.data.sw), [k]: next } };
        aiDraw();
      },
      save = async () => {
        try {
          const { data, error } = await DB.rpc.govHide({ p_name: r.t, p_on: true, p_msg: typeof id === 'number' ? id : null, p_new: next });
          return !error && !!data;
        } catch (_) {
          return false;
        }
      };
    await swap();
    const ok = await save();
    if (ok && !next) {
      await swap(); // 하나를 빼면 서버 목록에 다음 혜택이 올라오므로 한 번 더 찾아봄
      if (next) await save();
    }
    if (!ok) {
      AI.prefs = { ...AI.prefs, gov_no: (AI.prefs.gov_no || []).filter(x => aiKey(x) !== k) };
      aiDraw();
      toast('저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요');
      return null;
    }
    if (!quiet) toast('앞으로 이 혜택은 빼고 알려드릴게요', 4500, { label: '되돌리기', fn: () => aiGovBack(r.t) });
    return { next };
  }));
}
function aiGovBack(name) {
  const k = aiKey(name),
    old = (AI.prefs && AI.prefs.gov_no) || [];
  AI.prefs = { ...(AI.prefs || {}), gov_no: old.filter(x => aiKey(x) !== k) };
  aiDraw();
  return (_govNoQ = _govNoQ.then(async () => {
    let ok = false;
    try {
      const { data, error } = await DB.rpc.govHide({ p_name: name, p_on: false });
      ok = !error && !!data;
    } catch (_) {}
    if (ok) return void toast('다시 알려드릴게요');
    AI.prefs = { ...AI.prefs, gov_no: [...(AI.prefs.gov_no || []), name] };
    aiDraw();
    toast('되돌리지 못했어요. 잠시 뒤에 다시 눌러 주세요');
  }));
}
// 말로도: "이건 관심 없어", "백일상 대여 관심없어"
async function aiGovSay(text) {
  if (!/관심\s*(?:이|은)?\s*없/.test(text) || /보여|목록|다시|되돌|취소/.test(text)) return null;
  const m = AI.msgs
    .slice(-12)
    .reverse()
    .find(x => x.role === 'ai' && aiGovShown(x).length);
  if (!m) return null;
  const l = aiGovShown(m),
    ws = text
      .split(/[\s,.!?~]+/)
      .map(w => w.replace(/(?:에는|에|은|는|이|가|을|를|도)$/, ''))
      .filter(w => w.length > 1 && !/관심|없|혜택|지원금?$|이거|그거|저거|이건|그건|나는|우리|별로/.test(w)),
    hit = l.map(r => [r, ws.filter(w => aiKey(r.t).includes(aiKey(w)) && aiKey(w)).length]).sort((a, b) => b[1] - a[1]);
  const r = hit[0][1] > 0 && (hit.length < 2 || hit[0][1] > hit[1][1]) ? hit[0][0] : l.length === 1 && !ws.length ? l[0] : null;
  if (!r) {
    if (ws.length && !hit[0][1]) return null; // 혜택 이야기가 아님
    return { body: '어떤 혜택을 뺄까요? 이름을 말씀해 주시거나, 혜택을 눌러 펼친 뒤 "관심 없음"을 눌러 주세요.' };
  }
  const x = await aiGovNo(m.id, r, true);
  if (!x) return { body: '저장하지 못했어요. 잠시 뒤에 다시 말씀해 주세요.' };
  return { body: `네, 앞으로 이 혜택은 빼고 알려드릴게요.\n· 뺀 혜택: ${r.t}${x.next ? `\n· 대신 넣은 혜택: ${x.next.t}` : ''}` };
}

// ----- 설정 (ⓘ) -----
async function aiPrefsSave(patch) {
  try {
    const { data, error } = await DB.rpc.aiPrefsSet({ p: patch });
    if (error || !data) {
      toast('저장하지 못했어요');
      return null;
    }
    AI.prefs = data;
    return data;
  } catch (_) {
    toast('저장하지 못했어요');
    return null;
  }
}
async function aiSettings(edit) {
  if (!AI.consent) {
    try {
      const r = await DB.rpc.aiConsent();
      if (r.data) AI.consent = r.data;
    } catch (_) {}
  }
  const b = aiBaby();
  openReactSheet(
    'aiSet',
    {
      key: 'as' + Date.now(),
      edit: !!edit,
      topics: AI_TOPICS,
      chat: !!(AI.consent && AI.consent.chat),
      data: !!(AI.consent && AI.consent.data),
      photos: !!(AI.consent && AI.consent.photos),
      prefs: AI.prefs || { talk: true, brief: true, brief_min: 480, due: true, quiet: true },
      av: GiaReact.NAMO,
      boy: b.boy,
      name: b.name,
    },
    {
      consent: on => aiConsentSet(on),
      cdata: on => aiDataSet(on),
      cpic: on => aiPhotosSet(on),
      save: p => aiPrefsSave(p),
      regions: () => aiRegions(),
    },
    true,
  );
}
function aiMic() {
  openVoiceLog();
}
