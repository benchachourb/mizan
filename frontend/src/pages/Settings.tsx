import { useState } from 'react';
import { api } from '../api';
import { Icon } from '../icons';
import { beep, useScanner } from '../scanner';
import { useI18n } from '../i18n';
import { Field, formText, Modal, State, Table, useAction, useLoad, useSession, useToast } from '../ui';
import type { AuditRow, Member, Role, Shop } from '../types';

const ROLES: Role[] = ['cashier', 'manager', 'owner'];

/** Where a code is sent when the password is forgotten. Changing it asks for the password. */
function RecoveryEmail() {
  const { t } = useI18n();
  const { data, reload } = useLoad<{ email: string }>('recovery');
  const { busy, run } = useAction();
  return (
    <section className="card"><h2>{t('recovery')}</h2><p className={data && !data.email ? 'notice' : 'muted'}>{t(data && !data.email ? 'recovery_none' : 'recovery_help')}</p>
      {data && <form className="form two" key={data.email} onSubmit={(e) => { const f = formText(e); void run(async () => { await api('recovery', f, 'PUT'); await reload(); }, 'saved'); }}>
        <Field label={t('recovery_email')} name="email" type="email" defaultValue={data.email} maxLength={200} dir="ltr" autoComplete="email" />
        <Field label={t('password_now')} name="password" type="password" dir="ltr" maxLength={200} autoComplete="current-password" />
        <button disabled={busy}>{t('save')}</button></form>}
    </section>
  );
}

/** Lets the shopkeeper check that the barcode reader is connected and reads correctly. */
function ReaderTest() {
  const { t } = useI18n();
  const [codes, setCodes] = useState<string[]>([]);
  useScanner((code) => { beep(true); setCodes((old) => [code, ...old].slice(0, 3)); });
  return (
    <section className="card reader"><h2>{t('reader')}</h2><p className="muted">{t('reader_help')}</p>
      <div className={codes.length ? 'reading ok' : 'reading'} role="status" key={codes.length + (codes[0] ?? '')}><Icon name="barcode" size={28} />
        {codes.length ? <><b>{t('reader_works')}</b><bdi className="code">{codes[0]}</bdi></> : <span>{t('reader_wait')}</span>}</div>
    </section>
  );
}

export default function Settings() {
  const { t, time } = useI18n();
  const { me, setMe } = useSession();
  const { busy, run } = useAction();
  const team = useLoad<Member[]>('team');
  const audit = useLoad<AuditRow[]>('audit');
  const { data: config } = useLoad<{ recovery?: boolean }>('config');
  const refresh = () => Promise.all([team.reload(), audit.reload()]);
  const toast = useToast();
  const [forgot, setForgot] = useState<Member | null>(null);
  const invite = async (m: Member) => {
    const text = `${t('invite_text')} ${me.shop.name}\n${location.origin}${location.pathname}?login=${encodeURIComponent(m.email)}`;
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else await navigator.clipboard.writeText(text).then(() => toast(t('copied')), () => toast(text));
  };
  const change = (m: Member, part: Partial<Member>) => void run(async () => { await api(`team/${m.id}`, { role: m.role, active: m.active, ...part }, 'PUT'); await refresh(); }, 'saved');
  return (
    <>
      <h1>{t('settings')}</h1>
      <section className="card"><h2>{t('shop')}</h2>
        <form className="form two" onSubmit={(e) => { const f = formText(e); void run(async () => { setMe({ ...me, shop: await api<Shop>('shop', f, 'PUT') }); await audit.reload(); }, 'saved'); }}>
          <Field label={t('shop_name')} name="name" defaultValue={me.shop.name} maxLength={80} />
          <Field label={t('address')} name="address" defaultValue={me.shop.address} required={false} maxLength={200} />
          <Field label={t('phone')} name="phone" defaultValue={me.shop.phone} required={false} maxLength={30} dir="ltr" />
          <Field label={t('tax_id')} name="tax_id" defaultValue={me.shop.tax_id} required={false} maxLength={40} dir="ltr" />
          <button className="primary" disabled={busy}>{t('save')}</button>
        </form>
      </section>
      {config?.recovery && !me.visit && <RecoveryEmail />}
      <ReaderTest />
      <section className="card"><h2>{t('team')}</h2><p className="muted">{t(me.trial ? 'team_alone' : 'team_help')}</p><State {...team} />
        <ul className="people">{team.data?.map((m) => <li key={m.id}>
          <div><b>{m.name}</b><br /><small className="muted"><bdi>{m.email}</bdi></small></div>
          {m.id === me.id ? <span className="muted">{t(m.role)}</span> : <>
            <select aria-label={`${t('role')} ${m.name}`} value={m.role} disabled={busy} onChange={(e) => change(m, { role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(r)}</option>)}</select>
            <div className="row">
              {!me.trial && !me.visit && m.active && <button type="button" className="soft" onClick={() => void invite(m)}><Icon name="chat" /> {t('invite')}</button>}
              <button type="button" onClick={() => setForgot(m)}>{t('password_reset')}</button>
              <label><input type="checkbox" checked={m.active} disabled={busy} onChange={(e) => change(m, { active: e.target.checked })} /> {t('may_enter')}</label>
            </div></>}
        </li>)}</ul>
        <form className="form two" onSubmit={(e) => { const f = formText(e), form = e.currentTarget; void run(async () => { await api('team', f); form.reset(); await refresh(); }, 'saved'); }}>
          <Field label={t('name')} name="name" maxLength={80} autoComplete="off" /><Field label={t('login')} name="email" maxLength={200} dir="ltr" autoComplete="off" />
          <Field label={t('password')} name="password" type="password" minLength={8} dir="ltr" autoComplete="new-password" />
          <label className="field"><span>{t('role')}</span><select name="role">{ROLES.map((r) => <option key={r} value={r}>{t(r)}</option>)}</select></label>
          <button disabled={busy}><Icon name="plus" /> {t('add_member')}</button>
        </form>
        {forgot && <Modal title={`${t('password_reset')}: ${forgot.name}`} onClose={() => setForgot(null)}>
          <form className="form" onSubmit={(e) => { const f = formText(e); void run(async () => { await api(`team/${forgot.id}`, { role: forgot.role, active: forgot.active, ...f }, 'PUT'); setForgot(null); await refresh(); }, 'saved'); }}>
            <Field label={t('new_password')} name="password" type="password" minLength={8} maxLength={200} dir="ltr" autoComplete="new-password" /><button className="primary" disabled={busy}>{t('save')}</button></form></Modal>}
      </section>
      <section className="card"><h2>{t('audit')}</h2><State {...audit} />
        {audit.data && <div className="scroll" tabIndex={0} role="region" aria-label={t('details_table')}><Table head={[t('date'), t('name'), t('action'), t('note')]} empty={!audit.data.length}>
          {audit.data.map((a) => <tr key={a.id}><td>{time(a.created)}</td><td>{a.user}</td><td>{t(a.action)}</td><td>{a.detail}</td></tr>)}</Table></div>}
      </section>
    </>
  );
}
