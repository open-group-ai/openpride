import { pt } from './pt-PT.ts';
import { en } from './en.ts';
import { es } from './es.ts';

export type Messages = typeof pt;
export const MESSAGES: Record<'pt-PT' | 'en' | 'es', Messages> = { 'pt-PT': pt, en, es };

/** Resolve a dotted key with {var} interpolation; falls back to pt-PT then the key itself. */
export function t(locale: string, key: string, vars: Record<string, string | number> = {}): string {
  const pick = (m: any) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), m);
  const l = locale?.startsWith('pt') ? 'pt-PT' : locale?.startsWith('es') ? 'es' : locale?.startsWith('en') ? 'en' : 'pt-PT';
  const raw = pick(MESSAGES[l]) ?? pick(pt) ?? key;
  return typeof raw === 'string' ? raw.replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? `{${v}}`)) : key;
}

/** Flatten nested catalog keys (used by the parity test). */
export function flatKeys(o: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flatKeys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));
}
