import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const WORKER_FILE = 'sw.js';
const SKIPPED_FILES = new Set([WORKER_FILE, '404.html', '_not-found.html']);

export interface PrecacheEntry {
  readonly url: string;
  readonly hash: string;
  readonly page: boolean;
}

export function fileUrl(relativePath: string): string {
  const path = `/${relativePath.split(sep).join('/')}`;
  if (!path.endsWith('.html')) {
    return path;
  }
  const page = path.slice(0, -'.html'.length);
  return page === '/index' ? '/' : page;
}

function sha256(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex');
}

function listFiles(dir: string): PrecacheEntry[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .filter((path) => !SKIPPED_FILES.has(path))
    .map((path) => ({ url: fileUrl(path), hash: sha256(readFileSync(join(dir, path))), page: path.endsWith('.html') }))
    .sort((a, b) => a.url.localeCompare(b.url));
}

export function workerSource(entries: readonly PrecacheEntry[]): string {
  const list = JSON.stringify(entries.map(({ url, hash }) => ({ url, hash })));
  const pages = entries.filter((entry) => entry.page).map((entry) => entry.url);
  return `const PRECACHE = ${list};
const PAGES = new Set(${JSON.stringify(pages)});
const CACHE = ${JSON.stringify(`gefera-${sha256(list).slice(0, 16)}`)};

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(PRECACHE.map(async ({ url }) => {
    const response = await fetch(url, { cache: 'reload' });
    if (!response.ok || response.redirected) {
      throw new Error('Precache failed for ' + url + ': ' + response.status);
    }
    await cache.put(url, response);
  }));
}

async function dropOldCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith('gefera-') && name !== CACHE).map((name) => caches.delete(name)));
  await self.clients.claim();
}

function pagePath(pathname) {
  let path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (path.endsWith('.html')) {
    path = path.slice(0, -5);
  }
  return path === '/index' ? '/' : path;
}

async function fromCache(request, url) {
  const cache = await caches.open(CACHE);
  if (request.mode === 'navigate') {
    const page = pagePath(url.pathname);
    if (PAGES.has(page)) {
      const hit = await cache.match(page);
      if (hit) {
        return hit;
      }
    }
  }
  return cache.match(request, { ignoreSearch: true });
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(dropOldCaches());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }
  event.respondWith(fromCache(request, url).then((cached) => cached ?? fetch(request)));
});
`;
}

if (import.meta.main) {
  const outDir = join(process.cwd(), 'out');
  const entries = listFiles(outDir);
  writeFileSync(join(outDir, WORKER_FILE), workerSource(entries));
  console.log(`build-sw: ${String(entries.length)} file(s) precached`);
}
