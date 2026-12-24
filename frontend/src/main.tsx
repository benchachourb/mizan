import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { codeOf, Session, Toast } from './ui';
import type { Me, Role } from './types';

const LEVEL: Record<Role, number> = { cashier: 0, manager: 1, owner: 2 };
const PAGES = [
  { id: 'dashboard', icon: '◧', level: 1, view: Dashboard }, { id: 'pos', icon: '⊞', level: 0, view: Pos },
  { id: 'sales', icon: '≡', level: 0, view: Sales }, { id: 'products', icon: '▦', level: 1, view: Products },
  { id: 'purchases', icon: '↧', level: 1, view: Purchases }, { id: 'customers', icon: '◉', level: 0, view: Customers },
  { id: 'settings', icon: '⚙', level: 2, view: Settings },
];

function useSaved<T extends string>(key: string, first: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => { try { return (localStorage.getItem(key) as T) || first; } catch { return first; } });
  return [value, (next) => { setValue(next); try { localStorage.setItem(key, next); } catch { /* private mode */ } }];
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

  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; }, [lang]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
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
    <button aria-label={t('theme')} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀' : '☾'}</button>
  </div>;

  let body;
  if (me === undefined) body = <p className="center">{t(problem || 'loading')}</p>;
  else if (!me) body = <div className="outside">{tools}<Login enter={setMe} /></div>;
  else {
    const pages = PAGES.filter((p) => LEVEL[me.role] >= p.level);
    const page = pages.find((p) => p.id === hash) ?? pages[0]!;
    const signOut = () => api('logout', {}).then(() => setMe(null), (e) => notify(t(codeOf(e)), true));
    body = (
      <Session value={{ me, setMe }}>
        <div className={menu ? 'shell open' : 'shell'}>
          <button className="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰ {t('menu')}</button>
          <aside className="side">
            <div className="brand"><img src="/icon.svg" alt="" width="36" /><div><b>Mizan · ميزان</b><small>{me.shop.name}</small></div></div>
            <nav>{pages.map((p) => <a key={p.id} href={`#${p.id}`} aria-current={p === page ? 'page' : undefined}><span aria-hidden="true">{p.icon}</span>{t(p.id)}</a>)}</nav>
            {tools}
            <div className="row between"><div><b>{me.name}</b><br /><small>{t(me.role)}</small></div><button onClick={() => void signOut()}>{t('sign_out')}</button></div>
          </aside>
          <main className="content"><page.view /></main>
        </div>
      </Session>
    );
  }
  return <I18n value={i18n}><Toast value={notify}>{body}{toast && <div popover="manual" ref={(el) => el?.showPopover()} key={toast.text} className={toast.bad ? 'toast bad' : 'toast'} role="status">{toast.text}</div>}</Toast></I18n>;
}

createRoot(document.getElementById('root')!).render(<App />);
