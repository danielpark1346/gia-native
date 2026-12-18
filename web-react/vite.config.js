import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// 기존 앱(index.html)에 <script src="react/gia-react.js">로 붙는 단일 파일 번들. window.GiaReact로 노출
export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist', emptyOutDir: true,
    lib: { entry: 'src/main.jsx', name: 'GiaReact', formats: ['iife'], fileName: () => 'gia-react.js' },
  },
});
