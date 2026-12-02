import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // No Replit o servidor de desenvolvimento tem de aceitar ligações externas e o domínio do Replit.
    host: process.env.REPL_ID ? true : 'localhost',
    allowedHosts: process.env.REPL_ID ? true : undefined,
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY ?? 'http://localhost:3001', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
});
