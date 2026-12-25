import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Icon, type IconName } from '../icons';
import { Field, formText, Loading, useAction, useLoad } from '../ui';
import type { Me } from '../types';

const POINTS: [IconName, string][] = [['sell', 'point_sell'], ['book', 'point_credit'], ['box', 'point_stock']];

const INVITED = new URLSearchParams(location.search).get('login') ?? ''; // the link the owner sends to the staff

export default function Login({ enter }: { enter: (me: Me) => void }) {
  const { t } = useI18n();
  const [choice, setCreate] = useState<boolean | null>(() => (INVITED || localStorage.getItem('known') ? false : null));
  const [show, setShow] = useState(false);
  const { busy, run } = useAction();
  const { data: config } = useLoad<{ demo: boolean; signup: boolean; visit?: boolean }>('config');
  const create = !!config?.signup && choice !== false;
  const visit = (role: string) => run(async () => enter(await api<Me>('login', { email: `${role}@demo.dz`, password: 'demo1234' })));
  const done = (me: Me) => {
    try { localStorage.setItem('known', '1'); } catch { /* private mode */ }
    history.replaceState(null, '', location.pathname);
    dispatchEvent(new Event('hashchange'));
    enter(me);
  };
  return (
    <main className="login">
      <section className="pitch"><h1>{t('tagline')}</h1><p>{t('pitch')}</p>
        <ul className="points">{POINTS.map(([icon, key]) => <li key={key}><i><Icon name={icon} /></i>{t(key)}</li>)}</ul>
      </section>
      <form className="card" key={String(create)} onSubmit={(e) => { const f = formText(e); void run(async () => {
        done(await api<Me>(create ? 'register' : 'login', f));
      }); }}>
        <div><h2>{t(create ? 'sign_up' : 'sign_in')}</h2>{create && <p className="muted small">{t('sign_up_note')}</p>}</div>
        {create && <Field label={t('shop_name')} name="shop_name" maxLength={80} placeholder={t('shop_example')} />}
        <Field label={t('login')} name="email" defaultValue={INVITED} maxLength={200} autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="0555 12 34 56" />
        <div className="secret"><Field label={t(create ? 'new_password' : 'password')} name="password" type={show ? 'text' : 'password'} dir="ltr" minLength={create ? 8 : 1} maxLength={200} autoComplete={create ? 'new-password' : 'current-password'} />
          <button type="button" className="ghost" aria-label={t('show_password')} aria-pressed={show} onClick={() => setShow(!show)}><Icon name="eye" /></button></div>
        {create && <p className="muted small">{t('password_note')}</p>}
        <button className="primary big" disabled={busy}>{t(create ? 'open_shop' : 'enter')}</button>
        {config?.visit && <button type="button" className="big soft" disabled={busy} onClick={() => void run(async () => enter(await api<Me>('visit', {})))}><Icon name="eye" /> {t(busy ? 'loading' : 'try_demo')}</button>}
        {config?.demo && <div className="visit"><Loading quiet />
          <button type="button" className="big soft" disabled={busy} onClick={() => void visit('owner')}><Icon name="eye" /> {t('try_demo')}</button>
          <p className="small muted">{t('or_as')} <button type="button" className="link" disabled={busy} onClick={() => void visit('manager')}>{t('manager')}</button> <button type="button" className="link" disabled={busy} onClick={() => void visit('cashier')}>{t('cashier')}</button></p>
        </div>}
        {create && config?.demo && <p className="muted small">{t('trial_note')}</p>}
        {config?.signup && <button type="button" className="ghost" onClick={() => setCreate(!create)}>{t(create ? 'have_account' : 'no_account')}</button>}
      </form>
    </main>
  );
}
