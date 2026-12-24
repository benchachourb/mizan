/** Holds Python and the shop's database. Keeps both off the main thread, so the page never freezes. */
import boot from './boot.py?raw';

type Engine = { dir: string; total: number; schema: string };
type Saved = { db: Uint8Array; cookie: string; schema: string };
export type Request = { id: number; method: string; path: string; query: string; headers: [string, string][]; body: string };

const store = <T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  const open = indexedDB.open('mizan', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('shop');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('shop', mode), request = work(tx.objectStore('shop'));
    tx.oncomplete = () => { open.result.close(); resolve(request.result); };
    tx.onabort = tx.onerror = () => { open.result.close(); reject(tx.error); };
  };
});

// Count the bytes that arrive, to show an honest progress bar.
let received = 0, total = 1;
const download = self.fetch.bind(self);
self.fetch = async (...args) => {
  const response = await download(...args);
  if (!response.ok || !response.body) return response;
  const counted = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, out) { received += chunk.length; postMessage({ progress: Math.min(0.95, received / total) }); out.enqueue(chunk); },
  }));
  return new Response(counted, { status: response.status, headers: response.headers });
};

let cookie = '', engine: Engine;
async function start(base: string) {
  engine = await (await download(`${base}engine.json`)).json() as Engine;
  total = engine.total;
  const at = `${base}${engine.dir}/`;
  const [{ loadPyodide }, app, sample] = await Promise.all([
    import(/* @vite-ignore */ `${at}pyodide.mjs`),
    fetch(`${at}backend.bin`).then((r) => r.arrayBuffer()),
    fetch(`${at}sample.bin`).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
  ]);
  const python = await loadPyodide({ indexURL: at });
  await python.loadPackage(['fastapi', 'sqlalchemy', 'tzdata'], { messageCallback: () => {} });
  python.unpackArchive(app, 'gztar', { extractDir: '/srv/backend' });
  python.FS.writeFile('/srv/backend/demo.db', new Uint8Array(sample));
  const saved = await store<Saved | undefined>('readonly', (s) => s.get('saved')).catch(() => undefined);
  if (saved?.schema === engine.schema) { python.FS.writeFile('/srv/saved.db', saved.db); cookie = saved.cookie; }
  python.runPython(boot);
  python.runPython('start()');
  postMessage({ progress: 1 });
  return python;
}

let ready: ReturnType<typeof start>;
let queue: Promise<unknown> = Promise.resolve();
async function answer({ id, method, path, query, headers, body }: Request) {
  try {
    const python = await ready;
    const result = python.globals.get('call')(method, path, query, python.toPy([...headers, ['cookie', cookie]]), body);
    const reply = await result;
    const [status, answered, bytes] = reply.toJs() as [number, [string, string][], Uint8Array];
    reply.destroy();
    const set = answered.find(([name]) => name === 'set-cookie')?.[1];
    if (set !== undefined) cookie = /max-age=0/i.test(set) ? '' : set.split(';')[0]!;
    if (method !== 'GET' && status < 400) {
      const copy = python.globals.get('save')(), db = copy.toJs() as Uint8Array;
      copy.destroy();
      await store('readwrite', (s) => s.put({ db, cookie, schema: engine.schema }, 'saved')).catch(() => {}); // private mode: keep going without saving
    }
    postMessage({ id, status, headers: answered.filter(([name]) => name !== 'set-cookie'), body: bytes });
  } catch (error) {
    postMessage({ id, failed: String(error) });
  }
}

self.onmessage = ({ data }: MessageEvent<{ base: string } | Request>) => {
  if ('base' in data) { ready = start(data.base); ready.catch((error) => postMessage({ broken: String(error) })); }
  else queue = queue.then(() => answer(data)); // one at a time, like the lock on a real server
};
