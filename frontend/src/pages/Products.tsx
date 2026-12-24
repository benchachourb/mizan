import { useRef, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Icon } from '../icons';
import { CameraButton, CameraScan } from '../camera';
import { beep, useScanner } from '../scanner';
import { Avatar, byCode, codeOf, Field, formText, Modal, MONEY, moneyText, Pager, parseMoney, State, Table, useAction, useDebounced, useLoad, useToast } from '../ui';
import type { Move, Page, Product } from '../types';

export function ProductEditor({ product, start, categories, onClose, onSaved }: {
  product?: Product; start?: { name?: string; sku?: string }; categories: string[]; onClose: () => void; onSaved: (saved: Product) => void;
}) {
  const { t } = useI18n();
  const { busy, run } = useAction();
  const sku = useRef<HTMLInputElement>(null);
  const [reader, setReader] = useState<'' | 'wait' | 'ok'>(''); // the button only shows that the page is ready: reading works without it
  const [camera, setCamera] = useState(false);
  useScanner((code) => { setCamera(false); sku.current!.value = code; setReader('ok'); beep(true); });
  return (
    <Modal title={product ? product.name : t('new_product')} onClose={onClose}>
      <form className="form" onSubmit={(e) => {
        const f = formText(e);
        void run(async () => onSaved(await api<Product>(product ? `products/${product.id}` : 'products', {
          name: f.name, price: parseMoney(f.price!), cost: f.cost ? parseMoney(f.cost) : 0, sku: f.sku, category: f.category,
          tax_rate: Number(f.tax_rate), min_stock: Number(f.min_stock), ...(product ? { active: !!f.active } : { stock: Number(f.stock) }),
        }, product ? 'PUT' : 'POST')), 'saved');
      }}>
        <div className="barcode"><Field ref={sku} label={t('sku')} name="sku" defaultValue={product?.sku ?? start?.sku} maxLength={40} dir="ltr" required={false} autoComplete="off" />
          <CameraButton label={t('by_camera')} onClick={() => setCamera(true)} />
          <button type="button" className="soft" aria-pressed={reader === 'wait'} onClick={(e) => { e.currentTarget.focus(); setReader('wait'); }}><Icon name="barcode" /> {t('scan_it')}</button>
          <p className={reader === 'ok' ? 'small good' : 'small muted'} role="status">{t(reader === 'ok' ? 'scan_done' : reader === 'wait' ? 'scan_wait' : 'scan_hint')}</p></div>
        <Field label={t('product_name')} name="name" defaultValue={product?.name ?? start?.name} maxLength={120} autoFocus autoComplete="off" />
        <div className="columns tight"><Field label={t('price')} name="price" {...MONEY} defaultValue={product && moneyText(product.price)} />
          {!product && <Field label={t('how_many')} name="stock" type="number" inputMode="numeric" min={0} max={100000} />}
          <Field label={t('cost')} name="cost" {...MONEY} required={false} defaultValue={product?.cost ? moneyText(product.cost) : ''} /></div>
        <details><summary>{t('more_options')}</summary><div className="form">
          <Field label={t('category')} name="category" defaultValue={product?.category} maxLength={60} required={false} list="categories" autoComplete="off" />
          <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          <Field label={t('min_stock')} name="min_stock" type="number" inputMode="numeric" min={0} max={100000} defaultValue={product?.min_stock ?? 3} />
          <label className="field"><span>{t('vat')}</span><select name="tax_rate" defaultValue={product?.tax_rate ?? 0}>{[0, 9, 19].map((n) => <option key={n} value={n}>{n ? `${n}%` : t('no_vat')}</option>)}</select></label>
          {product && <label className="row"><input type="checkbox" name="active" defaultChecked={product.active} /> {t('active')}</label>}
        </div></details>
        <button className="primary big" disabled={busy}>{t('save')}</button>
      </form>
      {camera && <CameraScan onClose={() => setCamera(false)} />}
    </Modal>
  );
}

function CountForm({ product, onSaved }: { product: Product; onSaved: (saved: Product) => void }) {
  const { t } = useI18n();
  const { busy, run } = useAction();
  return (
    <form className="form" onSubmit={(e) => {
      const delta = Number(formText(e).count) - product.stock;
      void run(async () => onSaved(delta ? await api<Product>(`products/${product.id}/adjust`, { delta, note: t('counted') }) : product), 'saved');
    }}>
      <Field label={t('count_now')} name="count" type="number" inputMode="numeric" min={0} max={100000} autoFocus placeholder={String(product.stock)} />
      <button className="primary big" disabled={busy}>{t('save')}</button>
    </form>
  );
}

export function StockCount({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: (saved: Product) => void }) {
  const { t, number } = useI18n();
  return <Modal title={product.name} onClose={onClose}><p className="notice">{t('app_says')} {number(product.stock)}. {t('count_help')}</p><CountForm product={product} onSaved={onSaved} /></Modal>;
}

function History({ product, onClose, changed }: { product: Product; onClose: () => void; changed: () => void }) {
  const { t, number, time } = useI18n();
  const { data, error } = useLoad<Move[]>(`products/${product.id}/moves`);
  return (
    <Modal title={product.name} onClose={onClose} wide>
      <p className="amount"><span className="muted">{t('in_stock')}</span><strong>{number(product.stock)}</strong></p>
      <CountForm product={product} onSaved={() => { changed(); onClose(); }} />
      <h3>{t('history')}</h3>
      <State data={data} error={error} />
      {data && <div className="scroll" tabIndex={0} role="region" aria-label={t('details_table')}><Table head={[t('date'), t('type'), t('qty'), t('stock'), t('note'), t('seller')]} empty={!data.length}>
        {data.map((m) => <tr key={m.id}><td>{time(m.created)}</td><td>{t(m.kind)}</td><td><bdi className={m.qty < 0 ? 'bad' : 'good'}>{m.qty > 0 && '+'}{number(m.qty)}</bdi></td><td>{number(m.balance)}</td><td>{m.note}</td><td>{m.user}</td></tr>)}
      </Table></div>}
    </Modal>
  );
}

export default function Products() {
  const { t, money, number } = useI18n();
  const [q, setQ] = useState('');
  const [low, setLow] = useState(false);
  const [all, setAll] = useState(false);
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Product | 'new' | null>(null);
  const [history, setHistory] = useState<Product | null>(null);
  const toast = useToast();
  const [code, setCode] = useState(''), [camera, setCamera] = useState(false);
  useScanner(async (read) => { // on this page a code opens the product, or a new one with its barcode filled in
    setCamera(false);
    if (history) { beep(false); return; }
    try { const found = await byCode(read); beep(!!found); setCode(read); setEdit(found ?? 'new'); } catch (e) { beep(false); toast(t(codeOf(e)), true); }
  });
  const { data, error, reload } = useLoad<Page<Product>>(`products?q=${encodeURIComponent(useDebounced(q))}&low=${low}&all=${all}&page=${page}`);
  return (
    <>
      <div className="row between"><h1>{t('products')}</h1><button className="primary" onClick={() => setEdit('new')}><Icon name="plus" /> {t('new_product')}</button></div>
      <div className="row filters">
        <input type="search" placeholder={t('search')} aria-label={t('search')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /><CameraButton onClick={() => setCamera(true)} />
        <div className="chips"><button aria-pressed={low} onClick={() => { setLow(!low); setPage(1); }}>{t('low_only')}</button>
          <button aria-pressed={all} onClick={() => { setAll(!all); setPage(1); }}>{t('show_inactive')}</button></div>
      </div>
      <State data={data} error={error} />
      {data && !data.items.length && <div className="card empty"><Avatar text="+" /><h2>{t(q || low ? 'nothing' : 'no_products')}</h2>
        {!q && !low && <button className="primary big" onClick={() => setEdit('new')}><Icon name="plus" /> {t('first_product')}</button>}</div>}
      {!!data?.items.length && <section className="card"><ul className="list">
        {data.items.map((p) => <li key={p.id} className={p.active ? '' : 'faded'}>
          <Avatar text={p.name} seed={p.category} />
          <div className="grow"><b>{p.name}</b><small className="muted">{[p.category, p.active ? '' : t('inactive')].filter(Boolean).join(' · ')}</small></div>
          <strong>{money(p.price)}</strong>
          <button className={p.stock <= p.min_stock ? 'stock bad' : 'stock'} onClick={() => setHistory(p)}><small>{t('in_stock')}</small><b>{number(p.stock)}</b></button>
          <button className="ghost" aria-label={`${t('edit')} ${p.name}`} onClick={() => setEdit(p)}><Icon name="edit" /></button></li>)}
      </ul><Pager page={page} size={50} total={data.total} go={setPage} /></section>}
      {camera && <CameraScan onClose={() => setCamera(false)} />}
      {edit && <ProductEditor product={edit === 'new' ? undefined : edit} start={{ sku: code }} categories={[...new Set(data?.items.map((p) => p.category).filter(Boolean))]} onClose={() => { setEdit(null); setCode(''); }} onSaved={() => { setEdit(null); setCode(''); void reload(); }} />}
      {history && <History product={history} onClose={() => setHistory(null)} changed={() => void reload()} />}
    </>
  );
}
