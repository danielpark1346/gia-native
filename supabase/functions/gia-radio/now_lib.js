// 방송사 편성표에서 지금 프로그램 찾기. K-iRadio (https://github.com/blomdhal22/k-iradio) 의 nowplaying.js · schedule.js 를 묶은 것
// MIT License — Copyright (c) 2026 blomdhal22. 이 알림과 허락 글(index.ts 위쪽)을 함께 둠
// cache.js
var TtlCache = class {
  #entries = /* @__PURE__ */ new Map();
  constructor(ttlMs) {
    this.ttlMs = ttlMs;
  }
  get(key) {
    const entry = this.#entries.get(key);
    if (!entry) return void 0;
    if (Date.now() >= entry.expiresAt) {
      this.#entries.delete(key);
      return void 0;
    }
    return entry.value;
  }
  // ttlMs를 주면 이 항목만 그 시간 동안 보관한다.
  set(key, value, ttlMs = this.ttlMs) {
    this.#entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
  delete(key) {
    this.#entries.delete(key);
  }
};

// resolvers.js
var TIMEOUT_MS = 5e3;
var USER_AGENT = "GiaRadio/1.0 (+https://giafamilysns.com)";
async function fetchText(url, headers = {}, method = "GET", body = void 0) {
  const res = await fetch(url, {
    method,
    body,
    headers: { "user-agent": USER_AGENT, "accept-language": "ko-KR,ko;q=0.9", ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!res.ok) throw new Error(`${new URL(url).host} 응답 ${res.status}`);
  return res.text();
}
function kstParts(now = /* @__PURE__ */ new Date()) {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1e3);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    yyyy: String(kst.getUTCFullYear()),
    mm: pad(kst.getUTCMonth() + 1),
    dd: pad(kst.getUTCDate()),
    hhmm: `${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`,
    day: "일월화수목금토"[kst.getUTCDay()]
  };
}
var cbsSchedule = { date: null, data: null };
async function cbsTodaySchedule(now = /* @__PURE__ */ new Date()) {
  const { yyyy, mm, dd } = kstParts(now);
  const today = `${yyyy}-${mm}-${dd}`;
  if (cbsSchedule.date !== today) {
    const data = JSON.parse(
      await fetchText("https://www.cbs.co.kr/schedule/all/ajax", { "x-requested-with": "XMLHttpRequest" }, "POST")
    );
    if (data.fm?.[0]?.date !== today) throw new Error(`CBS 편성표 날짜가 오늘(${today})이 아닙니다`);
    cbsSchedule = { date: today, data };
  }
  return cbsSchedule.data;
}
var MBC_BORA_CHANNELS = { 표준FM: "sfm", FM4U: "mfm" };
async function mbcCurrentBora(now = /* @__PURE__ */ new Date()) {
  const info = JSON.parse(await fetchText("https://miniapi.imbc.com/bora/currentschedule"));
  const { yyyy, mm, dd, hhmm: hhmm2 } = kstParts(now);
  const channel = MBC_BORA_CHANNELS[info?.Channel];
  const onAir = info?.Date === `${yyyy}-${mm}-${dd}` && info.StartTime <= hhmm2 && hhmm2 < info.EndTime;
  if (!channel || !onAir || !info.BroadCastID) return null;
  return {
    channel,
    channelName: info.Channel,
    bid: info.BroadCastID,
    start: info.StartTime,
    end: info.EndTime,
    title: info.ProgramTitle,
    guest: info.Guest || null
  };
}
var MAX_CACHE_MS = 12 * 60 * 60 * 1e3;
var UNKNOWN_TOKEN_CACHE_MS = 30 * 60 * 1e3;

// schedule.js
var DAY_MIN = 24 * 60;
var SHORT_MIN = 5;
var LAST_MAX_MIN = 120;
var OFF_AIR = /정파\d*$/;
var decodeEntities = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
var cleanTitle = (s) => decodeEntities(s).replace(/\s+/g, " ").trim().replace(/\s*\(?\d+([,~]\d+)*부\)?(?=(\(재\))?$)/, "");
var json = (text) => JSON.parse(text.trim());
var hhmm = (s) => `${s.slice(0, 2)}:${s.slice(2, 4)}`;
var bis = (text) => (json(text).resultData ?? []).map((x) => ({
  time: hhmm(x.schStartTime),
  end: hhmm(x.schEndTime),
  title: decodeURIComponent(x.schKnm.replace(/\+/g, " "))
}));
var FORMATS = {
  // 지역 MBC 제주·여수·대전·광주·목포(같은 CMS). 날짜별, 05:00~다음 날 05:00
  cms: {
    dayStart: 5 * 60,
    parse: (html) => [...html.matchAll(/<li class="order\d*">([\s\S]*?)<\/li>/g)].flatMap(([, block]) => {
      const time = block.match(/<strong>\s*(\d{2}:\d{2})\s*<\/strong>/)?.[1];
      const title = block.match(/<p>([^<]*)<\/p>/)?.[1];
      return time && title ? [{ time, title }] : [];
    })
  },
  // 포항MBC. 날짜별, 05:00~
  pohang: {
    dayStart: 5 * 60,
    parse: (html) => [...html.matchAll(/<td class="time">\s*(\d{2}:\d{2})\s*<\/td>\s*<td class="left">([^<]*)([\s\S]*?)<\/td>/g)].map(([, time, title, rest]) => ({ time, title, host: rest.match(/<div[^>]*>([^<]+)<\/div>/)?.[1].trim() || null }))
  },
  // 춘천MBC. 날짜별, 05:00~. 시각은 'HH시 MM분'
  chuncheon: {
    dayStart: 5 * 60,
    parse: (html) => [...html.matchAll(/<i>(\d{2})시 (\d{2})분<\/i>[\s\S]*?<div class="title-wrap">([^<]*)/g)].map(([, hh, mm, title]) => ({ time: `${hh}:${mm}`, title }))
  },
  // 강원영동MBC. 요일별, 00:00~24:00
  gangneung: {
    dayStart: 0,
    parse: (html) => [...html.matchAll(/<td class="first">\s*(\d{2}:\d{2})\s*<\/td>\s*<td>([^<]*)<\/td>/g)].map(([, time, title]) => ({ time, title }))
  },
  bis: { dayStart: 5 * 60, parse: bis },
  // CJB. 날짜별 JSON, 05:00~29:00
  cjb: {
    dayStart: 5 * 60,
    parse: (text) => json(text).map((x) => ({ time: hhmm(x.sch_start_time), end: hhmm(x.sch_end_time), title: x.sch_knm }))
  },
  // UBC. 날짜별 JSON(실제로는 평일·일요일 고정표), 00:00~24:00
  ubc: {
    dayStart: 0,
    parse: (text) => json(text).items.map((x) => ({ time: x.start_time, end: x.end_time, title: x.title }))
  },
  // JIBS. 날짜별 JSON, 05:00~다음 날 05:00
  jibs: {
    dayStart: 5 * 60,
    parse: (text) => json(text).schedule.map((x) => ({ time: x.start_time, end: x.end_time, title: x.title }))
  },
  // KBC. 한 주(일~토)가 한 페이지. 날짜 'MM.DD' 순서대로 하루씩, 05:00~28:00
  kbc: {
    dayStart: 5 * 60,
    parse: (html, { date }) => {
      const days = [...html.matchAll(/<div class="date">([\d.]+)<\/div>/g)].map(([, md]) => md);
      const day = html.split('<div class="slide time_table">').slice(1)[days.indexOf(date.slice(5).replace("-", "."))];
      return [...(day ?? "").matchAll(/<div class="airtime">([^<]*)<\/div>[\s\S]*?<div class="text_box box1">\s*<div class="title">([^<]*)<\/div>/g)].map(([, time, title]) => ({ time, title }));
    }
  },
  // TJB. 오늘만, 05:00~. 자정 뒤 시각이 '00:00'·'25:00'처럼 섞여 있다.
  tjb: {
    dayStart: 5 * 60,
    parse: (html) => [...html.matchAll(/<td class="time">\s*(\d{2}:\d{2})\s*<\/td>[\s\S]*?<td class="program">([^<]*)<\/td>/g)].map(([, time, title]) => ({ time, title }))
  },
  // EBS FM·반디. 오늘만 JSON, 05:00~28:46, 끝 시각 있음. 다른 날 목록이면 버린다.
  ebs: {
    dayStart: 5 * 60,
    parse: (text, { date }) => json(text).program.filter((x) => x.onairDate === date.replaceAll("-", "")).map((x) => ({ time: x.start, end: x.end, title: x.title }))
  },
  // CBS 지역국(CBS 앱 API). 요일별 고정표, 00:00~24:00, 끝 시각 있음. 시각은 정수 HHMM, 하루의 끝은 2359
  cbsApp: {
    dayStart: 0,
    parse: (text) => json(text).ProgSchedule.map((x) => ({
      time: hhmm(String(x.start).padStart(4, "0")),
      end: x.end === 2359 ? "24:00" : hhmm(String(x.end).padStart(4, "0")),
      title: x.pname
    }))
  },
  // WBS. 온에어 페이지에 든 오늘 JSON, 00:00~24:00, 끝 시각 있음. 진행자는 man('진행 : 최소영 / 제작 : …')의 '진행' 칸.
  // 지역 프로그램 제목 끝의 '_부산' 등은 뗀다.
  wbs: {
    dayStart: 0,
    parse: (html) => JSON.parse(html.match(/<script type="application\/json" class="wbs-onair-day-data">([\s\S]*?)<\/script>/)[1]).items.map((x) => ({
      time: x.time_start,
      end: x.time_end,
      title: x.title.replace(/_[가-힣]+$/, ""),
      host: x.man?.match(/진행[^:/]*:\s*([^/]+)/)?.[1].trim() || null
    }))
  },
  // CPBC(본사·지역국 같은 API, 지역 번호). 날짜별 JSON, 05:00~26:00, 끝 시각 있음. '방송시간이 아닙니다'는 쉬는 시간
  cpbc: {
    dayStart: 5 * 60,
    parse: (text) => json(text).data.filter((x) => x.program?.title !== "방송시간이 아닙니다").map((x) => ({ time: x.startTime, end: x.endTime, title: x.program.title }))
  },
  // BBS(본사·지역국 같은 API, 지역 코드는 body). 지금 프로그램부터 오늘 끝까지, 끝 시각 있음. 끝 23:59는 24:00
  bbs: {
    dayStart: 0,
    parse: (text) => (json(text).Data ?? []).map((x) => ({ time: x.StartTime, end: x.EndTime === "23:59" ? "24:00" : x.EndTime, title: x.ProgramName }))
  },
  // YTN 라디오. 날짜별, 00:00~24:00, 시작 시각만. 그 주(일요일)까지만 있다
  ytn: {
    dayStart: 0,
    parse: (html) => [...html.matchAll(/<div class="time">\s*(\d{2}:\d{2})\s*-\s*<\/div>\s*<div class="name">([\s\S]*?)<\/div>/g)].map(([, time, name]) => ({ time, title: name.replace(/<[^>]+>/g, "") }))
  },
  // iFM 경인방송. 날짜별, 00:00~24:00, 시작 시각만. 부 표시는 둘째 줄이라 읽지 않는다
  ifm: {
    dayStart: 0,
    parse: (html) => [...html.matchAll(/<td class="first time">\s*(\d{2}:\d{2})\s*<\/td>[\s\S]*?<td class="first ft_01"[^>]*>\s*<div[^>]*>([\s\S]*?)<\/div>/g)].map(([, time, name]) => ({ time, title: name.replace(/<[^>]+>/g, "") }))
  },
  // OBS 라디오. 날짜별, 00:00~24:00, 시작 시각만. 지금 줄은 class 앞에 'bg'가 붙는다
  obs: {
    dayStart: 0,
    parse: (html) => [...html.matchAll(/<td class="[^"]*\btime">\s*(\d{2}:\d{2})\s*<\/td>[\s\S]*?<td class="[^"]*\bft_01"[^>]*>\s*<div[^>]*>([\s\S]*?)<\/div>/g)].map(([, time, name]) => ({ time, title: name.replace(/<[^>]+>/g, "") }))
  },
  // TBS FM·eFM 첫 화면. 지금 프로그램부터 오늘 끝까지, 끝 시각·진행자('진행 - 유정현', 'MC - EQ Hwang') 있음. 끝 23:59는 24:00
  tbs: {
    dayStart: 0,
    parse: (html) => [...html.matchAll(/<div class="nextPro">([\s\S]*?)<\/div>/g)].flatMap(([, box]) => {
      const time = box.match(/(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})\s*<\/p>/);
      const title = box.match(/<p class="title">([^<]*)<\/p>/)?.[1];
      if (!time || !title) return [];
      const host = box.match(/<p class="mc">[^<]*?-\s*([^<]*)<\/p>/)?.[1].trim() || null;
      return [{ time: time[1], end: time[2] === "23:59" ? "24:00" : time[2], title, host }];
    })
  },
  // KFN 라디오(국방FM). 날짜별 JSON(POST), 00:00~24:00, 끝 시각·진행자 있음. 시각은 'HHMM'
  kfn: {
    dayStart: 0,
    parse: (text) => json(text).map.resultList.map((x) => ({
      time: hhmm(x.program_time),
      end: hhmm(x.program_end_time),
      title: x.program_title,
      host: x.movie_actor?.trim() || null
    }))
  },
  // 국악방송. 날짜별, 00:00~24:00, 끝 시각 있음. 한 표에 세 채널: channel = main(전국) | gj(광주) | dj(대전)
  // 공통 칸(col-all)은 세 채널 모두, 지역 칸(col-region)은 지역 표시(tag-gj·tag-dj)가 있는 채널만. 표시가 없는 지역은 모른다고 본다
  gugak: {
    dayStart: 0,
    parse: (html, { channel }) => [...html.matchAll(/<span class="t-range">(\d{2}:\d{2}) ~ (\d{2}:\d{2})<\/span>([\s\S]*?)<\/tr>/g)].flatMap(([, time, end, row]) => {
      const all = row.match(/class="col-all"[\s\S]*?<a [^>]*>([^<]*)<\/a>/)?.[1];
      const own = channel === "main" ? row.match(/class="col-main"[\s\S]*?<a [^>]*>([^<]*)<\/a>/)?.[1] : row.match(new RegExp(`class="sch-tag tag-${channel}">[^<]*</span><a [^>]*>([^<]*)</a>`))?.[1];
      const title = all ?? own;
      return title ? [{ time, end, title }] : [];
    })
  },
  // Arirang Radio. 날짜별 JSON(사이트 중계 주소로 POST), 00:00~24:00. 끝 시각은 시작 + broadRun(분)
  arirang: {
    dayStart: 0,
    parse: (text) => json(text).responseBody.dsSchWeek.map((x) => {
      const start = toMin(hhmm(x.broadHm));
      return { time: toHhmm(start), end: toHhmm(start + Number(x.broadRun)), title: x.displayNm };
    })
  },
  // 부산영어방송. 요일 묶음(mon·tue-thu·fri·sat·sun) 고정표, 00:00~24:00, 시작 시각·진행자. 제목 앞 '[ L ]'(자체)·'[ A ]'(아리랑 중계)는 뗀다
  befm: {
    dayStart: 0,
    parse: (html, { kst }) => {
      const id = ["sun", "mon", "tue-thu", "tue-thu", "tue-thu", "fri", "sat"][kst.getUTCDay()];
      const box = html.split(`id="${id}"`)[1]?.split("schedule_con_box")[0] ?? "";
      return [...box.matchAll(/<th scope="row"><span>[^<]*<\/span>(\d{2}:\d{2})<\/th>\s*<td>([\s\S]*?)<\/td>\s*<td>([^<]*)<\/td>/g)].map(([, time, name, host]) => ({ time, title: name.replace(/<[^>]+>/g, "").replace(/^\s*\[ [A-Z] \]/, ""), host: host.trim() || null }));
    }
  },
  // 글로벌광주방송. 요일별 고정표, 00:00~24:00, 끝 시각 있음
  ggn: {
    dayStart: 0,
    parse: (html) => [...html.matchAll(/<th scope="row">\s*(\d{2}:\d{2}) ~ (\d{2}:\d{2})\s*<\/th>\s*<td>([\s\S]*?)<\/td>/g)].map(([, time, end, name]) => ({ time, end, title: name.replace(/<[^>]+>/g, "") }))
  },
  // 공동체라디오 웹플레이어 씨알(cradio.kr). 요일별 고정표('월요일'), 05:00~29:00, 끝 시각 있음, 시각은 '6:50'처럼 온다.
  cradio: {
    dayStart: 5 * 60,
    parse: (text, { kst }) => {
      const day = `${"일월화수목금토"[kst.getUTCDay()]}요일`;
      const pad = (t) => t.padStart(5, "0");
      return json(text).schedule.filter((x) => x.day === day).map((x) => ({ time: pad(x.startTime), end: pad(x.endTime), title: x.programName }));
    }
  },
  // TBC. 날짜별, 05:00~28:00
  tbc: {
    dayStart: 5 * 60,
    parse: (html) => [...html.matchAll(/<td scope="col" class="[^"]*">(\d{2}:\d{2})<\/td><td scope="col"[^>]*>([^<]*)/g)].map(([, time, title]) => ({ time, title }))
  }
};
var toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
var toHhmm = (min) => {
  const m = (min % DAY_MIN + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
function buildPrograms(items, dayStart) {
  const sorted = items.map(({ time, end, title, host = null }) => {
    let start = toMin(time);
    if (start < dayStart) start += DAY_MIN;
    let last = end ? toMin(end) : null;
    while (last !== null && last <= start) last += DAY_MIN;
    return { start, last, title: cleanTitle(title), host };
  }).filter((p) => p.title).sort((a, b) => a.start - b.start).filter((p, i, list) => i === 0 || p.start !== list[i - 1].start);
  sorted.forEach((p, i) => {
    const next = sorted[i + 1]?.start;
    p.end = Math.min(next ?? dayStart + DAY_MIN, p.last ?? next ?? p.start + LAST_MAX_MIN);
  });
  const merged = [];
  for (const { last, ...p } of sorted.filter((p2) => !OFF_AIR.test(p2.title))) {
    const prev = merged.at(-1);
    if (prev && prev.end === p.start && (p.end - p.start <= SHORT_MIN || p.title === prev.title)) {
      prev.end = p.end;
    } else if (prev && prev.end === p.start && prev.end - prev.start <= SHORT_MIN && merged.length === 1) {
      merged[0] = { ...p, start: prev.start };
    } else {
      merged.push(p);
    }
  }
  return merged;
}
function kstSlot(now, dayStart) {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1e3);
  let min = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  if (min < dayStart) {
    kst.setUTCDate(kst.getUTCDate() - 1);
    min += DAY_MIN;
  }
  return { kst, date: kst.toISOString().slice(0, 10), min };
}
var fill = (template, { kst, date }) => template.replace("{date}", date).replace("{ymd}", date.replaceAll("-", "")).replace("{y}", kst.getUTCFullYear()).replace("{m}", kst.getUTCMonth() + 1).replace("{d}", kst.getUTCDate()).replace("{weekday}", kst.getUTCDay() || 7);
var toResult = (p) => p ? { title: p.title, host: p.host, start: toHhmm(p.start), end: toHhmm(p.end) } : null;
var findAt = (programs, min) => programs.find(({ start, end }) => start <= min && min < end);
function programAt(items, dayStart, hhmm2) {
  let min = toMin(hhmm2);
  if (min < dayStart) min += DAY_MIN;
  return toResult(findAt(buildPrograms(items, dayStart), min));
}
var scheduleCache = new TtlCache(60 * 60 * 1e3);
var EMPTY_CACHE_MS = 10 * 60 * 1e3;
async function scheduleProgram(format, urlTemplate, { body, channel, now = /* @__PURE__ */ new Date() } = {}) {
  const { parse, dayStart } = FORMATS[format];
  const slot = kstSlot(now, dayStart);
  const url = fill(urlTemplate, slot);
  const json2 = body && fill(body, slot);
  const key = [url, json2, channel, slot.date].join("|");
  let programs = scheduleCache.get(key);
  if (!programs) {
    const text = json2 ? await fetchText(url, { "content-type": "application/json" }, "POST", json2) : await fetchText(url);
    programs = buildPrograms(parse(text, { ...slot, channel }), dayStart);
    scheduleCache.set(key, programs, programs.length ? void 0 : EMPTY_CACHE_MS);
  }
  return toResult(findAt(programs, slot.min));
}

// nowplaying.js
var responseCache = /* @__PURE__ */ new Map();
async function cached(url, ttlMs, parse) {
  if (!responseCache.has(ttlMs)) responseCache.set(ttlMs, new TtlCache(ttlMs));
  const cache = responseCache.get(ttlMs);
  const hit = cache.get(url);
  if (hit) return hit;
  const value = parse(await fetchText(url));
  cache.set(url, value);
  return value;
}
var cachedJson = (url, ttlMs) => cached(url, ttlMs, (text) => JSON.parse(text.trim().replace(/^[\w$]+\(([\s\S]*)\);?$/, "$1")));
var toHhmm2 = (t) => t ? `${t.slice(0, 2)}:${t.slice(2, 4)}` : null;
var DAY_SEC = 24 * 60 * 60;
var mod = (n) => (n % DAY_SEC + DAY_SEC) % DAY_SEC;
function toSec(hhmm2) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm2 ?? "");
  return m ? (Number(m[1]) * 60 + Number(m[2])) * 60 : null;
}
function secondsLeft({ start, end }, now = /* @__PURE__ */ new Date()) {
  const e = toSec(end);
  if (e === null) return null;
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1e3);
  const nowSec = kst.getUTCHours() * 3600 + kst.getUTCMinutes() * 60 + kst.getUTCSeconds();
  const s = toSec(start);
  if (s === null) {
    const left = mod(e - nowSec);
    return left > DAY_SEC / 2 ? 0 : left;
  }
  const length = mod(e - s);
  if (length === 0) return null;
  const elapsed = mod(nowSec - s);
  return elapsed >= length ? 0 : length - elapsed;
}
var PROVIDERS = {
  // KBS: 채널 코드와 지역국 코드(본사 00)로 지금 프로그램을 준다.
  async kbs({ code, local }) {
    const json2 = await cachedJson(
      `https://static.api.kbs.co.kr/mediafactory/v1/schedule/onair_now?rtype=json&local_station_code=${local}&channel_code=${code}`,
      6e4
    );
    const p = json2?.[0]?.schedules?.[0];
    if (!p?.program_title) return {};
    return {
      program: {
        title: p.program_title,
        host: p.program_actor || null,
        start: toHhmm2(p.service_start_time),
        end: toHhmm2(p.service_end_time)
      }
    };
  },
  // MBC 본사: 주간 편성표(요일·시각)에서 프로그램을 찾는다.
  // channel = STFM | FM4U | CHAM
  async mbc({ channel }) {
    const schedule = await cachedJson("https://miniapi.imbc.com/Schedule/schedulelist", 60 * 6e4);
    const { day, hhmm: hhmm2 } = kstParts();
    const now = hhmm2.replace(":", "");
    const p = schedule.find((item) => {
      if (item.Channel !== channel || item.LiveDays !== day) return false;
      const end = item.EndTime <= item.StartTime ? "2400" : item.EndTime;
      return item.StartTime <= now && now < end;
    });
    return { program: p && { title: p.ProgramTitle?.trim(), host: null, start: toHhmm2(p.StartTime), end: toHhmm2(p.EndTime) } };
  },
  // 홈페이지·앱의 편성표. format·url·body·channel은 schedule.js 참고
  async schedule({ format, url, body, channel }) {
    const program = await scheduleProgram(format, url, { body, channel });
    return program ? { program } : {};
  },
  // MBC 보이는 라디오: 지금 영상이 나가는 프로그램
  async mbcBora() {
    const now = await mbcCurrentBora();
    if (!now) return {};
    return { program: { title: `${now.title?.trim()} (${now.channelName})`, host: null, start: now.start, end: now.end } };
  },
  // SBS: 온에어 API의 지금 프로그램. channel = S07(파워) | S08(러브) | S19(고릴라M)
  // guest_name은 그날 출연자라 진행자로 쓰지 않는다.
  async sbs({ channel }) {
    const json2 = await cachedJson(
      `https://apis.sbs.co.kr/play-api/1.0/onair/channel/${channel}?v_type=2&platform=pcweb&protocol=hls&ssl=Y`,
      6e4
    );
    const info = json2?.onair?.info;
    if (!info?.title) return {};
    return {
      program: {
        title: info.title,
        host: null,
        start: info.starttime || null,
        end: info.endtime || null
      }
    };
  },
  // TBN: 실시간 듣기 페이지에 나오는 지금 프로그램. area = TBN 지역 코드(area_code)
  // 'MC : 황순유 │ 방송시간 : 09:00 ~ 10:55'. 진행자가 없으면 'MC : ' 뒤가 비어 있다.
  async tbn({ area }) {
    const program = await cached(`https://www.tbn.or.kr/onair/tbnlive.tbn?area_code=${area}`, 6e4, (html) => {
      const title = html.match(/<b id="forumName">([^<]*)<\/b>/)?.[1].trim();
      const info = html.match(/<span id="mcInfo"[^>]*>([^<]*)<\/span>/)?.[1] ?? "";
      const time = info.match(/(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})/);
      if (!title || !time) return null;
      const hhmm2 = (h, m) => `${String(h % 24).padStart(2, "0")}:${m}`;
      return {
        title,
        host: info.match(/MC :([^│]*)/)?.[1].trim() || null,
        start: hhmm2(Number(time[1]), time[2]),
        end: hhmm2(Number(time[3]), time[4])
      };
    });
    return program ? { program } : {};
  },
  // FEBC: 실시간 듣기 플레이어가 부르는 지금 프로그램 API. channel = 플레이어의 channelId
  // mcName은 진행자, 설교 시간에는 '새문안교회 이상학 담임목사'처럼 설교자다.
  async febc({ channel }) {
    const p = await cachedJson(`https://seoul.febc.net/api/stream/current?channelId=${channel}`, 6e4);
    if (!p?.title) return {};
    return { program: { title: p.title.trim(), host: p.mcName?.trim() || null, start: p.startTime || null, end: p.endTime || null } };
  },
  // CBS: 하루치 편성표(보이는 라디오와 같은 것)에서 지금 프로그램을 찾는다. channel = fm | musicfm | joy4u
  async cbs({ channel }) {
    const items = ((await cbsTodaySchedule())[channel] ?? []).map((p) => ({
      time: p.startTime,
      end: p.endTime === "23:59" ? "24:00" : p.endTime,
      // 하루의 끝을 23:59로 적는다.
      title: p.program?.name ?? p.name,
      host: p.mc || null
    }));
    const program = programAt(items, 0, kstParts().hhmm);
    return program ? { program } : {};
  }
};
async function getNowPlaying(meta) {
  const provider = PROVIDERS[meta?.provider];
  if (!provider) return { program: null };
  const { program = null } = await provider({ ...meta });
  return {
    program: program && {
      ...program,
      host: program.host && program.title?.includes(program.host) ? null : program.host,
      // 제목에 이미 있으면 뺀다
      secondsLeft: secondsLeft(program)
    }
  };
}

// meta.js
var META = { "kbs-1radio": { "provider": "kbs", "code": "21", "local": "00" }, "kbs-2radio": { "provider": "kbs", "code": "22", "local": "00" }, "kbs-3radio": { "provider": "kbs", "code": "23", "local": "00" }, "kbs-1fm": { "provider": "kbs", "code": "24", "local": "00" }, "kbs-2fm": { "provider": "kbs", "code": "25", "local": "00" }, "kbs-hanminjok": { "provider": "kbs", "code": "26", "local": "00" }, "kbs-world-multi": { "provider": "kbs", "code": "wink11", "local": "00" }, "kbs-world-english": { "provider": "kbs", "code": "I92", "local": "00" }, "kbs-1radio-busan": { "provider": "kbs", "code": "21", "local": "10" }, "kbs-2radio-busan": { "provider": "kbs", "code": "22", "local": "10" }, "kbs-1fm-busan": { "provider": "kbs", "code": "24", "local": "10" }, "kbs-1radio-ulsan": { "provider": "kbs", "code": "21", "local": "11" }, "kbs-1radio-changwon": { "provider": "kbs", "code": "21", "local": "20" }, "kbs-2radio-changwon": { "provider": "kbs", "code": "22", "local": "20" }, "kbs-1fm-changwon": { "provider": "kbs", "code": "24", "local": "20" }, "kbs-1radio-jinju": { "provider": "kbs", "code": "21", "local": "21" }, "kbs-1radio-daegu": { "provider": "kbs", "code": "21", "local": "30" }, "kbs-2radio-daegu": { "provider": "kbs", "code": "22", "local": "30" }, "kbs-1fm-daegu": { "provider": "kbs", "code": "24", "local": "30" }, "kbs-1radio-andong": { "provider": "kbs", "code": "21", "local": "31" }, "kbs-1radio-pohang": { "provider": "kbs", "code": "21", "local": "32" }, "kbs-1radio-gwangju": { "provider": "kbs", "code": "21", "local": "40" }, "kbs-2radio-gwangju": { "provider": "kbs", "code": "22", "local": "40" }, "kbs-1fm-gwangju": { "provider": "kbs", "code": "24", "local": "40" }, "kbs-1radio-mokpo": { "provider": "kbs", "code": "21", "local": "41" }, "kbs-1fm-mokpo": { "provider": "kbs", "code": "24", "local": "41" }, "kbs-1radio-suncheon": { "provider": "kbs", "code": "21", "local": "43" }, "kbs-1radio-jeonju": { "provider": "kbs", "code": "21", "local": "50" }, "kbs-2radio-jeonju": { "provider": "kbs", "code": "22", "local": "50" }, "kbs-1fm-jeonju": { "provider": "kbs", "code": "24", "local": "50" }, "kbs-1radio-daejeon": { "provider": "kbs", "code": "21", "local": "60" }, "kbs-2radio-daejeon": { "provider": "kbs", "code": "22", "local": "60" }, "kbs-1fm-daejeon": { "provider": "kbs", "code": "24", "local": "60" }, "kbs-1radio-cheongju": { "provider": "kbs", "code": "21", "local": "70" }, "kbs-2radio-cheongju": { "provider": "kbs", "code": "22", "local": "70" }, "kbs-1fm-cheongju": { "provider": "kbs", "code": "24", "local": "70" }, "kbs-1radio-chungju": { "provider": "kbs", "code": "21", "local": "71" }, "kbs-1fm-chungju": { "provider": "kbs", "code": "24", "local": "71" }, "kbs-1radio-chuncheon": { "provider": "kbs", "code": "21", "local": "80" }, "kbs-2radio-chuncheon": { "provider": "kbs", "code": "22", "local": "80" }, "kbs-1fm-chuncheon": { "provider": "kbs", "code": "24", "local": "80" }, "kbs-1radio-gangneung": { "provider": "kbs", "code": "21", "local": "81" }, "kbs-1fm-gangneung": { "provider": "kbs", "code": "24", "local": "81" }, "kbs-1radio-wonju": { "provider": "kbs", "code": "21", "local": "82" }, "kbs-1fm-wonju": { "provider": "kbs", "code": "24", "local": "82" }, "kbs-1radio-jeju": { "provider": "kbs", "code": "21", "local": "90" }, "kbs-2radio-jeju": { "provider": "kbs", "code": "22", "local": "90" }, "kbs-1fm-jeju": { "provider": "kbs", "code": "24", "local": "90" }, "mbc-sfm": { "provider": "mbc", "channel": "STFM" }, "mbc-fm4u": { "provider": "mbc", "channel": "FM4U" }, "mbc-chm": { "provider": "mbc", "channel": "CHAM" }, "mbc-sfm-pohang": { "provider": "schedule", "format": "pohang", "url": "https://www.phmbc.co.kr/www/support/scheduler/scheduler_fm?date={date}" }, "mbc-fm4u-pohang": { "provider": "schedule", "format": "pohang", "url": "https://www.phmbc.co.kr/www/support/scheduler/scheduler_fm4u?date={date}" }, "mbc-sfm-gwangju": { "provider": "schedule", "format": "cms", "url": "https://kjmbc.co.kr/Timetable/FM/{date}" }, "mbc-fm4u-gwangju": { "provider": "schedule", "format": "cms", "url": "https://kjmbc.co.kr/Timetable/FM4U/{date}" }, "mbc-sfm-mokpo": { "provider": "schedule", "format": "cms", "url": "https://www.mpmbc.co.kr/FirstFM/FM/{date}" }, "mbc-fm4u-mokpo": { "provider": "schedule", "format": "cms", "url": "https://www.mpmbc.co.kr/2ndFM/FM4U/{date}" }, "mbc-sfm-yeosu": { "provider": "schedule", "format": "cms", "url": "https://ysmbc.co.kr/FMTimetable/FM/{date}" }, "mbc-fm4u-yeosu": { "provider": "schedule", "format": "cms", "url": "https://ysmbc.co.kr/FM4UTimetable/FM4U/{date}" }, "mbc-sfm-daejeon": { "provider": "schedule", "format": "cms", "url": "https://tjmbc.co.kr/StandardFM/FM/{date}" }, "mbc-fm4u-daejeon": { "provider": "schedule", "format": "cms", "url": "https://tjmbc.co.kr/StandardFM/FM4U/{date}" }, "mbc-sfm-chuncheon": { "provider": "schedule", "format": "chuncheon", "url": "https://chmbc.co.kr/guide2/channel/radio2/date/{date}" }, "mbc-fm4u-chuncheon": { "provider": "schedule", "format": "chuncheon", "url": "https://chmbc.co.kr/guide2/channel/radio/date/{date}" }, "mbc-sfm-gangneung": { "provider": "schedule", "format": "gangneung", "url": "https://www.mbceg.co.kr/schedule/cp_depart?g=am&d={weekday}&a=g" }, "mbc-fm4u-gangneung": { "provider": "schedule", "format": "gangneung", "url": "https://www.mbceg.co.kr/schedule/cp_depart?g=fm&d={weekday}&a=g" }, "mbc-sfm-jeju": { "provider": "schedule", "format": "cms", "url": "https://jejumbc.com/FMTimetable/FM/{date}" }, "mbc-fm4u-jeju": { "provider": "schedule", "format": "cms", "url": "https://jejumbc.com/FMTimetable/FM4U/{date}" }, "sbs-powerfm": { "provider": "sbs", "channel": "S07" }, "sbs-lovefm": { "provider": "sbs", "channel": "S08" }, "sbs-gorealra": { "provider": "sbs", "channel": "S19" }, "knn-powerfm": { "provider": "schedule", "format": "bis", "url": "http://bis.knn.co.kr/out/BpSchDayListActionM.do?apiYn=Y&searchConChId=00002&searchConSchDt={ymd}" }, "knn-lovefm": { "provider": "schedule", "format": "bis", "url": "http://bis.knn.co.kr/out/BpSchDayListActionM.do?apiYn=Y&searchConChId=00004&searchConSchDt={ymd}" }, "ubc-greenfm": { "provider": "schedule", "format": "ubc", "url": "https://www.ubc.co.kr/api/broadcast/schedule/?type=RADIO&date={ymd}" }, "tbc-dreamfm": { "provider": "schedule", "format": "tbc", "url": "https://www.tbc.co.kr/schedule/?mid=7_181&sYear={y}&sMonth={m}&sDate={d}" }, "kbc-myfm": { "provider": "schedule", "format": "kbc", "url": "https://www.ikbc.co.kr/schedule/fm?date={ymd}" }, "tjb-powerfm": { "provider": "schedule", "format": "tjb", "url": "https://www.tjb.co.kr/sub0502" }, "cjb-joyfm": { "provider": "schedule", "format": "cjb", "url": "https://www.cjb.co.kr/base/php/onair_ajax.php?mod=radio&moveDate={date}" }, "jibs-newpowerfm": { "provider": "schedule", "format": "jibs", "url": "https://media.jibs.co.kr/api/v1/live/schedule?work_date={date}&lch_id=2" }, "ebs-fm": { "provider": "schedule", "format": "ebs", "url": "https://5dang.ebs.co.kr/onair/scheduleNew.json?channelCodeString=RADIO&mode=newlist" }, "ebs-bandi": { "provider": "schedule", "format": "ebs", "url": "https://5dang.ebs.co.kr/onair/scheduleNew.json?channelCodeString=IRADIO&mode=newlist" }, "cbs-sfm": { "provider": "cbs", "channel": "fm" }, "cbs-mfm": { "provider": "cbs", "channel": "musicfm" }, "cbs-joy4u": { "provider": "cbs", "channel": "joy4u" }, "cbs-sfm-busan": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=2&ch=1&fetchDate={date}" }, "cbs-mfm-busan": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=2&ch=0&fetchDate={date}" }, "cbs-sfm-ulsan": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=13&ch=1&fetchDate={date}" }, "cbs-sfm-gyeongnam": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=9&ch=1&fetchDate={date}" }, "cbs-sfm-daegu": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=1&ch=1&fetchDate={date}" }, "cbs-mfm-daegu": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=1&ch=0&fetchDate={date}" }, "cbs-sfm-pohang": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=8&ch=1&fetchDate={date}" }, "cbs-sfm-gwangju": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=3&ch=1&fetchDate={date}" }, "cbs-mfm-gwangju": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=3&ch=0&fetchDate={date}" }, "cbs-sfm-jeonnam": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=12&ch=1&fetchDate={date}" }, "cbs-sfm-jeonbuk": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=4&ch=1&fetchDate={date}" }, "cbs-sfm-daejeon": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=7&ch=1&fetchDate={date}" }, "cbs-sfm-cheongju": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=5&ch=1&fetchDate={date}" }, "cbs-sfm-chuncheon": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=6&ch=1&fetchDate={date}" }, "cbs-sfm-youngdong": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=11&ch=1&fetchDate={date}" }, "cbs-sfm-jeju": { "provider": "schedule", "format": "cbsApp", "url": "https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=10&ch=1&fetchDate={date}" }, "tbn-gyeongin": { "provider": "tbn", "area": 6 }, "tbn-busan": { "provider": "tbn", "area": 2 }, "tbn-ulsan": { "provider": "tbn", "area": 9 }, "tbn-gyeongnam": { "provider": "tbn", "area": 10 }, "tbn-daegu": { "provider": "tbn", "area": 4 }, "tbn-kyungbuk": { "provider": "tbn", "area": 11 }, "tbn-gwangju": { "provider": "tbn", "area": 3 }, "tbn-jeonbuk": { "provider": "tbn", "area": 8 }, "tbn-daejeon": { "provider": "tbn", "area": 5 }, "tbn-chungnam": { "provider": "tbn", "area": 14 }, "tbn-chungbuk": { "provider": "tbn", "area": 13 }, "tbn-gangwon": { "provider": "tbn", "area": 7 }, "tbn-jeju": { "provider": "tbn", "area": 12 }, "ytn": { "provider": "schedule", "format": "ytn", "url": "https://radio.ytn.co.kr/schedule/daily.php?ymd={ymd}" }, "tbs-fm": { "provider": "schedule", "format": "tbs", "url": "http://tbs.seoul.kr/fm/index.do" }, "obs": { "provider": "schedule", "format": "obs", "url": "https://www.obs.co.kr/schedule/?type=radio&year={y}&month={m}&day={d}" }, "ifm": { "provider": "schedule", "format": "ifm", "url": "https://www.ifm.kr/schedule?date={date}" }, "kookbang": { "provider": "schedule", "format": "kfn", "url": "https://radio.dema.mil.kr/web/api/v1/media/radio/fmTimeTableListAjax.do", "body": '{"program_date":"{ymd}"}' }, "kugak": { "provider": "schedule", "format": "gugak", "url": "https://www.igbf.kr/gugak_web/?sub_num=786&otherDay={ymd}", "channel": "main" }, "kugak-gwangju": { "provider": "schedule", "format": "gugak", "url": "https://www.igbf.kr/gugak_web/?sub_num=786&otherDay={ymd}", "channel": "gj" }, "kugak-daejeon": { "provider": "schedule", "format": "gugak", "url": "https://www.igbf.kr/gugak_web/?sub_num=786&otherDay={ymd}", "channel": "dj" }, "mapofm": { "provider": "schedule", "format": "cradio", "url": "https://cradio.kr/api/schedule/mapofm.json" }, "febc-seoul": { "provider": "febc", "channel": 175 }, "febc-busan": { "provider": "febc", "channel": 1219 }, "febc-ulsan": { "provider": "febc", "channel": 1247 }, "febc-changwon": { "provider": "febc", "channel": 1240 }, "febc-daegu": { "provider": "febc", "channel": 1251 }, "febc-pohang": { "provider": "febc", "channel": 1244 }, "febc-gwangju": { "provider": "febc", "channel": 1254 }, "febc-mokpo": { "provider": "febc", "channel": 1227 }, "febc-jeonnam": { "provider": "febc", "channel": 1257 }, "febc-jeonbuk": { "provider": "febc", "channel": 1260 }, "febc-daejeon": { "provider": "febc", "channel": 1216 }, "febc-gangwon": { "provider": "febc", "channel": 1223 }, "febc-jeju": { "provider": "febc", "channel": 1236 }, "bbs-seoul": { "provider": "schedule", "format": "bbs", "url": "https://www.bbs.or.kr/HOME2/controls/", "body": '{"ACT":"SCHEDULE_CUR_NEW","CODE":"WWW","GUBUN":"RADIO"}' }, "bbs-busan": { "provider": "schedule", "format": "bbs", "url": "https://www.bbs.or.kr/HOME2/controls/", "body": '{"ACT":"SCHEDULE_CUR_NEW","CODE":"BUSAN","GUBUN":"RADIO"}' }, "bbs-daegu": { "provider": "schedule", "format": "bbs", "url": "https://www.bbs.or.kr/HOME2/controls/", "body": '{"ACT":"SCHEDULE_CUR_NEW","CODE":"DAEGU","GUBUN":"RADIO"}' }, "bbs-gwangju": { "provider": "schedule", "format": "bbs", "url": "https://www.bbs.or.kr/HOME2/controls/", "body": '{"ACT":"SCHEDULE_CUR_NEW","CODE":"KWANGJU","GUBUN":"RADIO"}' }, "bbs-jeju": { "provider": "schedule", "format": "bbs", "url": "https://www.bbs.or.kr/HOME2/controls/", "body": '{"ACT":"SCHEDULE_CUR_NEW","CODE":"JEJU","GUBUN":"RADIO"}' }, "cpbc-seoul": { "provider": "schedule", "format": "cpbc", "url": "https://apis.cpbc.co.kr/radio-api/schedule/01/{ymd}" }, "cpbc-busan": { "provider": "schedule", "format": "cpbc", "url": "https://apis.cpbc.co.kr/radio-api/schedule/05/{ymd}" }, "cpbc-daegu": { "provider": "schedule", "format": "cpbc", "url": "https://apis.cpbc.co.kr/radio-api/schedule/03/{ymd}" }, "cpbc-gwangju": { "provider": "schedule", "format": "cpbc", "url": "https://apis.cpbc.co.kr/radio-api/schedule/04/{ymd}" }, "wbs-seoul": { "provider": "schedule", "format": "wbs", "url": "https://wbsi.kr/onair_radio.php?r=%EC%84%9C%EC%9A%B8" }, "wbs-busan": { "provider": "schedule", "format": "wbs", "url": "https://wbsi.kr/onair_radio.php?r=%EB%B6%80%EC%82%B0" }, "wbs-daegu": { "provider": "schedule", "format": "wbs", "url": "https://wbsi.kr/onair_radio.php?r=%EB%8C%80%EA%B5%AC" }, "wbs-gwangju": { "provider": "schedule", "format": "wbs", "url": "https://wbsi.kr/onair_radio.php?r=%EA%B4%91%EC%A3%BC" }, "wbs-jeonbuk": { "provider": "schedule", "format": "wbs", "url": "https://wbsi.kr/onair_radio.php?r=%EC%A0%84%EB%B6%81" }, "tbs-efm": { "provider": "schedule", "format": "tbs", "url": "http://tbs.seoul.kr/eFm/index.do" }, "arirang": { "provider": "schedule", "format": "arirang", "url": "https://www.arirang.com/v1.0/open/external/proxy", "body": '{"address":"https://script.arirang.com/api/v1/bis/listScheduleV3.do","method":"POST","headers":{},"body":{"data":{"dmParam":{"chanId":"CH_R","broadYmd":"{ymd}","planNo":"1"}}}}' }, "befm": { "provider": "schedule", "format": "befm", "url": "https://www.befm.or.kr/sub/template.php?midx=37&lang=ko" }, "ggn": { "provider": "schedule", "format": "ggn", "url": "https://www.ggn.or.kr/sub/content.do?cno=14&menuNo=94&day={weekday}" } };
export {
  META,
  getNowPlaying
};
