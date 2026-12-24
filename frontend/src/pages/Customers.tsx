import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Field, formText, Modal, MONEY, moneyText, parseMoney, State, Table, useAction, useDebounced, useLoad } from '../ui';
import type { Customer, Entry } from '../types';

function Account({ first, onClose, changed }: { first: Customer; onClose: () => void; changed: () => void }) {
  const { t, money, time } = useI18n();
  const [customer, setCustomer] = useState(first);
  const { busy, run } = useAction();
  const { data, error, reload } = useLoad<Entry[]>(`customers/${customer.id}/ledger`);
  return (
    <Modal title={customer.name} onClose={onClose} wide>
      <p className="row between total"><span>{t('owes')}</span><strong>{money(customer.balance)}</strong></p>
      {customer.balance > 0 && <form key={customer.balance} className="row end" onSubmit={(e) => {
        const f = formText(e);
        void run(async () => { setCustomer(await api<Customer>(`customers/${customer.id}/pay`, { amount: parseMoney(f.amount!), note: f.note })); changed(); await reload(); }, 'saved');
      }}>
        <Field label={t('amount')} name="amount" {...MONEY} defaultValue={moneyText(customer.balance)} />
        <Field label={t('note')} name="note" required={false} maxLength={200} />
        <button className="primary" disabled={busy}>{t('pay')}</button>
      </form>}
      <State data={data} error={error} />
      {data && <div className="scroll"><Table head={[t('date'), t('type'), t('amount'), t('note')]} empty={!data.length}>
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
  const { data, error, reload } = useLoad<Customer[]>(`customers?q=${encodeURIComponent(useDebounced(q))}`);
  return (
    <>
      <div className="row between"><h1>{t('customers')}</h1><button className="primary" onClick={() => setAdding(true)}>+ {t('add')}</button></div>
      <div className="row filters"><input type="search" placeholder={t('search')} aria-label={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <State data={data} error={error} />
      {data && <section className="card"><Table head={[t('name'), t('phone'), t('owes'), '']} empty={!data.length}>
        {data.map((c) => <tr key={c.id}><td><b>{c.name}</b></td><td><bdi>{c.phone}</bdi></td><td className={c.balance > 0 ? 'bad' : ''}><bdi>{money(c.balance)}</bdi></td><td><button className="link" onClick={() => setOpen(c)}>{t('history')}</button></td></tr>)}
      </Table></section>}
      {adding && <Modal title={t('add')} onClose={() => setAdding(false)}><form className="form" onSubmit={(e) => {
        const f = formText(e);
        void run(async () => { await api('customers', f); setAdding(false); await reload(); }, 'saved');
      }}><Field label={t('name')} name="name" maxLength={80} /><Field label={t('phone')} name="phone" type="tel" dir="ltr" required={false} maxLength={30} /><button className="primary" disabled={busy}>{t('save')}</button></form></Modal>}
      {open && <Account first={open} onClose={() => setOpen(null)} changed={() => void reload()} />}
    </>
  );
}
