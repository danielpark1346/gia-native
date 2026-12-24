import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// 화면 묶음 빌드: 시작 파일(gia-react.js) + 공통 묶음(chunks/core-*.js) + 화면별 묶음(chunks/*.js, 처음 열 때 받음)
// 공통 코드는 반드시 core 하나에만 → 나중에 받는 화면도 같은 React·같은 공유 상태를 씀 (두 벌이 되면 깨짐)
// 오늘·수유 탭은 앱이 켜질 때(숨긴 채로) 바로 그려서 공통에 둠 — 따로 두면 요청만 하나 늘어남
const LAZY = /src\/(Calendar|Upload|Settings|StoryViewer|Story|PhotoEditor|VideoTrimmer|StickerMaker|ChatSheets|Legal|Today|FeedTab|Chat)\.jsx$/;
export default defineConfig({
  plugins: [react()],
  base: './',
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist', emptyOutDir: true, target: 'es2020', modulePreload: false,
    rollupOptions: {
      input: 'src/entry.js', preserveEntrySignatures: false,
      output: {
        format: 'es', entryFileNames: 'gia-react.js', chunkFileNames: 'chunks/[name]-[hash].js',
        manualChunks(id) { if (LAZY.test(id) || id.endsWith('/src/entry.js')) return undefined; if (id.includes('/src/') || id.includes('node_modules')) return 'core'; },
      },
    },
  },
});
