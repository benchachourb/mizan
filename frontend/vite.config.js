import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `--mode browser` builds the public demo, which runs without a server from any folder.
export default defineConfig(({ mode }) => ({
  base: mode === 'browser' ? './' : '/',
  worker: { format: 'es' },
  build: { target: 'es2022' },
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
}));
