import { useSyncExternalStore } from 'react';

/** How far the in-browser demo has loaded, from 0 to 1. Always null when there is a real server. */
let value: number | null = null;
const listeners = new Set<() => void>();
export function setProgress(next: number | null) { value = next; listeners.forEach((tell) => tell()); }
export const useProgress = () => useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => value);
