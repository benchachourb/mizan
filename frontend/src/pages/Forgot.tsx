import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Field, formText, useAction } from '../ui';
import type { Me } from '../types';

/** A forgotten password: first the phone or email, then the code that arrived and a new password. */
export default function Forgot({ login, mail, done, back }: { login: string; mail: boolean; done: (me: Me) => void; back: () => void }) {
  const { t } = useI18n();
  const { busy, run } = useAction();
  const [sent, setSent] = useState(''); // the login the code was asked for
  return (
    <form className="card" key={sent} onSubmit={(e) => { const f = formText(e); void run(async () => {
      if (sent) done(await api<Me>('reset', { ...f, email: sent, code: f.code!.replace(/\D/g, '') }));
      else { await api('forgot', f); setSent(f.email!); }
    }); }}>
      <div><h2>{t('forgot')}</h2><p className="muted small">{t(!mail ? 'forgot_no_mail' : sent ? 'forgot_sent' : 'forgot_help')}</p></div>
      {mail && !sent && <Field label={t('login')} name="email" defaultValue={login} maxLength={200} autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="0555 12 34 56" />}
      {sent && <>
        <Field label={t('code')} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} dir="ltr" autoFocus />
        <Field label={t('new_password')} name="password" type="password" minLength={8} maxLength={200} dir="ltr" autoComplete="new-password" /></>}
      {mail && <button className="primary big" disabled={busy}>{t(sent ? 'change_password' : 'send_code')}</button>}
      {sent && <p className="muted small">{t('forgot_nothing')}</p>}
      <button type="button" className="ghost" onClick={back}>{t('back_to_login')}</button>
    </form>
  );
}
