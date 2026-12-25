import { useEffect } from 'react';
import { api } from './api';

const EVERY = 12_000, REST = 10 * 60_000; // in ms: an unused screen stops asking, so the database can sleep

/** Keeps this screen in step with the shop's other devices: `shop-changed` is sent when one of them did something. */
export function useLive(on: boolean) {
  useEffect(() => {
    if (!on || import.meta.env.MODE === 'browser') return; // the demo has one device only
    let known = '', used = Date.now(), asked = 0, busy = false;
    const ask = async () => {
      if (busy || document.hidden || Date.now() - used > REST) return;
      busy = true; asked = Date.now();
      try {
        const { at } = await api<{ at: string }>('pulse');
        if (known && at !== known) dispatchEvent(new Event('shop-changed'));
        known = at;
      } catch { /* offline: the next one may work */ } finally { busy = false; }
    };
    const touched = () => { used = Date.now(); if (used - asked > EVERY) void ask(); };
    void ask();
    const timer = setInterval(() => void ask(), EVERY), events = ['pointerdown', 'keydown', 'focus', 'online'];
    events.forEach((e) => addEventListener(e, touched)); document.addEventListener('visibilitychange', touched);
    return () => { clearInterval(timer); events.forEach((e) => removeEventListener(e, touched)); document.removeEventListener('visibilitychange', touched); };
  }, [on]);
}
