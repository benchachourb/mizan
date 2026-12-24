import { useEffect, useRef, useState } from 'react';
import { useI18n } from './i18n';
import { Table } from './ui';
import type { Day, Ranked } from './types';

const SERIES = [['revenue', 'var(--series-1)'], ['profit', 'var(--series-2)']] as const;
const H = 260, TOP = 12, BOTTOM = 26, LEFT = 52, RIGHT = 12;

function niceStep(span: number) {
  const raw = Math.max(span, 1) / 4, power = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].find((n) => n * power >= raw) ?? 10) * power;
}

export function DailyChart({ days }: { days: Day[] }) {
  const { t, money, short, day } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [table]);

  const values = days.flatMap((d) => [d.revenue, d.profit]);
  const step = niceStep(Math.max(...values, 100) - Math.min(...values, 0));
  const low = Math.floor(Math.min(...values, 0) / step) * step;
  const high = Math.ceil(Math.max(...values, 100) / step) * step;
  const x = (i: number) => LEFT + (i * (width - LEFT - RIGHT)) / Math.max(1, days.length - 1);
  const y = (v: number) => TOP + ((high - v) * (H - TOP - BOTTOM)) / (high - low);
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
  const every = Math.ceil(days.length / Math.max(2, Math.floor(width / 90)));
  const point = at === null ? undefined : days[at];
  const move = (i: number) => setAt(Math.min(days.length - 1, Math.max(0, i)));

  return (
    <section className="card">
      <div className="row between">
        <h2>{t('daily')}</h2>
        <div className="row legend">
          {SERIES.map(([key, color]) => <span key={key}><i style={{ background: color }} />{t(key)}</span>)}
          <button className="ghost" onClick={() => setTable(!table)}>{t(table ? 'show_chart' : 'show_table')}</button>
        </div>
      </div>
      {table ? (
        <div className="scroll" tabIndex={0} role="region" aria-label={t('details_table')}><Table head={[t('date'), t('revenue'), t('profit')]}>
          {[...days].reverse().map((d) => <tr key={d.day}><td>{day(d.day)}</td><td>{money(d.revenue)}</td><td>{money(d.profit)}</td></tr>)}
        </Table></div>
      ) : (
        <div ref={box} className="chart" dir="ltr">
          <svg width={width} height={H} tabIndex={0} role="img" aria-label={t('daily')}
            onPointerMove={(e) => move(Math.round(((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT)) * (days.length - 1)))}
            onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
              if (by) { e.preventDefault(); move((at ?? days.length) + by); }
            }}>
            {ticks.map((v) => <g key={v}><line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} className="grid" /><text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{short(v)}</text></g>)}
            {days.map((d, i) => (days.length - 1 - i) % every === 0 && x(i) > LEFT + 14 && <text key={d.day} x={x(i)} y={H - 6} textAnchor={i === days.length - 1 ? 'end' : 'middle'}>{day(d.day)}</text>)}
            {at !== null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} className="cross" />}
            {SERIES.map(([key, color]) => (
              <g key={key}>
                <polyline points={days.map((d, i) => `${x(i)},${y(d[key])}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={key === 'profit' ? '6 4' : undefined} strokeLinejoin="round" />
                {point && at !== null && <circle cx={x(at)} cy={y(point[key])} r="4.5" fill={color} className="dot" />}
              </g>
            ))}
          </svg>
          {point && at !== null && (
            <div className="tip" dir="auto" role="status" style={x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}>
              <b>{day(point.day)}</b>
              {SERIES.map(([key, color]) => <span key={key}><i style={{ background: color }} />{t(key)}: {money(point[key])}</span>)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function Bars({ title, note, rows }: { title: string; note?: string; rows: Ranked[] }) {
  const { t, money, number } = useI18n();
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <section className="card">
      <h2>{title}</h2>{note && <p className="muted small">{note}</p>}
      {rows.length === 0 && <p className="muted">{t('nothing')}</p>}
      {rows.map((r, i) => (
        <div className="bar" key={i} title={`${r.name}: ${money(r.amount)} · ${t('qty')} ${number(r.qty)}`}>
          <div className="row between"><span>{r.name}</span><b>{money(r.amount)}</b></div>
          <div className="track"><i style={{ width: `${(100 * r.amount) / max}%` }} /></div>
        </div>
      ))}
    </section>
  );
}
