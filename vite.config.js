import { defineConfig } from 'vite';

// base './' — щоб збірка працювала на GitHub Pages у підпапці репозиторію
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
