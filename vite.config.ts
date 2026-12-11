import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// All data goes through the Node API (server/index.mjs): live IPO/GMP scraping + Yahoo candles.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787' } },
});
