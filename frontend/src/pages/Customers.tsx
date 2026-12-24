import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Icon } from '../icons';
import { Avatar, Field, formText, Modal, MONEY, moneyText, parseMoney, State, Table, useAction, useDebounced, useLoad, useSession } from '../ui';
import type { Customer, Entry } from '../types';

/** WhatsApp wants the number with its country code. Without a usable one, it lets the person choose. */
function reminder(customer: Customer, text: string) {
  const digits = customer.phone.replace(/\D/g, '');
  const to = /^0[5-7]\d{8}$/.test(digits) ? `213${digits.slice(1)}` : /^213[5-7]\d{8}$/.test(digits) ? digits : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

function Account({ first, onClose, changed }: { first: Customer; onClose: () => void; changed: () => void }) {
  const { t, money, time } = useI18n();
  const { me } = useSession();
  const [customer, setCustomer] = useState(first);
  const [action, setAction] = useState<'pay' | 'debt' | null>(null);
  const { busy, run } = useAction();
  const { data, error, reload } = useLoad<Entry[]>(`customers/${customer.id}/ledger`);
  const owed = customer.balance > 0;
  const message = t('reminder_text').replace('{name}', customer.name).replace('{shop}', me.shop.name).replace('{amount}', money(customer.balance));
  return (
    <Modal title={customer.name} onClose={onClose} wide>
      <p className={owed ? 'change owed' : 'change'}><span>{t(owed ? 'owes' : 'owes_nothing')}</span>{owed && <strong>{money(customer.balance)}</strong>}</p>
      <div className="ways"><button className="pay-in" aria-pressed={action === 'pay'} disabled={!owed} onClick={() => setAction('pay')}>{t('pay')}</button>
        <button className="pay-out" aria-pressed={action === 'debt'} onClick={() => setAction('debt')}>{t('add_debt')}</button></div>
      {action && <form key={action + customer.balance} className="form" onSubmit={(e) => {
        const f = formText(e);
        void run(async () => { setCustomer(await api<Customer>(`customers/${customer.id}/${action}`, { amount: parseMoney(f.amount!), note: f.note })); setAction(null); changed(); await reload(); }, 'saved');
      }}>
        <div className="columns tight"><Field label={t('amount')} name="amount" {...MONEY} autoFocus defaultValue={action === 'pay' ? moneyText(customer.balance) : ''} onFocus={(e) => e.target.select()} />
          <Field label={t('note')} name="note" required={false} maxLength={200} /></div>
        <button className="primary big" disabled={busy}>{t('save')}</button>
      </form>}
      {owed && <a className="button remind" href={reminder(customer, message)} target="_blank" rel="noreferrer"><Icon name="chat" /> {t('remind')}</a>}
      <State data={data} error={error} />
      {data && <div className="scroll" tabIndex={0} role="region" aria-label={t('details_table')}><Table head={[t('date'), t('type'), t('amount'), t('note')]} empty={!data.length}>
        {data.map((e) => <tr key={e.id}><td>{time(e.created)}</td><td>{t(e.kind)}</td><td><bdi className={e.amount > 0 ? 'bad' : 'good'}>{e.amount > 0 && '+'}{money(e.amount)}</bdi></td><td>{e.note}</td></tr>)}
      </Table></div>}
    </Modal>
  );
}

export default function Customers() {
  const { t, money } = useI18n();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Customer | null>(null);
  const { busy, run } = useAction();
  const late = useDebounced(q);
  const { data, error, reload } = useLoad<Customer[]>(`customers?q=${encodeURIComponent(late)}`);
  const debt = data?.reduce((sum, c) => sum + Math.max(0, c.balance), 0) ?? 0;
  return (
    <>
      <div className="row between"><h1>{t('customers')}</h1><button className="primary" onClick={() => setAdding(true)}><Icon name="plus" /> {t('new_customer')}</button></div>
      {debt > 0 && !late && <p className="change owed"><span>{t('debt')}</span><strong>{money(debt)}</strong></p>}
      <div className="row filters"><input type="search" placeholder={t('search')} aria-label={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <State data={data} error={error} />
      {data && !data.length && <div className="card empty"><Avatar text="+" /><h2>{t(late ? 'nothing' : 'no_customers')}</h2>{!late && <p className="muted">{t('no_customers_note')}</p>}</div>}
      {!!data?.length && <section className="card"><ul className="list">
        {data.map((c) => <li key={c.id}><button className="whole" onClick={() => setOpen(c)}><Avatar text={c.name} /><span className="grow"><b>{c.name}</b><small className="muted"><bdi>{c.phone}</bdi></small></span>
          {c.balance > 0 ? <strong className="bad">{money(c.balance)}</strong> : <span className="tag">{t('settled')}</span>}</button></li>)}
      </ul></section>}
      {adding && <Modal title={t('new_customer')} onClose={() => setAdding(false)}><form className="form" onSubmit={(e) => {
        const f = formText(e);
        void run(async () => { const made = await api<Customer>('customers', f); setAdding(false); setOpen(made); await reload(); }, 'saved');
      }}><Field label={t('name')} name="name" maxLength={80} autoFocus autoComplete="off" /><Field label={t('phone_optional')} name="phone" type="tel" dir="ltr" required={false} maxLength={30} autoComplete="off" /><button className="primary big" disabled={busy}>{t('save')}</button></form></Modal>}
      {open && <Account key={open.id} first={open} onClose={() => setOpen(null)} changed={() => void reload()} />}
    </>
  );
}
