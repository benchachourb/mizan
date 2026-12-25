import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { api, ApiError } from './api';
import { useI18n } from './i18n';
import { Icon } from './icons';
import { useProgress } from './progress';
import type { Me, Page, Product } from './types';
import { sameCode, searchCode } from './scanner';

export const Session = createContext<{ me: Me; setMe: (me: Me) => void }>(null!);
export const useSession = () => useContext(Session);
export const Toast = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(Toast);

export const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'server_error');

/** Load a GET path, again whenever it changes. Late answers to an old path are ignored. */
export function useLoad<T>(path: string) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const data = await api<T>(path);
      if (mine === latest.current) setState({ data });
    } catch (error) {
      if (mine === latest.current) setState((old) => ({ ...old, error: codeOf(error) }));
    }
  }, [path]);
  useEffect(() => { void reload(); return () => { latest.current++; }; }, [reload]);
  useEffect(() => { addEventListener('shop-changed', reload); return () => removeEventListener('shop-changed', reload); }, [reload]);
  return { ...state, reload };
}

export function useDebounced<T>(value: T, ms = 250): T {
  const [late, setLate] = useState(value);
  useEffect(() => { const id = setTimeout(() => setLate(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return late;
}

/** The product with exactly this barcode. */
export async function byCode(code: string): Promise<Product | undefined> {
  const { items } = await api<Page<Product>>(`products?size=200&all=true&q=${encodeURIComponent(searchCode(code))}`);
  return items.find((p) => p.sku === code) ?? items.find((p) => sameCode(p.sku, code));
}

/** Run a server action with a busy flag and translated errors. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { t } = useI18n();
  const run = async (work: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try { await work(); if (done) toast(t(done)); } catch (error) { toast(t(codeOf(error)), true); } finally { setBusy(false); }
  };
  return { busy, run };
}

/** Says "loading", with a bar while the in-browser demo gets ready. */
export function Loading({ quiet }: { quiet?: boolean }) {
  const { t } = useI18n();
  const progress = useProgress();
  if (progress === null || progress === 1) return quiet ? null : <p role="status">{t('loading')}</p>;
  return <label className="loading small muted">{t('preparing')}<progress value={progress} /></label>;
}

/** "12,50" -> 1250 centimes; null when it is not an amount. */
export function parseMoney(text: string): number | null {
  const m = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ''));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}
export const moneyText = (cents: number) => (cents / 100).toFixed(cents % 100 ? 2 : 0);
export const MONEY = { inputMode: 'decimal', pattern: '\\d{1,8}([.,]\\d{1,2})?', autoComplete: 'off' } as const;

export function Field({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  return <label className="field"><span>{label}</span><input required {...props} /></label>;
}

/** A coloured square with the first letter: one colour per seed, for example per category. */
export function Avatar({ text, seed = text }: { text: string; seed?: string }) {
  const hue = [...seed].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 7);
  return <i className="avatar" style={{ '--h': hue } as CSSProperties} aria-hidden="true">{[...text][0]}</i>;
}

export const formText = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries([...new FormData(event.currentTarget)].map(([k, v]) => [k, String(v)])) as Record<string, string>;
};

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useI18n();
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}>
      <header className="row between"><h2>{title}</h2><button className="ghost" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button></header>
      {children}
    </dialog>
  );
}

export function State({ data, error }: { data?: unknown; error?: string }) {
  const { t } = useI18n();
  if (error) return <p className="alert" role="alert">{t(error)}</p>;
  return data === undefined ? <p className="muted">{t('loading')}</p> : null;
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="table"><table>
      <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{children}{empty && <tr><td colSpan={head.length} className="muted">{t('nothing')}</td></tr>}</tbody>
    </table></div>
  );
}

export function Pager({ page, size, total, go }: { page: number; size: number; total: number; go: (page: number) => void }) {
  const { t, number } = useI18n();
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages < 2) return null;
  return (
    <nav className="row pager" aria-label={t('page_numbers')}>
      <button disabled={page <= 1} onClick={() => go(page - 1)}>{t('previous')}</button>
      <span>{number(page)} / {number(pages)}</span>
      <button disabled={page >= pages} onClick={() => go(page + 1)}>{t('next')}</button>
    </nav>
  );
}
