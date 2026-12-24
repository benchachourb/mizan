import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Modal, Pager, State, Table, useAction, useLoad, useSession } from '../ui';
import type { Page, Sale, SaleRow } from '../types';

export function Invoice({ sale, onClose, onRefund }: { sale: Sale; onClose: () => void; onRefund?: () => void }) {
  const { t, money, number, time } = useI18n();
  const { me } = useSession();
  const vat = sale.lines.some((l) => l.tax_rate);
  return (
    <Modal title={`${t('invoice')} #${sale.number}`} onClose={onClose}>
      <article className="invoice">
        <div className="row between"><div><h3>{me.shop.name}</h3><small>{me.shop.address}<br /><bdi>{me.shop.phone}</bdi>{me.shop.tax_id && <><br />{t('tax_id')}: {me.shop.tax_id}</>}</small></div>
          <div><b>{t('invoice')} #{sale.number}</b><br /><small>{time(sale.created)}<br />{sale.customer ?? t('walk_in')}</small></div></div>
        {sale.refunded && <p className="tag bad">{t('refunded')}</p>}
        <Table head={[t('name'), t('qty'), t('unit_price'), ...(vat ? [t('vat')] : []), t('total')]}>
          {sale.lines.map((l, i) => <tr key={i}><td>{l.name}</td><td>{number(l.qty)}</td><td>{money(l.price)}</td>{vat && <td>{l.tax_rate}%</td>}<td>{money(l.price * l.qty)}</td></tr>)}
        </Table>
        {([['subtotal', sale.subtotal], ['discount', sale.discount], ['tax', sale.tax], ['paid', sale.paid], ['left', sale.total - sale.paid]] as const)
          .filter(([key, v]) => v || key === 'subtotal' || key === 'paid').map(([key, v]) => <p key={key} className="row between"><span>{t(key)}</span><span>{money(v)}</span></p>)}
        <p className="row between total"><span>{t('total')}</span><strong>{money(sale.total)}</strong></p>
      </article>
      <footer className="row"><button className="primary" onClick={() => print()}>{t('print')}</button>
        {onRefund && !sale.refunded && <button className="danger" onClick={onRefund}>{t('refund')}</button>}</footer>
    </Modal>
  );
}

export default function Sales() {
  const { t, money, time, number } = useI18n();
  const { me } = useSession();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Sale | null>(null);
  const { run } = useAction();
  const range = new URLSearchParams({ ...(start && { start }), ...(end && { end }) }).toString();
  const { data, error, reload } = useLoad<Page<SaleRow>>(`sales?page=${page}&${range}`);
  const boss = me.role !== 'cashier';
  const refund = () => confirm(t('confirm_refund')) && void run(async () => { setOpen(await api<Sale>(`sales/${open!.id}/refund`, {})); await reload(); }, 'refunded');
  return (
    <>
      <div className="row between"><h1>{t('sales')}</h1>{boss && <a className="button" href={`/api/sales.csv?${range}`}>{t('export')}</a>}</div>
      <div className="row filters">
        <label>{t('from')} <input type="date" value={start} onChange={(e) => { setStart(e.target.value); setPage(1); }} /></label>
        <label>{t('to')} <input type="date" value={end} onChange={(e) => { setEnd(e.target.value); setPage(1); }} /></label>
        {data && <span className="muted">{number(data.total)} {t('invoice')}</span>}
      </div>
      <State data={data} error={error} />
      {data && <section className="card"><Table head={['#', t('date'), t('seller'), t('customer'), t('total'), t('status')]} empty={!data.items.length}>
        {data.items.map((s) => <tr key={s.id}>
          <td><button className="link" onClick={() => void run(async () => setOpen(await api<Sale>(`sales/${s.id}`)))}>#{s.number}</button></td>
          <td>{time(s.created)}</td><td>{s.user}</td><td>{s.customer ?? '—'}</td><td><b>{money(s.total)}</b></td>
          <td>{s.refunded ? <span className="tag bad">{t('refunded')}</span> : <span className={s.paid < s.total ? 'tag owed' : 'tag'}>{t(s.paid < s.total ? 'credit' : 'paid_full')}</span>}</td></tr>)}
      </Table><Pager page={page} size={30} total={data.total} go={setPage} /></section>}
      {open && <Invoice sale={open} onClose={() => setOpen(null)} onRefund={boss ? refund : undefined} />}
    </>
  );
}
