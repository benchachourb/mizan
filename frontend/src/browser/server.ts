/** The public demo has no server: requests to /api/ go to the same Python backend, running in a worker. */
import { setProgress } from '../progress';
import type { Request as Message } from './worker';

type Reply = { id: number; status: number; headers: [string, string][]; body: Uint8Array<ArrayBuffer>; failed?: string } | { progress: number } | { broken: string };
const SIGNED_IN = 'signed-in';
const waiting = new Map<number, { resolve: (r: Response) => void; reject: (e: Error) => void }>();
const real = window.fetch.bind(window);
let worker: Worker | null = null, last = 0;

function begin(): Worker {
  if (worker) return worker;
  setProgress(0);
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const stop = () => { for (const { reject } of waiting.values()) reject(new Error('stopped')); waiting.clear(); worker?.terminate(); worker = null; setProgress(null); };
  worker.onerror = stop;
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if ('progress' in data) return setProgress(data.progress);
    if ('broken' in data) return stop(); // the next request starts again
    const { resolve, reject } = waiting.get(data.id)!;
    waiting.delete(data.id);
    if (data.failed) reject(new Error(data.failed));
    else resolve(new Response(data.status === 204 ? null : data.body, { status: data.status, headers: data.headers }));
  };
  worker.postMessage({ base: new URL('./', document.baseURI).href });
  return worker;
}

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
window.fetch = async (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : input, location.origin);
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return real(input, init);
  // Answered at once, so the first page does not wait for Python.
  if (url.pathname === '/api/config') return json({ demo: true, signup: true });
  if (url.pathname === '/api/me' && !localStorage.getItem(SIGNED_IN)) return json({ detail: 'not_signed_in' }, 401);
  const message: Message = {
    id: ++last, method: init.method ?? 'GET', path: decodeURIComponent(url.pathname), query: url.search.slice(1),
    headers: [...new Headers(init.headers)], body: typeof init.body === 'string' ? init.body : '',
  };
  const response = await new Promise<Response>((resolve, reject) => { waiting.set(message.id, { resolve, reject }); begin().postMessage(message); });
  try {
    if (response.ok && /\/(login|register)$/.test(message.path)) localStorage.setItem(SIGNED_IN, '1');
    if (response.status === 401 || message.path === '/api/logout') localStorage.removeItem(SIGNED_IN);
  } catch { /* private mode */ }
  return response;
};

// Links to files, such as the CSV export.
document.addEventListener('click', async (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/api/"]');
  if (!link) return;
  event.preventDefault();
  const response = await window.fetch(link.href);
  const file = document.createElement('a');
  file.href = URL.createObjectURL(await response.blob());
  file.download = /filename="?([^";]+)/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'mizan.csv';
  file.click();
  setTimeout(() => URL.revokeObjectURL(file.href), 1000);
});

if ('serviceWorker' in navigator) void navigator.serviceWorker.register('sw.js').catch(() => {});
// Get ready while the visitor reads the page, unless their phone asks to save data.
if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) begin();
