import { defineConfig } from 'vite';

// Relative asset paths so the same build works at a domain root (Vercel) and under /repo-name/ (GitHub Pages).
export default defineConfig({
  base: './',
});
