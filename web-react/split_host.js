// host.js를 기능별 파일로 나눔 (실행 결과는 그대로):
//  - 함수(function 선언, 최상위 화살표 함수 const → function 선언으로 바꿈: 끌어올려지니 어느 파일에 둬도 같음)는 기능별 파일로
//  - 그 밖의 최상위 문장(상태·상수·이벤트 등록·즉시 실행)은 원래 순서 그대로 core.js에
// 빌드 때 core.js + 기능 파일들을 한 스크립트로 이어 붙임 → 같은 전역 범위, 같은 실행 순서
// 사용: node split_host.js host.js outDir
const fs = require('fs'), path = require('path');
const recast = require('recast'), babel = require('@babel/parser');
const b = recast.types.builders;
const [, , inp, outDir] = process.argv;
const code = fs.readFileSync(inp, 'utf8');
const parse = src => recast.parse(src, { parser: { parse: s => babel.parse(s, { sourceType: 'script', allowReturnOutsideFunction: true, tokens: true }) } });
const ast = parse(code);

// 최상위 화살표/함수식 const 하나짜리 → function 선언
function toFnDecl(s) {
  if (s.type !== 'VariableDeclaration' || s.kind !== 'const' || s.declarations.length !== 1) return null;
  const d = s.declarations[0]; if (d.id.type !== 'Identifier' || !d.init) return null;
  const f = d.init;
  if (f.type === 'ArrowFunctionExpression') {
    if (usesThisOrArgs(f.body)) return null;   // this·arguments 쓰면 그대로 둠
    const body = f.body.type === 'BlockStatement' ? f.body : b.blockStatement([b.returnStatement(f.body)]);
    const fn = b.functionDeclaration(b.identifier(d.id.name), f.params, body, false, false);
    fn.async = !!f.async; fn.comments = s.comments; return fn;
  }
  if (f.type === 'FunctionExpression' && !f.id) { const fn = b.functionDeclaration(b.identifier(d.id.name), f.params, f.body, !!f.generator, false); fn.async = !!f.async; fn.comments = s.comments; return fn; }
  return null;
}
function usesThisOrArgs(node) {
  let hit = false;
  recast.visit(node, {
    visitThisExpression() { hit = true; return false; },
    visitIdentifier(p) { if (p.node.name === 'arguments') hit = true; this.traverse(p); },
    visitFunctionExpression() { return false; }, visitFunctionDeclaration() { return false; },   // 안쪽 일반 함수의 this는 상관없음
  });
  return hit;
}

// 기능 분류 (이름 기준, 순서대로 먼저 맞는 것)
const GROUPS = [
  ['push', /push|noti|badge|alarm|sound/i],
  ['boot', /^boot|afterAuth|bootFail|withTimeout|isNetErr|screen|SCR|onb|login|logout|signOut|phone|sms|otp|relog|createFamily|pickContact|setupDone/i],
  ['chat', /chat|msg|Msg|room|Room|inbox|Inbox|^dm|bubble|reply|sticker|poll|Poll|^ov|unread|reads?\b|typing|jump|older|Older|voice/],
  ['story', /stor(y|ies)|^sv[A-Z]/i],
  ['feed', /post|Post|feed[A-Z]?(?!ing)|album|Album|card|Card|grid|Grid|cmt|Cmt|comment|Comment|like|Like|caption|Caption|gonggu|^gg|^cp[A-Z]|upload|Upload|^up[A-Z]|media|Media|thumb|Thumb|url|Url|sign|Sign|viewer|Viewer|lp[A-Z]|link|Link|vote|Vote|tag|Tag|focus|Focus|slot|Slot/],
  ['today', /today|Today|log[A-Z]|Log\b|growth|Growth|pattern|Pattern|sleep|Sleep|pet|Pet|radio|Radio|^rd|^td|^TD|feedTab|FeedTab|feedStart|feedReset|feedSave|bottle|Bottle|^FT|^FW|diaper|bath|temp(?!late)|^pw|Pw|week|Week/],
  ['calendar', /cal|Cal|^ev[A-Z]|event|Event|todo|Todo|health|Health|^hr|Hr[A-Z]|doc|Doc|vacc|Vacc|holiday|Holiday/],
  ['family', /prof|Prof|member|Member|fam|Fam|nick|Nick|avatar|Avatar|baby|Baby|invite|Invite|space|Space|role|Role|scope|Scope|king|King|giaTemp|block|Block|report|Report|god|God|kin|chon|Chon|side|Side|leader|Leader|visit|Visit|stats?\b|mstat|setting|Setting|pref|Pref/],
  ['ui', /render|Render|modal|Modal|sheet|Sheet|toast|Toast|pane|Pane|tab|Tab|layer|Layer|scroll|Scroll|frame|Frame|env|Env|theme|Theme|boy|Boy|nav|Nav|menu|Menu|confirm|Confirm|back|Back|kb|Kb|keyboard|Keyboard/],
];
const groupOf = name => { for (const [g, re] of GROUPS) if (re.test(name)) return g; return 'util'; };

const core = [], fns = [];
for (const s of ast.program.body) {
  let fn = s.type === 'FunctionDeclaration' ? s : toFnDecl(s);
  if (fn && fn.id) fns.push({ fn, name: fn.id.name, g: groupOf(fn.id.name) }); else core.push(s);
}
// 이름으로 못 정한 것(util): 가장 많이 부르는 기능 쪽으로 (3번 반복)
const names = new Set(fns.map(f => f.name)), byName = new Map(fns.map(f => [f.name, f]));
const calls = new Map(fns.map(f => [f.name, new Set()]));
for (const f of fns) recast.visit(f.fn.body, { visitIdentifier(p) { if (names.has(p.node.name) && p.node.name !== f.name) calls.get(f.name).add(p.node.name); this.traverse(p); } });
const callers = new Map(fns.map(f => [f.name, []]));
for (const [caller, set] of calls) for (const c of set) callers.get(c).push(caller);
const KEEP_UTIL = /^(esc|pad|_k|dkey|parseKey|addDays|addMonths|fmtDate|fmtTime|clock|hm|ago|shortAgo|digits|debounce|fmtMB|fmtDur|b64ToU8|fileToB64|isOnline|toHref|emojiOnly|stkSet|setText|T0)$/;
for (let round = 0; round < 3; round++) for (const f of fns) {
  if (f.g !== 'util' || KEEP_UTIL.test(f.name)) continue;
  const cnt = {}; for (const c of callers.get(f.name)) { const g = byName.get(c).g; if (g !== 'util') cnt[g] = (cnt[g] || 0) + 1; }
  const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; if (best) f.g = best[0];
}
const files = {}; for (const f of fns) (files[f.g] = files[f.g] || []).push(f.fn);
fs.mkdirSync(outDir, { recursive: true });
const print = body => recast.print(b.program(body)).code + '\n';
const HEAD = {
  core: '앱 상태·상수와, 불러올 때 바로 실행되는 문장들 (원래 순서 그대로 — 순서를 바꾸지 마세요)',
  boot: '앱 시작·로그인·가입·시작 실패 화면', chat: '채팅 (받기·동기화·방·읽음·보내기·화면 모델)', story: '스토리', feed: '피드·앨범 (게시물·사진/영상 링크·댓글·좋아요·업로드·공구)',
  today: '오늘(아기의 하루)·수유 탭', calendar: '캘린더 (일정·할 일·건강 기록)', family: '가족·프로필·아기·초대·통계', push: '알림 (푸시·알림함·배지)',
  ui: '화면 틀 (모달·바텀시트·토스트·탭·스크롤 등 React 화면 연결)', util: '공통 도우미 (날짜·문자열·저장소 등)',
};
const order = ['core', 'util', 'ui', 'boot', 'family', 'feed', 'story', 'chat', 'today', 'calendar', 'push'];
const manifest = [];
for (const g of order) {
  const body = g === 'core' ? core : (files[g] || []); if (!body.length) continue;
  const fname = `${String(manifest.length).padStart(2, '0')}-${g}.js`;
  fs.writeFileSync(path.join(outDir, fname), `/* ${HEAD[g]} */\n` + print(body));
  manifest.push({ file: fname, n: body.length });
}
fs.writeFileSync(path.join(outDir, 'ORDER.json'), JSON.stringify(manifest.map(m => m.file), null, 1));
console.log(manifest.map(m => `${m.file}:${m.n}`).join(' '));
