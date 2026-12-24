import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Icon } from '../icons';
import { Avatar, codeOf, Modal, MONEY, moneyText, parseMoney, useToast } from '../ui';
import type { Customer, Sale } from '../types';

/** What people usually hand over: the next multiples of the common notes. */
function notes(total: number): number[] {
  return [...new Set([20000, 50000, 100000, 200000].map((note) => Math.ceil(total / note) * note))].filter((n) => n > total).slice(0, 3);
}

export function Pay({ total, first, customers, busy, uncertain, submit, onClose }: {
  total: number; first: 'cash' | 'credit'; customers: Customer[]; busy: boolean; uncertain: boolean; onClose: () => void;
  submit: (paid: number, customer: number | null, change: number) => Promise<void>;
}) {
  const { t, money } = useI18n();
  const toast = useToast();
  const [way, setWay] = useState(first);
  const [given, setGiven] = useState('');
  const [part, setPart] = useState('');
  const [q, setQ] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [adding, setAdding] = useState(false);
  const locked = busy || uncertain;

  const cash = given ? parseMoney(given) : total;
  const paidNow = part ? parseMoney(part) : 0;
  const name = q.trim();
  const found = customers.filter((c) => c.name.includes(name) || c.phone.replace(/\s/g, '').includes(name.replace(/\s/g, '') || '-')).slice(0, 6);
  const ready = way === 'cash' ? cash !== null && cash >= total : !!customer && paidNow !== null && paidNow < total;

  const add = async () => {
    setAdding(true);
    try { setCustomer(await api<Customer>('customers', { name })); } catch (e) { toast(t(codeOf(e)), true); } finally { setAdding(false); }
  };
  const confirm = () => (way === 'cash' ? submit(total, null, (cash ?? total) - total) : submit(paidNow ?? 0, customer!.id, 0));

  return (
    <Modal title={t('payment_step')} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (ready) void confirm(); }}>
        <p className="amount"><span className="muted">{t('to_pay')}</span><strong>{money(total)}</strong></p>
        <fieldset disabled={locked}>
          <div className="ways">{(['cash', 'credit'] as const).map((w) => <button type="button" key={w} aria-pressed={w === way} onClick={() => setWay(w)}><Icon name={w === 'cash' ? 'cash' : 'book'} /> {t(w)}</button>)}</div>
          {way === 'cash' ? <>
            <label className="field"><span>{t('given')}</span><input {...MONEY} value={given} placeholder={moneyText(total)} onChange={(e) => setGiven(e.target.value)} /></label>
            <div className="chips wrap"><button type="button" aria-pressed={!given} onClick={() => setGiven('')}>{t('exact')}</button>
              {notes(total).map((n) => <button type="button" key={n} aria-pressed={cash === n} onClick={() => setGiven(moneyText(n))}>{money(n)}</button>)}</div>
            {cash !== null && cash > total && <p className="change"><span>{t('give_back')}</span><strong>{money(cash - total)}</strong></p>}
            {cash !== null && cash < total && <p className="notice">{t('missing')} {money(total - cash)}. <button type="button" className="link" onClick={() => { setPart(given); setWay('credit'); }}>{t('rest_on_credit')}</button></p>}
          </> : customer ? <>
            <div className="person"><Avatar text={customer.name} /><div><b>{customer.name}</b>{customer.balance > 0 && <small className="muted">{t('owes_before')} {money(customer.balance)}</small>}</div>
              <button type="button" className="link" onClick={() => setCustomer(null)}>{t('other')}</button></div>
            <label className="field"><span>{t('paid_now')}</span><input {...MONEY} value={part} placeholder="0" onChange={(e) => setPart(e.target.value)} /></label>
            {paidNow !== null && paidNow < total && <p className="change owed"><span>{t('written_on_credit')}</span><strong>{money(total - paidNow)}</strong></p>}
          </> : <>
            <label className="field"><span>{t('who')}</span><input type="search" value={q} maxLength={80} placeholder={t('customer_name')} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} /></label>
            <div className="people">{found.map((c) => <button type="button" key={c.id} onClick={() => setCustomer(c)}><Avatar text={c.name} /><b>{c.name}</b>{c.balance > 0 && <small className="muted">{money(c.balance)}</small>}</button>)}
              {name && !customers.some((c) => c.name === name) && <button type="button" disabled={adding} onClick={() => void add()}><Avatar text="+" /><b>{t('add_customer')} «{name}»</b></button>}</div>
          </>}
        </fieldset>
        {uncertain && <p className="alert" role="alert">{t('uncertain')}</p>}
        <button className={way === 'credit' ? 'credit big' : 'primary big'} disabled={!ready || busy}>{t(uncertain ? 'retry' : way === 'credit' ? 'charge_credit' : 'charge')}</button>
      </form>
    </Modal>
  );
}

export function Done({ sale, change, onClose, onInvoice }: { sale: Sale; change: number; onClose: () => void; onInvoice: () => void }) {
  const { t, money } = useI18n();
  return (
    <Modal title={t('sale_done')} onClose={onClose}>
      <div className="done"><i><Icon name="check" size={44} /></i>
        {change > 0 ? <p className="change"><span>{t('give_back')}</span><strong>{money(change)}</strong></p>
          : sale.paid < sale.total ? <p className="change owed"><span>{t('credit')} · {sale.customer}</span><strong>{money(sale.total - sale.paid)}</strong></p>
            : <p className="amount"><strong>{money(sale.total)}</strong></p>}
        <button className="primary big" autoFocus onClick={onClose}>{t('new_sale')}</button>
        <button className="ghost" onClick={onInvoice}>{t('see_invoice')}</button></div>
    </Modal>
  );
}
