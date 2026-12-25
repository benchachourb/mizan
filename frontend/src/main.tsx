import '@fontsource-variable/readex-pro';
import './style.css';
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import { I18n, LANGS, translator, type Lang } from './i18n';
import Customers from './pages/Customers';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Pos from './pages/Pos';
import Products from './pages/Products';
import Purchases from './pages/Purchases';
import Sales from './pages/Sales';
import Settings from './pages/Settings';
import { Icon, type IconName } from './icons';
import { useLive } from './live';
import { CustomerWindow } from './customer';
import { beep, keep, useScanner } from './scanner';
import { codeOf, Loading, Session, Toast } from './ui';
import type { Me, Role } from './types';

const LEVEL: Record<Role, number> = { cashier: 0, manager: 1, owner: 2 };
const PAGES: { id: string; icon: IconName; level: number; tab?: boolean; view: () => JSX.Element }[] = [ // tab: in the phone's bottom bar
  { id: 'dashboard', icon: 'home', level: 1, tab: true, view: Dashboard }, { id: 'pos', icon: 'sell', level: 0, tab: true, view: Pos },
  { id: 'products', icon: 'box', level: 1, tab: true, view: Products }, { id: 'customers', icon: 'book', level: 0, tab: true, view: Customers },
  { id: 'sales', icon: 'receipt', level: 0, view: Sales }, { id: 'purchases', icon: 'truck', level: 1, view: Purchases },
  { id: 'settings', icon: 'store', level: 2, view: Settings },
];

function useSaved<T extends string>(key: string, first: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => { try { return (localStorage.getItem(key) as T) || first; } catch { return first; } });
  return [value, (next) => { setValue(next); try { localStorage.setItem(key, next); } catch { /* private mode */ } }];
}

/** On a page that has no use for a barcode, reading one starts a sale. */
function ScanAnywhere() {
  useScanner((code) => { if (document.querySelector('dialog[open]')) beep(false); else { keep(code); location.hash = 'pos'; } });
  return null;
}

function App() {
  const [saved, setLang] = useSaved<Lang>('lang', 'ar');
  const lang: Lang = saved in LANGS ? saved : 'ar';
  const [theme, setTheme] = useSaved<'light' | 'dark'>('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const [me, setMe] = useState<Me | null | undefined>(undefined); // undefined: not known yet
  const [problem, setProblem] = useState('');
  const [hash, setHash] = useState(location.hash.slice(1));
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const timer = useRef(0);
  const i18n = useMemo(() => translator(lang), [lang]);
  const { t } = i18n;
  const customer = hash === 'customer'; // a second window, turned to the customer
  useLive(!!me && !customer);

  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; }, [lang]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  /** The new colours spread over the page like ink, from the button. */
  const changeTheme = (button: HTMLElement) => {
    const next = theme === 'dark' ? 'light' : 'dark', root = document.documentElement;
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { setTheme(next); return; }
    const box = button.getBoundingClientRect();
    root.style.setProperty('--x', `${box.x + box.width / 2}px`); root.style.setProperty('--y', `${box.y + box.height / 2}px`);
    root.classList.add('ink');
    void document.startViewTransition(() => { root.dataset.theme = next; flushSync(() => setTheme(next)); }).finished.finally(() => root.classList.remove('ink'));
  };
  useEffect(() => {
    api<Me>('me').then(setMe, (e) => (codeOf(e) === 'not_signed_in' ? setMe(null) : setProblem(codeOf(e))));
    const moved = () => { setHash(location.hash.slice(1)); setMenu(false); };
    const out = () => setMe(null);
    addEventListener('hashchange', moved); addEventListener('signed-out', out);
    return () => { removeEventListener('hashchange', moved); removeEventListener('signed-out', out); };
  }, []);
  const notify = useCallback((text: string, bad?: boolean) => {
    clearTimeout(timer.current); setToast({ text, bad }); timer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const tools = <div className="row tools">
    <select aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    <button aria-label={t('theme')} onClick={(e) => changeTheme(e.currentTarget)}><Icon key={theme} name={theme === 'dark' ? 'sun' : 'moon'} /></button>
  </div>;

  let body;
  if (customer) body = <CustomerWindow />;
  else if (me === undefined) body = <div className="center">{problem ? <p>{t(problem)}</p> : <Loading />}</div>;
  else if (!me) body = <div className="outside"><header className="row between"><div className="brand"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="40" /><b>Mizan · ميزان</b></div>{tools}</header><Login enter={setMe} /></div>;
  else {
    const pages = PAGES.filter((p) => LEVEL[me.role] >= p.level);
    const page = pages.find((p) => p.id === hash) ?? pages[0]!;
    const signOut = () => api('logout', {}).then(() => setMe(null), (e) => notify(t(codeOf(e)), true));
    body = (
      <Session value={{ me, setMe }}>
        <ScanAnywhere />
        <div className={menu ? 'shell open' : 'shell'}>
          <aside className="side">
            <div className="brand"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="40" /><div><b>{me.shop.name}</b><small>Mizan · ميزان</small></div></div>
            <nav aria-label={t('pages')}>{pages.map((p) => <a key={p.id} href={`#${p.id}`} aria-current={p === page ? 'page' : undefined}><Icon name={p.icon} />{t(p.id)}</a>)}</nav>
            {tools}
            <div className="row between"><div><b>{me.name}</b><br /><small>{t(me.role)}</small></div><button onClick={() => void signOut()}><Icon name="out" size={18} /> {t('sign_out')}</button></div>
          </aside>
          <main key={page.id} className={`content page-${page.id}`}>{(me.trial || me.visit) && <p className="notice small trial">{t(me.visit ? 'visit_banner' : 'trial_banner')}</p>}<page.view /></main>
          <nav className="tabs" aria-label={t('menu')}>{(pages.length > 5 ? pages.filter((p) => p.tab) : pages).map((p) => <a key={p.id} href={`#${p.id}`} aria-current={p === page && !menu ? 'page' : undefined} onClick={() => setMenu(false)}><Icon name={p.icon} />{t(p.id)}</a>)}
            <button aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="more" />{t('more')}</button></nav>
        </div>
      </Session>
    );
  }
  return <I18n value={i18n}><Toast value={notify}>{body}{toast && <div popover="manual" ref={(el) => el?.showPopover()} key={toast.text} className={toast.bad ? 'toast bad' : 'toast'} role="status">{toast.text}</div>}</Toast></I18n>;
}

if (import.meta.env.MODE === 'browser') await import('./browser/server');
createRoot(document.getElementById('root')!).render(<App />);
