import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 앱과 같은 그림·규칙 코드(src/shared)를 웹이 그대로 가져다 쓴다.
const shared = fileURLToPath(new URL('../src/shared', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@shared': shared } },
  server: { port: 5173, fs: { allow: ['..'] } },
});
