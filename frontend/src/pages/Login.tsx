import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Field, formText, useAction, useLoad } from '../ui';
import type { Me } from '../types';

export default function Login({ enter }: { enter: (me: Me) => void }) {
  const { t } = useI18n();
  const [create, setCreate] = useState(false);
  const { busy, run } = useAction();
  const { data: config } = useLoad<{ demo: boolean; signup: boolean }>('config');
  const visit = (role: string) => run(async () => enter(await api<Me>('login', { email: `${role}@demo.dz`, password: 'demo1234' })));
  return (
    <main className="login">
      <section className="pitch"><img src="/icon.svg" alt="" width="56" /><h1>{t('tagline')}</h1><p>{t('pitch')}</p>
        {config?.demo && <div className="card demo"><h2>{t('try_demo')}</h2>
          <div className="row">{['owner', 'manager', 'cashier'].map((r) => <button key={r} className="primary" disabled={busy} onClick={() => void visit(r)}>{t(r)}</button>)}</div>
          <p className="small">{t('demo_note')}</p></div>}
      </section>
      <form className="card" onSubmit={(e) => { const f = formText(e); void run(async () => enter(await api<Me>(create ? 'register' : 'login', f))); }}>
        <h2>{t(create ? 'sign_up' : 'sign_in')}</h2>
        {create && <><Field label={t('shop_name')} name="shop_name" maxLength={80} /><Field label={t('your_name')} name="name" maxLength={80} autoComplete="name" /></>}
        <Field label={t('email')} name="email" type="email" autoComplete="email" dir="ltr" />
        <Field label={t('password')} name="password" type="password" dir="ltr" minLength={create ? 8 : 1} autoComplete={create ? 'new-password' : 'current-password'} />
        <button className="primary" disabled={busy}>{t(create ? 'sign_up' : 'sign_in')}</button>
        {config?.signup && <button type="button" className="ghost" onClick={() => setCreate(!create)}>{t(create ? 'sign_in' : 'sign_up')}</button>}
      </form>
    </main>
  );
}
