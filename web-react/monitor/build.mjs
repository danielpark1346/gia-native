// 감시 함수를 한 파일로 묶어 배포 폴더에 넣음
import { build } from 'esbuild';
const out = process.argv[2] || '/home/claude/deploy/netlify/functions/watch.mjs';
await build({ entryPoints: [new URL('./watch.src.mjs', import.meta.url).pathname], bundle: true, platform: 'node', format: 'esm', target: 'node20', minify: false, outfile: out, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
