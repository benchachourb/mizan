import { useEffect, useRef, useState } from 'react';
import { useI18n } from './i18n';
import { Icon } from './icons';
import { useScanner } from './scanner';

/** What the customer may see: names and prices, never costs or stock. */
export type Bill = {
  shop: string; lines: { id: number; name: string; qty: number; price: number }[];
  discount: number; total: number; done?: { change: number };
};
type Message = { bill: Bill | null } | { ask: true } | { code: string };

// The two windows of this device talk directly, so the customer's screen is instant and works offline.
const open = () => new BroadcastChannel('mizan-customer');

/** The sale page's side: sends every change to the customer's window, and takes barcodes read there. */
export function useCustomerWindow(bill: Bill, read: (code: string) => void) {
  const latest = useRef({ bill, read }), channel = useRef<BroadcastChannel>(null);
  useEffect(() => { latest.current = { bill, read }; });
  useEffect(() => {
    const c = channel.current = open();
    c.onmessage = ({ data }: MessageEvent<Message>) => {
      if ('ask' in data) c.postMessage({ bill: latest.current.bill });
      if ('code' in data) latest.current.read(data.code);
    };
    return () => { c.postMessage({ bill: null }); c.close(); };
  }, []);
  const text = JSON.stringify(bill);
  useEffect(() => { channel.current?.postMessage({ bill: JSON.parse(text) as Bill }); }, [text]);
}

export function BillView({ bill }: { bill: Bill | null }) {
  const { t, money, number } = useI18n();
  const list = useRef<HTMLUListElement>(null);
  const count = bill?.lines.length ?? 0;
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [count]);
  if (!bill || (!count && !bill.done)) return <div className="bill hello"><Icon name="sell" size={72} /><h1>{t('hello_customer')}</h1><p>{bill?.shop}</p></div>;
  if (bill.done) return (
    <div className="bill hello"><Icon name="check" size={72} /><h1>{t('thank_you')}</h1>
      <p>{t('total')} <b>{money(bill.total)}</b></p>{bill.done.change > 0 && <p>{t('your_change')} <b>{money(bill.done.change)}</b></p>}</div>
  );
  return (
    <div className="bill">
      <h1>{bill.shop}</h1>
      <ul ref={list} tabIndex={0} aria-label={t('cart')}>{bill.lines.map((l) => (
        <li key={l.id}><div><b>{l.name}</b><small>{number(l.qty)} × {money(l.price)}</small></div><strong key={l.qty} className="changed">{money(l.price * l.qty)}</strong></li>))}</ul>
      <div className="sum" role="status">
        {bill.discount > 0 && <p className="row between"><span>{t('discount')}</span><b>{money(-bill.discount)}</b></p>}
        <p className="row between"><span>{t('total')} <small>({number(bill.lines.reduce((n, l) => n + l.qty, 0))})</small></span><strong key={bill.total} className="changed">{money(bill.total)}</strong></p>
      </div>
    </div>
  );
}

/** The window for a second monitor turned to the customer: #customer */
export function CustomerWindow() {
  const [bill, setBill] = useState<Bill | null>(null);
  const channel = useRef<BroadcastChannel>(null);
  useEffect(() => {
    const c = channel.current = open();
    c.onmessage = ({ data }: MessageEvent<Message>) => { if ('bill' in data) setBill(data.bill); };
    c.postMessage({ ask: true });
    return () => c.close();
  }, []);
  useScanner((code) => channel.current?.postMessage({ code })); // this window may have the focus when the reader types
  return <main className="customer"><BillView bill={bill} /></main>;
}

/** On a phone or tablet: the same screen over the sale page, to turn towards the customer. */
export function CustomerOverlay({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="customer" aria-label={t('customer_screen')} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <BillView bill={bill} /><button className="big" onClick={onClose}>{t('back_to_sale')}</button>
    </dialog>
  );
}
