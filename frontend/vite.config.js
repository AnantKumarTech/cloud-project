import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/s': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        bypass(req) {
          const url = req.url || '';
          if (url.includes('download=') || url.includes('inline=')) return undefined;
          const accept = req.headers.accept || '';
          if (accept.includes('text/html')) return '/index.html';
          return undefined;
        },
      },
    },
  },
});
