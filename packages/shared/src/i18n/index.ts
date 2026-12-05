import { pt } from './pt-PT.ts';
import { en } from './en.ts';
import { es } from './es.ts';

export type Messages = typeof pt;
export const MESSAGES: Record<'pt-PT' | 'en' | 'es', Messages> = { 'pt-PT': pt, en, es };

const pluralRules = new Map<string, Intl.PluralRules>();
/** 'one' or 'other' for a count in the given locale (pt-PT: 0 is plural; en/es likewise). */
export function pluralCategory(locale: string, n: number): 'one' | 'other' {
  let r = pluralRules.get(locale);
  if (!r) { r = new Intl.PluralRules(locale); pluralRules.set(locale, r); }
  return r.select(n) === 'one' ? 'one' : 'other';
}

/**
 * Resolve a dotted key with {var} interpolation; falls back to pt-PT then the key itself.
 * Plurals: `{n|evento|eventos}` picks the singular when vars.n is 1 (per locale rules), else the plural.
 */
export function t(locale: string, key: string, vars: Record<string, string | number> = {}): string {
  const pick = (m: any) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), m);
  const l = locale?.startsWith('pt') ? 'pt-PT' : locale?.startsWith('es') ? 'es' : locale?.startsWith('en') ? 'en' : 'pt-PT';
  const raw = pick(MESSAGES[l]) ?? pick(pt) ?? key;
  if (typeof raw !== 'string') return key;
  return raw
    .replace(/\{(\w+)\|([^|{}]*)\|([^|{}]*)\}/g, (_, v, one, other) => {
      const n = Number(vars[v]);
      return Number.isFinite(n) && pluralCategory(l, n) === 'one' ? one : other;
    })
    .replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? `{${v}}`));
}

/** Flatten nested catalog keys (used by the parity test). */
export function flatKeys(o: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flatKeys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));
}
