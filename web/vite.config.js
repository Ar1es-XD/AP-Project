import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API_TARGET = process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:4000';

const bypassHtml = (req) => {
  if (req.headers.accept && req.headers.accept.includes('text/html')) {
    return '/index.html';
  }
  return undefined;
};

const proxyRules = {
  '/api': { target: API_TARGET, changeOrigin: true },
  '/health': { target: API_TARGET, changeOrigin: true },
  '/beds': { target: API_TARGET, changeOrigin: true, bypass: bypassHtml },
  '/waitlist': { target: API_TARGET, changeOrigin: true, bypass: bypassHtml },
  '/housekeeping': { target: API_TARGET, changeOrigin: true, bypass: bypassHtml },
  '/admin': { target: API_TARGET, changeOrigin: true, bypass: bypassHtml },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: proxyRules,
  },
  preview: {
    port: 5173,
    proxy: proxyRules,
  },
});
