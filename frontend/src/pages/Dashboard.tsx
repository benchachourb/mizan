import { useState } from 'react';
import { api } from '../api';
import { Bars, DailyChart } from '../chart';
import { useI18n } from '../i18n';
import { Icon, type IconName } from '../icons';
import { State, Table, useAction, useLoad, useSession } from '../ui';
import type { Product, Report } from '../types';
import { ProductEditor } from './Products';

function Tile({ label, value, now, before, note }: { label: string; value: string; now?: number; before?: number; note?: string }) {
  const { t, number } = useI18n();
  const change = now !== undefined && before ? (100 * (now - before)) / Math.abs(before) : null;
  return (
    <div className="card tile">
      <span className="muted">{label}</span><strong>{value}</strong>
      {note && <small>{note}</small>}
      {change !== null && <small title={t('vs_previous')}><b className={change < 0 ? 'bad' : 'good'}>{change < 0 ? '▼' : '▲'} {number(Math.abs(change), 1)}%</b> {t('vs_previous')}</small>}
    </div>
  );
}

/** The first two steps of a new shop: something to sell, then a sale. */
function FirstSteps({ report, reload }: { report: Report; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { busy, run } = useAction();
  const [adding, setAdding] = useState(false);
  const stocked = report.products > 0;
  return (
    <section className="card steps">
      <h2>{t('welcome')}</h2>
      <ol>
        <li className="ok"><i><Icon name="check" /></i><b>{t('step_account')}</b></li>
        <li className={stocked ? 'ok' : 'now'}><i>{stocked ? <Icon name="check" /> : 2}</i><div><b>{t('step_product')}</b>{!stocked && <><p className="muted">{t('step_product_note')}</p>
          <div className="row"><button className="primary big" onClick={() => setAdding(true)}><Icon name="plus" /> {t('first_product')}</button>
            <button className="big soft" disabled={busy} onClick={() => void run(async () => { await api('examples', {}); await reload(); }, 'saved')}>{t('use_examples')}</button></div></>}</div></li>
        <li className={stocked ? 'now' : ''}><i>3</i><div><b>{t('step_sale')}</b>{stocked && <><p className="muted">{t('step_sale_note')}</p><a className="button primary big" href="#pos"><Icon name="sell" /> {t('first_sale')}</a></>}</div></li>
      </ol>
      {adding && <ProductEditor categories={[]} onClose={() => setAdding(false)} onSaved={(_: Product) => { setAdding(false); void reload(); }} />}
    </section>
  );
}

const SHORTCUTS: [string, IconName, string][] = [['pos', 'sell', 'new_sale'], ['products', 'box', 'products'], ['customers', 'book', 'customers']];

export default function Dashboard() {
  const { t, money, number } = useI18n();
  const { me } = useSession();
  const whole = (cents: number) => money(Math.round(cents / 100) * 100);
  const [days, setDays] = useState(30);
  const { data, error, reload } = useLoad<Report>(`reports?days=${days}`);
  const average = (x: { revenue: number; count: number }) => (x.count ? Math.round(x.revenue / x.count) : 0);
  if (data && !data.sales) return <><h1>{me.shop.name}</h1><FirstSteps report={data} reload={reload} /></>;
  return (
    <>
      <h1>{t('hello')} {me.name}</h1>
      <State data={data} error={error} />
      {data && <>
        <div className="shortcuts">{SHORTCUTS.map(([id, icon, key]) => <a key={id} href={`#${id}`}><i><Icon name={icon} size={26} /></i><b>{t(key)}</b></a>)}</div>
        <h2>{t('today')}</h2>
        <div className="tiles">
          <Tile label={t('revenue')} value={whole(data.today.revenue)} note={`${number(data.today.count)} ${t('invoices')}`} />
          <Tile label={t('profit')} value={whole(data.today.profit)} />
          <Tile label={t('debt')} value={whole(data.debt)} />
          <Tile label={t('stock_value')} value={whole(data.stock_value)} />
        </div>
        {data.restock.length > 0 && <section className="card"><h2>{t('restock')}</h2><p className="muted small">{t('restock_note')}</p>
          <div className="scroll" tabIndex={0} role="region" aria-label={t('details_table')}><Table head={[t('product_name'), t('in_stock'), t('days_left'), t('order')]}>
            {data.restock.map((r) => <tr key={r.id}><td>{r.name}</td><td>{number(r.stock)}</td>
              <td>{r.days_left === null ? '—' : <span className={r.days_left < 3 ? 'tag bad' : 'tag'}>{number(r.days_left, 1)} {t('days')}</span>}</td><td><b>{number(r.order)}</b></td></tr>)}
          </Table></div>
        </section>}
        <div className="row between"><h2>{t('numbers')}</h2>
          <div className="chips">{[7, 30, 90].map((n) => <button key={n} aria-pressed={n === days} onClick={() => setDays(n)}>{n} {t('days')}</button>)}</div></div>
        <div className="tiles three">
          <Tile label={t('revenue')} value={whole(data.current.revenue)} now={data.current.revenue} before={data.previous.revenue} />
          <Tile label={t('profit')} value={whole(data.current.profit)} now={data.current.profit} before={data.previous.profit} />
          <Tile label={t('basket')} value={whole(average(data.current))} now={average(data.current)} before={average(data.previous)} />
        </div>
        <DailyChart days={data.daily} />
        <div className="columns">
          <Bars title={t('best')} rows={data.top_products} />
          <Bars title={t('categories')} rows={data.categories} />
        </div>
      </>}
    </>
  );
}
