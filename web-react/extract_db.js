// 본체 코드의 서버 요청(sb.from/rpc/storage/auth/channel ...)을 기능별 데이터 모듈의 '이름 붙은 함수'로 옮김.
//  sb.from('post_likes').delete().eq('post_id', id).eq('user_id', uid)
//   → DB.postLikes.deleteByPostIdUserId(id, uid)   (모듈 안: sb().from('post_likes').delete().eq('post_id', a0).eq('user_id', a1))
// 고정값(문자열·숫자·고정 객체)은 모듈 안에, 바뀌는 값만 인자로. 서버로 가는 요청은 글자 하나 다르지 않음.
// 사용: node extract_db.js srcHostDir outDataDir
const fs = require('fs'), path = require('path');
const recast = require('recast'), babel = require('@babel/parser');
const b = recast.types.builders;
const [, , hostDir, outDir] = process.argv;
const parse = s => recast.parse(s, { parser: { parse: x => babel.parse(x, { sourceType: 'script', allowReturnOutsideFunction: true, tokens: true }) } });
const camel = s => String(s).replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase()).replace(/^[A-Z]/, c => c.toLowerCase());
const Cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

// 고정값인지 (모듈 안에 그대로 둬도 되는지)
function isStatic(n) {
  if (!n) return true;
  switch (n.type) {
    case 'StringLiteral': case 'NumericLiteral': case 'BooleanLiteral': case 'NullLiteral': return true;
    case 'TemplateLiteral': return n.expressions.length === 0;
    case 'ArrayExpression': return n.elements.every(isStatic);
    case 'ObjectExpression': return n.properties.every(p => p.type === 'ObjectProperty' && !p.computed && isStatic(p.value));
    case 'UnaryExpression': return isStatic(n.argument);
    default: return false;
  }
}
// sb 로 시작하는 체인을 [{prop, call:true/false, args}] 로 풀기. 아니면 null
function chainOf(node) {
  const segs = [];
  let cur = node;
  while (true) {
    if (cur.type === 'CallExpression' && cur.callee.type === 'MemberExpression' && !cur.callee.computed) {
      segs.unshift({ prop: cur.callee.property.name, call: true, args: cur.arguments }); cur = cur.callee.object;
    } else if (cur.type === 'MemberExpression' && !cur.computed) { segs.unshift({ prop: cur.property.name, call: false }); cur = cur.object; }
    else break;
  }
  if (cur.type !== 'Identifier' || cur.name !== 'sb' || !segs.length) return null;
  return segs;
}
const STOP = new Set(['then', 'catch', 'finally']);
const TABLE_DOMAIN = [
  [/^(posts|post_|gonggu|coupang|link_previews|reports)/, 'feed'], [/^(stor)/, 'story'],
  [/^(messages|message_|msg_|chat_|family_room_out)/, 'chat'], [/^(baby_logs|baby_growth|feeds|babies|radio)/, 'today'],
  [/^(baby_events|health_records|todos|holidays)/, 'calendar'], [/^(members|families|invites|invite_codes|blocks|dev_state|visit_log|identity_log|user_prefs)/, 'family'],
  [/^(push_|notifications|noti)/, 'push'],
];
const RPC_DOMAIN = [
  [/msg|chat|room|read|overview|reaction|dm/i, 'chat'], [/post|gonggu|vote|like|comment|path|report|story/i, 'feed'],
  [/baby|feed|growth|log/i, 'today'], [/event|health|todo|cal/i, 'calendar'], [/push|noti|section|badge/i, 'push'],
  [/admin|god|broadcast/i, 'admin'], [/.*/, 'family'],
];
const domainOf = (ns, key) => {
  if (ns === 'rpc') return RPC_DOMAIN.find(([re]) => re.test(key))[1];
  if (ns === 'storage') return 'media'; if (ns === 'auth') return 'auth'; if (ns === 'realtime') return 'chat'; if (ns === 'edge') return /preview|link/i.test(key) ? 'feed' : 'family';
  return (TABLE_DOMAIN.find(([re]) => re.test(key)) || [0, 'family'])[1];
};
const VERB = new Set(['select', 'insert', 'update', 'delete', 'upsert']);
const FILTER = new Set(['eq', 'neq', 'in', 'lt', 'lte', 'gt', 'gte', 'is', 'like', 'ilike', 'contains', 'not', 'or', 'match', 'filter']);

const methods = new Map();   // ns -> Map(name -> {sig, segs(text), params})
function nameFor(ns, key, segs) {
  if (ns === 'rpc') return camel(key);
  if (ns === 'storage') return camel(segs.filter(s => s.call).map(s => s.prop).slice(1).join('_'));   // from('photos').createSignedUrl → createSignedUrl
  if (ns === 'auth') return camel(segs.slice(1).map(s => s.prop).join('_'));
  if (ns === 'realtime') return camel(segs.map(s => s.prop).join('_'));
  if (ns === 'edge') return camel(key);
  const verb = (segs.find(s => VERB.has(s.prop)) || { prop: 'query' }).prop;
  const cols = segs.filter(s => FILTER.has(s.prop) && s.args && s.args[0] && s.args[0].type === 'StringLiteral').map(s => Cap(camel(s.args[0].value)) + (s.prop === 'eq' ? '' : Cap(s.prop)));
  const extra = segs.filter(s => ['order', 'limit', 'range', 'single', 'maybeSingle'].includes(s.prop)).map(s => s.prop === 'maybeSingle' ? 'One' : s.prop === 'single' ? 'Single' : '');
  return verb + (cols.length ? 'By' + [...new Set(cols)].join('') : '') + [...new Set(extra)].join('');
}

const files = fs.readdirSync(hostDir).filter(f => f.endsWith('.js')).sort();
let total = 0;
for (const f of files) {
  const fp = path.join(hostDir, f), code = fs.readFileSync(fp, 'utf8'), ast = parse(code);
  let n = 0;
  recast.visit(ast, {
    visitCallExpression(p) {
      const node = p.node, segs = chainOf(node);
      // 가장 바깥 체인만 (부모가 같은 체인을 이어가면 거기서 처리; then/catch 앞에서 멈춤)
      const par = p.parent && p.parent.node;
      if (segs && par && par.type === 'MemberExpression' && par.object === node && !STOP.has(par.property.name)) { const gp = p.parent.parent && p.parent.parent.node; if (gp && gp.type === 'CallExpression' && gp.callee === par) { this.traverse(p); return; } }
      if (!segs || !segs[segs.length - 1].call || segs.some(s => STOP.has(s.prop))) { this.traverse(p); return; }
      // 네임스페이스
      let ns, key;
      if (segs[0].prop === 'from' && segs[0].call) { const a = segs[0].args[0]; if (!a || a.type !== 'StringLiteral') { this.traverse(p); return; } ns = camel(a.value); key = a.value; }
      else if (segs[0].prop === 'rpc' && segs[0].call) { const a = segs[0].args[0]; if (!a || a.type !== 'StringLiteral') { this.traverse(p); return; } ns = 'rpc'; key = a.value; }
      else if (segs[0].prop === 'storage') { ns = 'storage'; key = 'storage'; }
      else if (segs[0].prop === 'auth') { ns = 'auth'; key = 'auth'; }
      else if (segs[0].prop === 'functions') { const inv = segs.find(x => x.prop === 'invoke'); const a = inv && inv.args[0]; if (!a || a.type !== 'StringLiteral') { this.traverse(p); return; } ns = 'edge'; key = a.value; }
      else if (segs[0].prop === 'channel' || segs[0].prop === 'removeChannel' || segs[0].prop === 'getChannels') { ns = 'realtime'; key = 'realtime'; }
      else { this.traverse(p); return; }
      // 인자 나누기
      const params = [], callArgs = [];
      const segText = segs.map(s => {
        if (!s.call) return '.' + s.prop;
        const as = s.args.map(a => {
          if (isStatic(a) || (s === segs[0] && (ns !== 'storage' && ns !== 'auth' && ns !== 'realtime' && ns !== 'edge') && a === s.args[0])) return recast.print(a).code;
          const nm = 'a' + params.length; params.push(nm); callArgs.push(a); return nm;
        });
        return '.' + s.prop + '(' + as.join(', ') + ')';
      }).join('');
      const sig = segText;
      if (!methods.has(ns)) methods.set(ns, new Map());
      const mm = methods.get(ns);
      let base = nameFor(ns, key, segs) || 'call', nm = base, k = 2, found = null;
      for (const [x, v] of mm) if (v.sig === sig) found = x;
      if (!found) { while (mm.has(nm)) nm = base + k++; mm.set(nm, { sig, params, key, dom: domainOf(ns, key), from: f }); found = nm; }
      p.replace(b.callExpression(b.memberExpression(b.memberExpression(b.identifier('DB'), b.identifier(ns)), b.identifier(found)), callArgs));
      n++; return false;
    },
  });
  if (n) fs.writeFileSync(fp, recast.print(ast).code);
  total += n; console.log(f, n);
}
// 데이터 모듈 쓰기: 기능(dom)별 파일, 안에 테이블별 묶음
fs.mkdirSync(outDir, { recursive: true });
const byDom = {};
for (const [ns, mm] of methods) for (const [nm, v] of mm) ((byDom[v.dom] ||= {})[ns] ||= []).push([nm, v]);
const DOM_HEAD = { feed: '피드·앨범·공구', story: '스토리', chat: '채팅·대화방·실시간', today: '오늘(아기의 하루)·수유·성장', calendar: '캘린더·건강 기록', family: '가족·회원·초대·계정', push: '알림', media: '사진·영상 저장소(서명 링크·업로드)', auth: '로그인', admin: '운영' };
const doms = Object.keys(byDom).sort();
for (const d of doms) {
  let t = `/* 서버 요청 모음: ${DOM_HEAD[d] || d}\n   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.\n   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */\n`;
  t += `export function create${Cap(d)}(sb) {\n  return {\n`;
  for (const ns of Object.keys(byDom[d]).sort()) {
    const ms = byDom[d][ns];
    const label = ns === 'edge' ? '서버 엣지 함수' : ns === 'rpc' ? '서버 함수(rpc)' : ns === 'storage' ? "파일 저장소 'photos'" : ns === 'auth' ? '로그인' : ns === 'realtime' ? '실시간' : `표 ${ms[0][1].key}`;
    t += `    // ${label}\n    ${ns}: {\n`;
    for (const [nm, v] of ms) t += `      ${nm}: (${v.params.join(', ')}) => sb()${v.sig},\n`;
    t += `    },\n`;
  }
  t += `  };\n}\n`;
  fs.writeFileSync(path.join(outDir, d + '.js'), t);
}
// 묶음: DB = { posts: {...}, rpc: {...}, ... } (여러 기능 파일의 같은 이름 묶음은 합침)
let idx = `/* 서버 요청 모듈 묶음. host에서는 DB.<표/rpc/storage/auth/realtime>.<이름>(...) 으로 씀 */\n`;
doms.forEach(d => { idx += `import { create${Cap(d)} } from './${d}.js';\n`; });
idx += `export function createDB(sb) {\n  const out = {};\n  for (const part of [${doms.map(d => `create${Cap(d)}(sb)`).join(', ')}])\n    for (const [ns, fns] of Object.entries(part)) out[ns] = Object.assign(out[ns] || {}, fns);\n  return out;\n}\n`;
fs.writeFileSync(path.join(outDir, 'index.js'), idx);
const cnt = [...methods.values()].reduce((a, m) => a + m.size, 0);
fs.writeFileSync(path.join(outDir, 'catalog.json'), JSON.stringify(Object.fromEntries([...methods].map(([ns, mm]) => [ns, Object.fromEntries([...mm].map(([nm, v]) => [nm, v.sig]))])), null, 1));
console.log(`호출 ${total}곳 → 함수 ${cnt}개 · 파일 ${doms.join(',')}`);
