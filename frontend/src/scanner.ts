import { useEffect, useRef } from 'react';

/** A handheld barcode reader (USB or Bluetooth) behaves like a keyboard that types very fast.
    One listener for the whole page tells it apart from a person, wherever the cursor is,
    and gives the code to the screen that was opened last. */
type Read = (code: string) => unknown;
type Key = { key: string; digit: string; shift: boolean };

const GAP = 90; // the longest pause between two characters of one code, in ms
const PACE = 45; // slower than this on average is a person typing
const readers: { current: Read }[] = [];
let keys: Key[] = [], started = 0, last = 0, timer = 0, queue: Promise<unknown> = Promise.resolve();
let field: HTMLInputElement | HTMLTextAreaElement | null = null, before = '';

/** Digits come from the place of the key: with a French keyboard, a reader that types 6130 gives "è&\"à". */
export function decode(typed: Key[]): string {
  const places = typed.every((k) => k.digit) && new Set(typed.map((k) => k.shift)).size === 1;
  return typed.map((k) => (places ? k.digit : k.key)).join('').trim();
}

/** The same goods may be read as 12 digits (UPC) or as 13 with a zero in front (EAN). */
const bare = (code: string) => (/^\d{12,14}$/.test(code) ? code.replace(/^0+/, '') : code);
export const sameCode = (a: string, b: string) => bare(a) === bare(b);
export const searchCode = bare;

export function beep(good: boolean) {
  try {
    const sound = new AudioContext(), tone = sound.createOscillator(), volume = sound.createGain(), long = good ? 0.09 : 0.3;
    tone.frequency.value = good ? 1500 : 240; volume.gain.value = 0.08;
    tone.connect(volume).connect(sound.destination);
    tone.start(); tone.stop(sound.currentTime + long); tone.onended = () => void sound.close();
  } catch { /* no sound on this device */ }
}

/** Hands a code to the screen that was opened last, after the codes before it. */
export function give(code: string) {
  const read = readers.at(-1);
  queue = queue.then(() => (read && readers.includes(read) ? read : readers.at(-1))?.current(code)).catch(() => beep(false));
}

function take(event?: KeyboardEvent): boolean {
  clearTimeout(timer);
  const typed = keys, code = decode(typed), pace = (last - started) / Math.max(1, typed.length - 1);
  keys = [];
  // Without an Enter at the end, only a full-length number is surely a barcode.
  if (typed.length < 4 || pace > PACE || !code || !readers.length || (!event && !/^\d{8,14}$/.test(code))) return false;
  event?.preventDefault(); event?.stopImmediatePropagation();
  if (field?.isConnected) { // the reader also typed into the field that had the cursor: put it back
    const kind = field instanceof HTMLInputElement ? HTMLInputElement : HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(kind.prototype, 'value')!.set!.call(field, before);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  give(code);
  return true;
}

function press(event: KeyboardEvent) {
  if (event.key === 'Shift') return;
  const now = event.timeStamp;
  if (keys.length && now - last > GAP) keys = [];
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing) { keys = []; return; }
  if (event.key === 'Enter' || event.key === 'Tab') { take(event); return; }
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1] ?? '';
  if (event.key.length !== 1 && !digit) { keys = []; return; }
  if (!keys.length) {
    started = now;
    field = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement ? event.target : null;
    before = field?.value ?? '';
  }
  last = now;
  keys.push({ key: event.key, digit, shift: event.shiftKey });
  clearTimeout(timer);
  timer = window.setTimeout(() => take(), GAP * 2);
}
addEventListener('keydown', press, true);

/** While this component is on the page, codes read by the barcode reader come to it. */
export function useScanner(read: Read) {
  const latest = useRef(read);
  useEffect(() => { latest.current = read; });
  useEffect(() => { readers.push(latest); return () => { readers.splice(readers.indexOf(latest), 1); }; }, []);
}

/** A code read on another page waits here until the sale page opens. */
let waiting = '';
export const keep = (code: string) => { waiting = code; };
export const collect = () => { const code = waiting; waiting = ''; return code; };
