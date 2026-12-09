import { useSyncExternalStore } from 'react';
import { PRACTICAL_COMPARE_MAX } from '@openpride/shared/src/practical.ts';

/* Compare tray: public event ids only, kept for this browser tab session. No practical needs are stored. */
const KEY = 'op.compare';
let ids: string[] = read();
const subs = new Set<() => void>();
function read(): string[] {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, PRACTICAL_COMPARE_MAX) : []; } catch { return []; }
}
function write(next: string[]) {
  ids = next.slice(0, PRACTICAL_COMPARE_MAX);
  try { sessionStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage unavailable: memory only */ }
  subs.forEach((f) => f());
}
export const compareIds = () => ids;
export function toggleCompare(id: string): 'added' | 'removed' | 'full' {
  if (ids.includes(id)) { write(ids.filter((x) => x !== id)); return 'removed'; }
  if (ids.length >= PRACTICAL_COMPARE_MAX) return 'full';
  write([...ids, id]); return 'added';
}
export const setCompare = (next: string[]) => write(next);
export function useCompare() {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ids, () => ids);
}
