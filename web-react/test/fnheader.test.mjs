// 가족 정보(x-family-id)를 보는 서버 기능은, 앱이 부를 때 그 정보를 꼭 붙여 보내야 함 (빠지면 서버가 400 으로 거절)
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs';
const F = new URL('../../supabase/functions/', import.meta.url), rd = u => readFileSync(u, 'utf8');
test('가족 정보를 보는 서버 기능에는 앱이 가족 정보를 붙여 보냄', () => {
  const boot = rd(new URL('../src/host/03a-login.js', import.meta.url)), auto = boot.match(/functions\\\/v1\\\/\(\?:([a-z|-]+)\)/)[1].split('|');
  const D = new URL('../src/data/db/', import.meta.url), db = readdirSync(D).map(f => rd(new URL(f, D))).join('\n'), need = [];
  for (const f of readdirSync(F)) { const p = new URL(f + '/index.ts', F); if (existsSync(p) && /headers\.get\("x-family-id"\)/.test(rd(p))) need.push(f); }
  assert.ok(need.includes('gia-album') && need.includes('gia-ai'));
  for (const f of need) if (db.includes(`invoke('${f}'`)) assert.ok(auto.includes(f) || new RegExp(`invoke\\('${f}',[^\\n]*x-family-id`).test(db), f + ' 에 가족 정보가 안 붙음');
});
