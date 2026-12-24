import { useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useI18n } from '../i18n';
import { codeOf, MONEY, moneyText, parseMoney, State, useDebounced, useLoad, useToast } from '../ui';
import type { Customer, Page, Product, Sale } from '../types';
import { Invoice } from './Sales';

const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export default function Pos() {
  const { t, money, number } = useI18n();
  const toast = useToast();
  const [q, setQ] = useState('');
  const late = useDebounced(q);
  const { data, error, reload } = useLoad<Page<Product>>(`products?size=60&q=${encodeURIComponent(late)}`);
  const customers = useLoad<Customer[]>('customers');
  const [cart, setCart] = useState<{ product: Product; qty: number }[]>([]);
  const [discountText, setDiscount] = useState('');
  const [paidText, setPaid] = useState<string | null>(null); // null: paid in full
  const [customer, setCustomer] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false); // sent, but no answer: only a retry is safe
  const [done, setDone] = useState<Sale | null>(null);
  const requestId = useRef(newId());
  const search = useRef<HTMLInputElement>(null);

  const subtotal = cart.reduce((sum, l) => sum + l.product.price * l.qty, 0);
  const discount = discountText ? parseMoney(discountText) : 0;
  const total = subtotal - (discount ?? 0);
  const paid = paidText === null ? total : parseMoney(paidText);
  const valid = cart.length > 0 && discount !== null && paid !== null && total >= 0;
  const locked = busy || uncertain;

  const setQty = (product: Product, change: (qty: number) => number) => {
    if (locked) return;
    setCart((old) => {
      const line = old.find((l) => l.product.id === product.id);
      const qty = Math.min(product.stock, change(line?.qty ?? 0));
      if (qty < 1) return old.filter((l) => l !== line);
      return line ? old.map((l) => (l === line ? { product, qty } : l)) : [...old, { product, qty }];
    });
  };
  const addOne = (product: Product) => {
    if ((cart.find((l) => l.product.id === product.id)?.qty ?? 0) >= product.stock) toast(t('insufficient_stock'), true);
    else setQty(product, (n) => n + 1);
  };

  const scan = async () => { // scanners type the code, then press Enter
    const code = q.trim();
    if (!code || locked) return;
    try {
      const found = (await api<Page<Product>>(`products?size=200&q=${encodeURIComponent(code)}`)).items;
      const product = found.find((p) => p.sku === code) ?? (found.length === 1 ? found[0] : undefined);
      if (product) { addOne(product); setQ(''); } else if (!found.length) toast(t('not_found'), true);
    } catch (e) { toast(t(codeOf(e)), true); }
  };

  const submit = async () => {
    if (busy || !valid) return;
    setBusy(true);
    try {
      const sale = await api<Sale>('sales', {
        request_id: requestId.current, customer_id: customer ? Number(customer) : null, discount, paid,
        lines: cart.map((l) => ({ product_id: l.product.id, qty: l.qty })),
      });
      requestId.current = newId();
      setUncertain(false); setDone(sale); setCart([]); setDiscount(''); setPaid(null); setCustomer('');
      void reload(); void customers.reload();
    } catch (e) {
      const unknown = e instanceof ApiError && (e.status === 0 || e.status >= 500);
      setUncertain(unknown);
      if (!unknown) { toast(t(codeOf(e)), true); void reload(); }
    } finally { setBusy(false); }
  };

  return (
    <div className="pos">
      <section>
        <h1>{t('pos')}</h1>
        <input ref={search} className="search" type="search" autoFocus value={q} placeholder={t('search_products')} aria-label={t('search_products')}
          onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void scan(); }} />
        <State data={data} error={error} />
        <div className="grid">
          {data?.items.map((p) => (
            <button key={p.id} className="product" disabled={!p.stock || locked} onClick={() => addOne(p)}>
              <span className="muted small">{p.category}</span><b>{p.name}</b>
              <span className="row between"><strong>{money(p.price)}</strong><small className={p.stock <= p.min_stock ? 'bad' : 'muted'}>{t('stock')} {number(p.stock)}</small></span>
            </button>
          ))}
        </div>
      </section>
      <aside className="card cart">
        <h2>{t('cart')}</h2>
        {!cart.length && <p className="muted">{t('empty_cart')}</p>}
        <ul>{cart.map(({ product: p, qty }) => (
          <li key={p.id}><div><b>{p.name}</b><small className="muted">{money(p.price * qty)}</small></div>
            <div className="row stepper">
              <button disabled={locked} aria-label={`− ${p.name}`} onClick={() => setQty(p, (n) => n - 1)}>−</button>
              <input inputMode="numeric" aria-label={`${t('qty')} ${p.name}`} disabled={locked} value={qty} onFocus={(e) => e.target.select()}
                onChange={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n > 0) setQty(p, () => n); }} />
              <button disabled={locked} aria-label={`+ ${p.name}`} onClick={() => addOne(p)}>+</button>
              <button disabled={locked} className="ghost" aria-label={`${t('remove')} ${p.name}`} onClick={() => setQty(p, () => 0)}>✕</button>
            </div></li>))}
        </ul>
        <fieldset disabled={locked}>
          <label className="field"><span>{t('customer')}</span><select value={customer} onChange={(e) => setCustomer(e.target.value)}>
            <option value="">{t('walk_in')}</option>{customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <div className="columns tight">
            <label className="field"><span>{t('discount')}</span><input {...MONEY} value={discountText} placeholder="0" onChange={(e) => setDiscount(e.target.value)} /></label>
            <label className="field"><span>{t('paid')}</span><input {...MONEY} value={paidText ?? moneyText(Math.max(0, total))} onFocus={(e) => e.target.select()} onChange={(e) => setPaid(e.target.value)} /></label>
          </div>
        </fieldset>
        {paid !== null && paid < total && <p className="row between"><span>{t('left')}</span><b className="bad">{money(total - paid)}</b></p>}
        <p className="row between total"><span>{t('total')}</span><strong>{money(Math.max(0, total))}</strong></p>
        {uncertain && <p className="alert" role="alert">{t('uncertain')}</p>}
        <button className="primary big" disabled={!valid || busy} onClick={() => void submit()}>{t(uncertain ? 'retry' : 'charge')}</button>
      </aside>
      {done && <Invoice sale={done} onClose={() => { setDone(null); search.current?.focus(); }} />}
    </div>
  );
}
