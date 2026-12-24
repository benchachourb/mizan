import { useState } from 'react';
import { api } from '../api';
import { Icon } from '../icons';
import { beep, useScanner } from '../scanner';
import { useI18n } from '../i18n';
import { Field, formText, State, Table, useAction, useLoad, useSession } from '../ui';
import type { AuditRow, Member, Role, Shop } from '../types';

const ROLES: Role[] = ['cashier', 'manager', 'owner'];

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
  const refresh = () => Promise.all([team.reload(), audit.reload()]);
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
      <ReaderTest />
      <section className="card"><h2>{t('team')}</h2><State {...team} />
        {team.data && <Table head={[t('name'), t('login'), t('role'), t('status')]}>
          {team.data.map((m) => <tr key={m.id}><td><b>{m.name}</b></td><td><bdi>{m.email}</bdi></td>
            <td>{m.id === me.id ? t(m.role) : <select aria-label={`${t('role')} ${m.name}`} value={m.role} disabled={busy} onChange={(e) => change(m, { role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(r)}</option>)}</select>}</td>
            <td>{m.id === me.id ? t('active') : <label><input type="checkbox" checked={m.active} disabled={busy} onChange={(e) => change(m, { active: e.target.checked })} /> {t(m.active ? 'active' : 'inactive')}</label>}</td></tr>)}
        </Table>}
        <form className="form two" onSubmit={(e) => { const f = formText(e), form = e.currentTarget; void run(async () => { await api('team', f); form.reset(); await refresh(); }, 'saved'); }}>
          <Field label={t('name')} name="name" maxLength={80} autoComplete="off" /><Field label={t('login')} name="email" maxLength={200} dir="ltr" autoComplete="off" />
          <Field label={t('password')} name="password" type="password" minLength={8} dir="ltr" autoComplete="new-password" />
          <label className="field"><span>{t('role')}</span><select name="role">{ROLES.map((r) => <option key={r} value={r}>{t(r)}</option>)}</select></label>
          <button disabled={busy}>+ {t('add')}</button>
        </form>
      </section>
      <section className="card"><h2>{t('audit')}</h2><State {...audit} />
        {audit.data && <div className="scroll" tabIndex={0} role="region" aria-label={t('details_table')}><Table head={[t('date'), t('name'), t('action'), t('note')]} empty={!audit.data.length}>
          {audit.data.map((a) => <tr key={a.id}><td>{time(a.created)}</td><td>{a.user}</td><td>{t(a.action)}</td><td>{a.detail}</td></tr>)}</Table></div>}
      </section>
    </>
  );
}
