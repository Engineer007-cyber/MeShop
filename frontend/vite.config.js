import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const images = fileURLToPath(new URL('../src/image', import.meta.url));

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Shared photo folder of the project (logos live there, next to the other images).
  resolve: { alias: { '@images': images } },
  server: {
    fs: { allow: ['.', images] },
    port: 5173,
    // The showcase (vitrine) never talks to the API.
    proxy: mode === 'vitrine' ? undefined : {
      '/api': { target: 'http://localhost:5000', changeOrigin: false },
      '/uploads': { target: 'http://localhost:5000', changeOrigin: false },
    },
  },
}));
