import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base ('./') lets the same build work at the domain root
// (Vercel / local preview) AND under a sub-path such as GitHub Pages
// (https://smartcellular2012-blip.github.io/loma-linda-running-club/).
export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
  server: {
    host: true,
  },
});
