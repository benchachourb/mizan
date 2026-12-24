// Adds the Python engine, the backend and a sample shop to dist/, after `vite build --mode browser`.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { loadPyodide, version } from 'pyodide';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const engine = at('../node_modules/pyodide/'), cache = at('../node_modules/.cache/mizan/'), dist = at('../dist/'), backend = at('../../backend/');
const sha = (data) => createHash('sha256').update(data).digest('hex');
fs.mkdirSync(cache, { recursive: true });

// Only the packages the backend really imports.
const lock = JSON.parse(fs.readFileSync(`${engine}pyodide-lock.json`));
lock.packages.fastapi.depends = lock.packages.fastapi.depends.filter((name) => !['httpx', 'jinja2'].includes(name));
const needed = new Set();
const add = (name) => { const key = name.replaceAll('_', '-').toLowerCase(); if (!needed.has(key)) { needed.add(key); lock.packages[key].depends.forEach(add); } };
['fastapi', 'sqlalchemy', 'tzdata'].forEach(add);
lock.packages = Object.fromEntries([...needed].map((name) => [name, lock.packages[name]]));

const files = {};
for (const { file_name: name, sha256 } of Object.values(lock.packages)) {
  const local = cache + name;
  if (!fs.existsSync(local)) {
    const response = await fetch(`https://cdn.jsdelivr.net/pyodide/v${version}/full/${name}`);
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    fs.writeFileSync(local, Buffer.from(await response.arrayBuffer()));
  }
  files[name] = fs.readFileSync(local);
  if (sha(files[name]) !== sha256) { fs.unlinkSync(local); throw new Error(`${name} does not match its checksum`); }
}
for (const name of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip']) files[name] = fs.readFileSync(engine + name);
files['pyodide-lock.json'] = Buffer.from(JSON.stringify(lock));
files['backend.bin'] = execFileSync('tar', ['-cz', '--exclude=__pycache__', '-C', backend, 'app']);

// The sample shop is made by the same Python the visitor will run.
const python = await loadPyodide({ packageCacheDir: cache });
await python.loadPackage(['fastapi', 'sqlalchemy', 'tzdata'], { messageCallback() {} });
python.unpackArchive(new Uint8Array(files['backend.bin']), 'gztar', { extractDir: '/srv/backend' });
python.runPython(fs.readFileSync(at('../src/browser/boot.py'), 'utf8'));
python.runPython('from app import demo; demo.build()');
files['sample.bin'] = gzipSync(python.FS.readFile('/srv/backend/demo.db'));

const dir = `engine-${sha(Buffer.concat(Object.values(files))).slice(0, 10)}`;
fs.mkdirSync(dist + dir);
for (const [name, data] of Object.entries(files)) fs.writeFileSync(`${dist}${dir}/${name}`, data);
const total = Object.entries(files).reduce((sum, [name, data]) => sum + (name.endsWith('.mjs') ? 0 : data.length), 0);
fs.writeFileSync(`${dist}engine.json`, JSON.stringify({ dir, total, schema: sha(fs.readFileSync(`${backend}app/models.py`)).slice(0, 10) }));

// Keep the engine after the first visit; everything else is fetched fresh, with a copy for when there is no connection.
fs.writeFileSync(`${dist}sw.js`, `const ENGINE = '${dir}';
addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil((async () => { for (const key of await caches.keys()) if (key.startsWith('mizan-') && key !== 'mizan-' + ENGINE) await caches.delete(key); await clients.claim(); })()));
addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open('mizan-' + ENGINE), fixed = /\\/(engine-|assets\\/)/.test(url.pathname);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    if (fixed && saved) return saved;
    try { const answer = await fetch(e.request); if (answer.ok) await cache.put(e.request, answer.clone()); return answer; }
    catch (error) { if (saved) return saved; throw error; }
  })());
});
`);
console.log(`${dir}: ${(Object.values(files).reduce((sum, data) => sum + data.length, 0) / 1e6).toFixed(1)} MB`);
process.exit(0);
