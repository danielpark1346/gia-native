// 코드 규칙 자동 검사: 배포(release.sh) 때마다 돌고, 하나라도 걸리면 배포가 멈춤. 손으로: npm run lint
// 목적은 '진짜 버그'를 잡는 것 — 없는 이름 부르기, 안 쓰는 코드, 겹친 이름, 빠진 await 등. 꾸밈 규칙은 prettier가 맡음.
import fs from 'node:fs';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
import { parse } from 'acorn';

// 본체(src/host)는 파일끼리 같은 전역 이름을 나눠 씀 → 모든 파일의 최상위 이름을 모아 '있는 이름'으로 알려줌
const dir = new URL('./src/host/', import.meta.url), order = JSON.parse(fs.readFileSync(new URL('ORDER.json', dir), 'utf8'));
const shared = {};
for (const f of order)
  for (const n of parse(fs.readFileSync(new URL(f, dir), 'utf8'), { ecmaVersion: 2022, sourceType: 'script' }).body) {
    if (n.id) shared[n.id.name] = 'writable';
    else if (n.type === 'VariableDeclaration') n.declarations.forEach(d => d.id.name && (shared[d.id.name] = n.kind === 'const' ? 'readonly' : 'writable'));
  }
const rules = {
  'no-undef': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-dupe-else-if': 'error', 'no-duplicate-case': 'error',
  'no-const-assign': 'error', 'no-func-assign': 'error', 'no-self-assign': 'error', 'no-self-compare': 'error', 'no-compare-neg-zero': 'error', 'use-isnan': 'error', 'valid-typeof': 'error',
  'no-unsafe-negation': 'error', 'no-unsafe-optional-chaining': 'error', 'no-sparse-arrays': 'error', 'no-loss-of-precision': 'error', 'no-invalid-regexp': 'error', 'no-async-promise-executor': 'error',
  'no-eval': 'error', 'no-implied-eval': 'error', 'no-new-func': 'error', 'no-debugger': 'error', 'no-constant-binary-expression': 'error', 'no-unused-private-class-members': 'error',
  'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
};
export default [
  { ignores: ['app/**', 'dist/**', 'node_modules*/**', 'e2e/**', 'desktop/**', 'site/**', 'tools/**', '*.js', '*.mjs'] },
  { files: ['src/host/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.browser, ...shared, GiaReact: 'readonly', Capacitor: 'readonly', supabase: 'readonly', tus: 'readonly', giaLogError: 'readonly' } }, rules },
  {
    files: ['src/**/*.{js,jsx}'], ignores: ['src/host/**'], plugins: { 'react-hooks': hooks },
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: { ...rules, 'no-unused-vars': ['error', { vars: 'all', args: 'none', caughtErrors: 'none', varsIgnorePattern: '^([A-Z]|_)', ignoreRestSiblings: true }], 'react-hooks/rules-of-hooks': 'error' },
  },
];
