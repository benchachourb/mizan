import { useState } from 'react';
import { Bars, DailyChart } from '../chart';
import { useI18n } from '../i18n';
import { State, Table, useLoad } from '../ui';
import type { Report } from '../types';

function Tile({ label, value, now, before }: { label: string; value: string; now?: number; before?: number }) {
  const { t, number } = useI18n();
  const change = now !== undefined && before ? (100 * (now - before)) / Math.abs(before) : null;
  return (
    <div className="card tile">
      <span className="muted">{label}</span><strong>{value}</strong>
      {change !== null && <small title={t('vs_previous')}><b className={change < 0 ? 'bad' : 'good'}>{change < 0 ? '▼' : '▲'} {number(Math.abs(change), 1)}%</b> {t('vs_previous')}</small>}
    </div>
  );
}

export default function Dashboard() {
  const { t, money, number } = useI18n();
  const whole = (cents: number) => money(Math.round(cents / 100) * 100);
  const [days, setDays] = useState(30);
  const { data, error } = useLoad<Report>(`reports?days=${days}`);
  const average = (x: { revenue: number; count: number }) => (x.count ? Math.round(x.revenue / x.count) : 0);
  return (
    <>
      <div className="row between"><h1>{t('dashboard')}</h1>
        <div className="row segments">{[7, 30, 90].map((n) => <button key={n} aria-pressed={n === days} onClick={() => setDays(n)}>{n} {t('days')}</button>)}</div>
      </div>
      <State data={data} error={error} />
      {data && <>
        <div className="tiles">
          <Tile label={t('revenue')} value={whole(data.current.revenue)} now={data.current.revenue} before={data.previous.revenue} />
          <Tile label={t('profit')} value={whole(data.current.profit)} now={data.current.profit} before={data.previous.profit} />
          <Tile label={t('invoices')} value={number(data.current.count)} now={data.current.count} before={data.previous.count} />
          <Tile label={t('basket')} value={whole(average(data.current))} now={average(data.current)} before={average(data.previous)} />
          <Tile label={t('debt')} value={whole(data.debt)} />
          <Tile label={t('stock_value')} value={whole(data.stock_value)} />
        </div>
        <DailyChart days={data.daily} />
        <div className="columns">
          <Bars title={t('best')} note={t('before_discount')} rows={data.top_products} />
          <Bars title={t('categories')} note={t('before_discount')} rows={data.categories} />
        </div>
        <section className="card"><h2>{t('restock')}</h2><p className="muted small">{t('restock_note')}</p>
          <Table head={[t('name'), t('stock'), t('days_left'), t('order')]} empty={!data.restock.length}>
            {data.restock.map((r) => <tr key={r.id}><td>{r.name}</td><td>{number(r.stock)}</td>
              <td>{r.days_left === null ? '—' : <span className={r.days_left < 3 ? 'tag bad' : 'tag'}>{r.days_left < 3 && '⚠ '}{number(r.days_left, 1)} {t('days')}</span>}</td><td><b>{number(r.order)}</b></td></tr>)}
          </Table>
        </section>
      </>}
    </>
  );
}
