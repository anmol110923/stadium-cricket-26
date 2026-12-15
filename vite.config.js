import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Lists every file in public/ (served as-is) so the service worker can cache it.
function publicFiles(dir = 'public') {
  const out = [];
  const walk = (d) => readdirSync(d).forEach((f) => {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p); else if (!f.startsWith('.')) out.push(relative(dir, p).split('\\').join('/'));
  });
  walk(dir);
  return out;
}

// Generates sw.js at build time: the whole game is cached on first visit so it plays offline.
function serviceWorker() {
  return {
    name: 'sc26-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const assets = ['./', ...Object.keys(bundle), ...publicFiles()].filter((f) => f !== 'sw.js');
      const version = createHash('sha256').update(assets.join('|')).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(assets, version) });
    },
  };
}

const swSource = (assets, version) => `// Generated at build time. Caches the game for offline play.
const CACHE = 'sc26-${version}';
const ASSETS = ${JSON.stringify(assets)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sc26-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// ignoreVary: dev/preview servers send "Vary: Origin", which would stop module scripts matching their cached copy
const fromCache = (req) => caches.match(req, { ignoreSearch: true, ignoreVary: true });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // page: try the network briefly (to pick up updates), otherwise the cached copy
    e.respondWith(Promise.race([
      fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); } return res; }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 3500)),
    ]).catch(() => fromCache('./').then((r) => r || fromCache('index.html')).then((r) => r || fetch(req))));
    return;
  }
  // game files are content-hashed: cache first
  e.respondWith(fromCache(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
`;

// Relative asset paths so the same build works at a domain root (Vercel) and under /repo-name/ (GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
});
