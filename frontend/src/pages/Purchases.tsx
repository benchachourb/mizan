import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Icon } from '../icons';
import { CameraButton, CameraScan } from '../camera';
import { beep, useScanner } from '../scanner';
import { byCode, codeOf, Field, formText, Modal, MONEY, moneyText, parseMoney, State, Table, useAction, useDebounced, useLoad, useToast } from '../ui';
import type { Page, Product, Purchase } from '../types';

function Editor({ onDone }: { onDone: (saved: boolean) => void }) {
  const { t, money } = useI18n();
  const { busy, run } = useAction();
  const [q, setQ] = useState('');
  const [lines, setLines] = useState<{ product: Product; qty: string; cost: string }[]>([]);
  const found = useLoad<Page<Product>>(`products?size=8&q=${encodeURIComponent(useDebounced(q))}`);
  const change = (i: number, part: { qty?: string; cost?: string }) => setLines(lines.map((l, n) => (n === i ? { ...l, ...part } : l)));
  const [camera, setCamera] = useState(false), [read, setRead] = useState('');
  const toast = useToast();
  useScanner(async (code) => { // each reading is one more piece received
    try {
      const p = await byCode(code);
      beep(!!p); setRead(p?.name ?? '');
      if (!p) { toast(`${t('not_found')}: ${code}`, true); return; }
      setLines((old) => (old.some((l) => l.product.id === p.id) ? old.map((l) => (l.product.id === p.id ? { ...l, qty: String((Number(l.qty) || 0) + 1) } : l))
        : [...old, { product: p, qty: '1', cost: moneyText(p.cost ?? 0) }]));
    } catch (e) { beep(false); toast(t(codeOf(e)), true); }
  });
  const total = lines.reduce((sum, l) => sum + (Number(l.qty) || 0) * (parseMoney(l.cost) ?? 0), 0);
  return (
    <Modal title={t('new_purchase')} onClose={() => onDone(false)} wide>
      <form className="form" onSubmit={(e) => {
        const f = formText(e);
        void run(async () => {
          await api('purchases', { supplier: f.supplier, lines: lines.map((l) => ({ product_id: l.product.id, qty: Number(l.qty), unit_cost: parseMoney(l.cost) })) });
          onDone(true);
        }, 'saved');
      }}>
        <Field label={t('supplier')} name="supplier" maxLength={80} />
        <div className="row searchbar plain"><input type="search" value={q} placeholder={t('search')} aria-label={t('search')} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} /><CameraButton onClick={() => setCamera(true)} /></div>
        <div className="chips wrap">{found.data?.items.filter((p) => !lines.some((l) => l.product.id === p.id)).map((p) =>
          <button type="button" key={p.id} onClick={() => setLines([...lines, { product: p, qty: '1', cost: moneyText(p.cost ?? 0) }])}>+ {p.name}</button>)}</div>
        {lines.map((l, i) => <div key={l.product.id} className="row end line"><b>{l.product.name}</b>
          <Field label={t('qty')} type="number" min={1} max={100000} value={l.qty} onChange={(e) => change(i, { qty: e.target.value })} />
          <Field label={t('unit_cost')} {...MONEY} value={l.cost} onChange={(e) => change(i, { cost: e.target.value })} />
          <button type="button" className="ghost" aria-label={`${t('remove')} ${l.product.name}`} onClick={() => setLines(lines.filter((_, n) => n !== i))}><Icon name="close" /></button></div>)}
        <p className="row between total"><span>{t('total')}</span><strong>{money(total)}</strong></p>
        <button className="primary" disabled={busy || !lines.length}>{t('save')}</button>
      </form>
      {camera && <CameraScan onClose={() => setCamera(false)}>{read && <p>{t('last_read')} <b>{read}</b> × {lines.find((l) => l.product.name === read)?.qty}</p>}</CameraScan>}
    </Modal>
  );
}

export default function Purchases() {
  const { t, money, number, time } = useI18n();
  const [adding, setAdding] = useState(false);
  const { data, error, reload } = useLoad<Purchase[]>('purchases');
  return (
    <>
      <div className="row between"><h1>{t('purchases')}</h1><button className="primary" onClick={() => setAdding(true)}><Icon name="plus" /> {t('new_purchase')}</button></div>
      <State data={data} error={error} />
      {data && <section className="card"><Table head={[t('date'), t('supplier'), t('items'), t('total')]} empty={!data.length}>
        {data.map((p) => <tr key={p.id}><td>{time(p.created)}</td><td>{p.supplier}</td>
          <td><details><summary>{number(p.lines.length)}</summary>{p.lines.map((l, i) => <div key={i}>{l.name} × {number(l.qty)} — {money(l.unit_cost)}</div>)}</details></td><td><b>{money(p.total)}</b></td></tr>)}
      </Table></section>}
      {adding && <Editor onDone={(saved) => { setAdding(false); if (saved) void reload(); }} />}
    </>
  );
}
