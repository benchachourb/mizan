import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useI18n } from '../i18n';
import { Icon } from '../icons';
import { CameraButton, CameraScan } from '../camera';
import { beep, collect, useScanner } from '../scanner';
import { Avatar, byCode, codeOf, MONEY, parseMoney, State, useDebounced, useLoad, useSession, useToast } from '../ui';
import type { Customer, Page, Product, Sale } from '../types';
import { Done, Pay } from './Pay';
import { ProductEditor, StockCount } from './Products';
import { Invoice } from './Sales';

const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export default function Pos() {
  const { t, money, number } = useI18n();
  const { me } = useSession();
  const boss = me.role !== 'cashier';
  const toast = useToast();
  const [moving] = useAutoAnimate<HTMLUListElement>({ duration: 180 });
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const late = useDebounced(q);
  const { data, error, reload } = useLoad<Page<Product>>(`products?size=200&popular=true&q=${encodeURIComponent(late)}`);
  const customers = useLoad<Customer[]>('customers');
  const [cart, setCart] = useState<{ product: Product; qty: number }[]>([]);
  const [open, setOpen] = useState(false); // the basket, on a phone
  const [discountText, setDiscount] = useState<string | null>(null); // null: the field is hidden
  const [paying, setPaying] = useState<'cash' | 'credit' | null>(null);
  const [adding, setAdding] = useState<{ name?: string; sku?: string } | null>(null);
  const [counting, setCounting] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false); // sent, but no answer: only a retry is safe
  const [done, setDone] = useState<{ sale: Sale; change: number } | null>(null);
  const [read, setRead] = useState<{ name: string; at: number } | null>(null); // the last barcode read
  const [camera, setCamera] = useState(false);
  const [invoice, setInvoice] = useState<Sale | null>(null);
  const requestId = useRef(newId());
  const search = useRef<HTMLInputElement>(null);
  const mouse = matchMedia('(pointer: fine)').matches; // on a phone, focus would open the keyboard

  useEffect(() => { if (data && !late) setCategories([...new Set(data.items.map((p) => p.category).filter(Boolean))]); }, [data, late]);

  const subtotal = cart.reduce((sum, l) => sum + l.product.price * l.qty, 0);
  const pieces = cart.reduce((sum, l) => sum + l.qty, 0);
  const discount = discountText ? parseMoney(discountText) : 0;
  const total = subtotal - (discount ?? 0);
  const valid = cart.length > 0 && discount !== null && total >= 0;
  const locked = busy || uncertain;
  const shown = data?.items.filter((p) => !category || p.category === category);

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
    if ((cart.find((l) => l.product.id === product.id)?.qty ?? 0) < product.stock) setQty(product, (n) => n + 1);
    else if (boss) setCounting(product); // the shelf has more than the app knows: correct it here
    else toast(t('insufficient_stock'), true);
  };
  const added = (product: Product) => { setAdding(null); setCounting(null); setQ(''); void reload(); if (product.stock) setQty(product, (n) => n + 1); };

  const scan = async () => { // scanners type the code, then press Enter
    const code = q.trim();
    if (!code || locked) return;
    try {
      const found = (await api<Page<Product>>(`products?size=200&q=${encodeURIComponent(code)}`)).items;
      const product = found.find((p) => p.sku === code) ?? (found.length === 1 ? found[0] : undefined);
      if (product) { addOne(product); setQ(''); } else if (!found.length) { if (boss) create(code); else toast(t('not_found'), true); }
    } catch (e) { toast(t(codeOf(e)), true); }
  };
  // The barcode reader: works wherever the cursor is, one code after the other.
  const readCode = async (code: string) => {
    if (locked || paying || adding || counting) { beep(false); toast(t('finish_first'), true); return; }
    if (done || invoice) finish(); // the next customer's first product
    try {
      const product = await byCode(code);
      if (product?.active) {
        const enough = (cart.find((l) => l.product.id === product.id)?.qty ?? 0) < product.stock;
        beep(enough); addOne(product); if (!enough) setCamera(false); setRead({ name: product.name, at: Date.now() });
      } else {
        beep(false); setCamera(false);
        if (product) toast(`${product.name}: ${t('inactive')}`, true); else if (boss) create(code); else toast(`${t('not_found')}: ${code}`, true);
      }
    } catch (e) { beep(false); toast(t(codeOf(e)), true); }
  };
  useScanner(readCode);
  useEffect(() => { const code = collect(); if (code) void readCode(code); }, []);
  const create = (text: string) => setAdding(/^\d{6,}$/.test(text) ? { sku: text } : { name: text });

  const submit = async (paid: number, customer: number | null, change: number) => {
    if (busy || !valid) return;
    setBusy(true);
    try {
      const sale = await api<Sale>('sales', {
        request_id: requestId.current, customer_id: customer, discount, paid,
        lines: cart.map((l) => ({ product_id: l.product.id, qty: l.qty })),
      });
      requestId.current = newId();
      setUncertain(false); setPaying(null); setDone({ sale, change }); setCart([]); setDiscount(null); setOpen(false);
      void reload(); void customers.reload();
    } catch (e) {
      const unknown = e instanceof ApiError && (e.status === 0 || e.status >= 500);
      setUncertain(unknown);
      if (!unknown) { toast(t(codeOf(e)), true); void reload(); }
    } finally { setBusy(false); }
  };
  const finish = () => { setDone(null); setInvoice(null); if (mouse) search.current?.focus(); };

  return (
    <div className="pos">
      <section>
        <h1 className="hidden">{t('pos')}</h1>
        <div className="row searchbar"><Icon name="search" />
          <input ref={search} className="search" type="search" autoFocus={mouse} enterKeyHint="search" value={q} placeholder={t('search_products')} aria-label={t('search_products')}
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void scan(); }} />
          <CameraButton onClick={() => { setRead(null); setCamera(true); }} />
          {boss && <button className="soft" aria-label={t('new_product')} onClick={() => setAdding({})}><Icon name="plus" /> <span>{t('new_product')}</span></button>}
        </div>
        <p className="scan-line small muted" role="status" key={read?.at}><Icon name="barcode" size={20} />{read ? <span>{t('last_read')} <b>{read.name}</b></span> : t('scan_ready')}</p>
        {categories.length > 1 && <div className="chips" role="group" aria-label={t('category')}>
          {['', ...categories].map((c) => <button key={c} aria-pressed={c === category} onClick={() => setCategory(c)}>{c || t('everything')}</button>)}</div>}
        <State data={data} error={error} />
        {data && !data.items.length && <div className="card empty"><Avatar text="+" />
          <h2>{late ? `${t('no_result')} «${late}»` : t('no_products')}</h2>
          {boss ? <button className="primary big" onClick={() => create(late)}><Icon name="plus" /> {t(late ? 'add_it' : 'first_product')}</button> : <p className="muted">{t('ask_owner')}</p>}</div>}
        <div className="grid">
          {shown?.map((p) => {
            const qty = cart.find((l) => l.product.id === p.id)?.qty;
            return (
              <button key={p.id} className={`product${qty ? ' picked' : ''}${p.stock ? '' : ' out'}`} disabled={locked} onClick={() => addOne(p)}>
                <Avatar text={p.name} seed={p.category} /><b>{p.name}</b><strong>{money(p.price)}</strong>
                {p.stock <= p.min_stock && <small className="bad">{p.stock ? `${t('only_left')} ${number(p.stock)}` : t('out')}</small>}
                {qty && <span key={qty} className="count">{number(qty)}</span>}
              </button>);
          })}
        </div>
      </section>
      <aside className={open ? 'card cart open' : 'card cart'} aria-label={t('cart')}>
        <div className="row between"><h2>{t('cart')} {pieces > 0 && <span className="tag">{number(pieces)}</span>}</h2>
          <button className="ghost only-phone" aria-label={t('close')} onClick={() => setOpen(false)}><Icon name="close" /></button></div>
        {!cart.length && <div className="empty muted"><Icon name="sell" size={44} /><p>{t('empty_cart')}</p></div>}
        <ul ref={moving}>{cart.map(({ product: p, qty }) => (
          <li key={p.id}><div><b>{p.name}</b><small className="muted">{money(p.price * qty)}</small></div>
            <div className="row stepper">
              <button disabled={locked} aria-label={`− ${p.name}`} onClick={() => setQty(p, (n) => n - 1)}>{qty > 1 ? '−' : <Icon name="trash" size={18} />}</button>
              <input inputMode="numeric" aria-label={`${t('qty')} ${p.name}`} disabled={locked} value={qty} onFocus={(e) => e.target.select()}
                onChange={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n > 0) setQty(p, () => n); }} />
              <button disabled={locked} aria-label={`+ ${p.name}`} onClick={() => addOne(p)}>+</button>
            </div></li>))}
        </ul>
        {cart.length > 0 && <>
          {discountText === null ? <button className="link" onClick={() => setDiscount('')}>{t('add_discount')}</button>
            : <label className="field"><span>{t('discount')}</span><input {...MONEY} autoFocus disabled={locked} value={discountText} placeholder="0" onChange={(e) => setDiscount(e.target.value)} /></label>}
          <p className="row between total"><span>{t('total')}</span><strong key={total} className="changed">{money(Math.max(0, total))}</strong></p>
          <div className="pay"><button className="primary big" disabled={!valid || locked} onClick={() => setPaying('cash')}><Icon name="cash" /> {t('cash')}</button>
            <button className="credit big" disabled={!valid || locked} onClick={() => setPaying('credit')}><Icon name="book" /> {t('credit')}</button></div>
        </>}
      </aside>
      {pieces > 0 && !open && <button className="primary basket" onClick={() => setOpen(true)}><span className="count">{number(pieces)}</span><b>{t('see_cart')}</b><strong>{money(Math.max(0, total))}</strong></button>}
      {paying && <Pay total={total} first={paying} customers={customers.data ?? []} busy={busy} uncertain={uncertain} submit={submit} onClose={() => { if (!locked) setPaying(null); }} />}
      {done && !invoice && <Done sale={done.sale} change={done.change} onClose={finish} onInvoice={() => setInvoice(done.sale)} />}
      {invoice && <Invoice sale={invoice} onClose={finish} />}
      {camera && <CameraScan onClose={() => setCamera(false)}>{read && <p key={read.at} className="changed"><b>{read.name}</b> · {t('total')} <b>{money(Math.max(0, total))}</b></p>}</CameraScan>}
      {adding && <ProductEditor start={adding} categories={categories} onClose={() => setAdding(null)} onSaved={added} />}
      {counting && <StockCount product={counting} onClose={() => setCounting(null)} onSaved={added} />}
    </div>
  );
}
