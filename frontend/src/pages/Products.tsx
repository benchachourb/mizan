import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Field, formText, Modal, MONEY, moneyText, Pager, parseMoney, State, Table, useAction, useDebounced, useLoad } from '../ui';
import type { Move, Page, Product } from '../types';

function Editor({ product, onDone }: { product?: Product; onDone: (saved: boolean) => void }) {
  const { t } = useI18n();
  const { busy, run } = useAction();
  return (
    <Modal title={product ? product.name : t('add')} onClose={() => onDone(false)}>
      <form className="form" onSubmit={(e) => {
        const f = formText(e);
        void run(async () => {
          await api(product ? `products/${product.id}` : 'products', {
            sku: f.sku, name: f.name, category: f.category, cost: parseMoney(f.cost!), price: parseMoney(f.price!),
            tax_rate: Number(f.tax_rate), min_stock: Number(f.min_stock), active: !!f.active,
          }, product ? 'PUT' : 'POST');
          onDone(true);
        }, 'saved');
      }}>
        <Field label={t('name')} name="name" defaultValue={product?.name} maxLength={120} />
        <Field label={t('sku')} name="sku" defaultValue={product?.sku} maxLength={40} dir="ltr" />
        <Field label={t('category')} name="category" defaultValue={product?.category} maxLength={60} />
        <Field label={t('cost')} name="cost" {...MONEY} defaultValue={product && moneyText(product.cost ?? 0)} />
        <Field label={t('price')} name="price" {...MONEY} defaultValue={product && moneyText(product.price)} />
        <label className="field"><span>{t('vat')}</span><select name="tax_rate" defaultValue={product?.tax_rate ?? 19}>{[19, 9, 0].map((n) => <option key={n} value={n}>{n}%</option>)}</select></label>
        <Field label={t('min_stock')} name="min_stock" type="number" min={0} max={100000} defaultValue={product?.min_stock ?? 5} />
        <label className="row"><input type="checkbox" name="active" defaultChecked={product?.active ?? true} /> {t('active')}</label>
        <button className="primary" disabled={busy}>{t('save')}</button>
      </form>
    </Modal>
  );
}

function History({ product, onClose, changed }: { product: Product; onClose: () => void; changed: () => void }) {
  const { t, number, time } = useI18n();
  const { busy, run } = useAction();
  const { data, error, reload } = useLoad<Move[]>(`products/${product.id}/moves`);
  return (
    <Modal title={`${t('history')}: ${product.name}`} onClose={onClose} wide>
      <form className="row end" onSubmit={(e) => {
        const f = formText(e), form = e.currentTarget;
        void run(async () => { await api(`products/${product.id}/adjust`, { delta: Number(f.delta), note: f.note }); form.reset(); changed(); await reload(); }, 'saved');
      }}>
        <Field label={t('change')} name="delta" type="number" min={-100000} max={100000} />
        <Field label={t('note')} name="note" maxLength={200} />
        <button disabled={busy}>{t('adjust')}</button>
      </form>
      <State data={data} error={error} />
      {data && <div className="scroll"><Table head={[t('date'), t('type'), t('qty'), t('stock'), t('note'), t('seller')]} empty={!data.length}>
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
  const { data, error, reload } = useLoad<Page<Product>>(`products?q=${encodeURIComponent(useDebounced(q))}&low=${low}&all=${all}&page=${page}`);
  return (
    <>
      <div className="row between"><h1>{t('products')}</h1><button className="primary" onClick={() => setEdit('new')}>+ {t('add')}</button></div>
      <div className="row filters">
        <input type="search" placeholder={t('search')} aria-label={t('search')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <label><input type="checkbox" checked={low} onChange={(e) => { setLow(e.target.checked); setPage(1); }} /> {t('low_only')}</label>
        <label><input type="checkbox" checked={all} onChange={(e) => { setAll(e.target.checked); setPage(1); }} /> {t('show_inactive')}</label>
      </div>
      <State data={data} error={error} />
      {data && <section className="card"><Table head={[t('name'), t('category'), t('cost'), t('price'), t('stock'), '']} empty={!data.items.length}>
        {data.items.map((p) => <tr key={p.id} className={p.active ? '' : 'muted'}>
          <td><b>{p.name}</b><br /><small className="muted"><bdi>{p.sku}</bdi></small></td><td>{p.category}</td><td>{money(p.cost ?? 0)}</td><td>{money(p.price)}</td>
          <td><span className={p.stock <= p.min_stock ? 'tag bad' : 'tag'}>{p.stock <= p.min_stock && '⚠ '}{number(p.stock)}</span></td>
          <td><button className="link" onClick={() => setEdit(p)}>{t('edit')}</button> <button className="link" onClick={() => setHistory(p)}>{t('history')}</button></td></tr>)}
      </Table><Pager page={page} size={50} total={data.total} go={setPage} /></section>}
      {edit && <Editor product={edit === 'new' ? undefined : edit} onDone={(saved) => { setEdit(null); if (saved) void reload(); }} />}
      {history && <History product={history} onClose={() => setHistory(null)} changed={() => void reload()} />}
    </>
  );
}
