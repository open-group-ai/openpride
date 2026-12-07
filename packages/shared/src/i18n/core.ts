// Locale-independent i18n helpers. Importing this module never pulls a catalogue into a bundle, so the web app can
// load only the active locale (apps/web/src/lib/i18n.ts) while the API keeps all catalogues (./index.ts).
import type { pt } from './pt-PT.ts';

export type Messages = typeof pt;
export type CatalogLocale = 'pt-PT' | 'en' | 'es';

/** The catalogue for a BCP 47 tag: pt*, es*, en*, else the Portugal-first default. */
export function catalogLocale(locale: string | null | undefined): CatalogLocale {
  return locale?.startsWith('pt') ? 'pt-PT' : locale?.startsWith('es') ? 'es' : locale?.startsWith('en') ? 'en' : 'pt-PT';
}

const pluralRules = new Map<string, Intl.PluralRules>();
/** 'one' or 'other' for a count in the given locale (pt-PT: 0 is plural; en/es likewise). */
export function pluralCategory(locale: string, n: number): 'one' | 'other' {
  let r = pluralRules.get(locale);
  if (!r) { r = new Intl.PluralRules(locale); pluralRules.set(locale, r); }
  return r.select(n) === 'one' ? 'one' : 'other';
}

/**
 * Resolve a dotted key in `messages` (then `fallback`, then the key itself) with {var} interpolation.
 * Plurals: `{n|evento|eventos}` picks the singular when vars.n is 1 (per locale rules), else the plural.
 */
export function formatMessage(messages: Messages | undefined, fallback: Messages | undefined, locale: CatalogLocale, key: string, vars: Record<string, string | number> = {}): string {
  const pick = (m: any) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), m);
  const raw = pick(messages) ?? pick(fallback) ?? key;
  if (typeof raw !== 'string') return key;
  return raw
    .replace(/\{(\w+)\|([^|{}]*)\|([^|{}]*)\}/g, (_, v, one, other) => {
      const n = Number(vars[v]);
      return Number.isFinite(n) && pluralCategory(locale, n) === 'one' ? one : other;
    })
    .replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? `{${v}}`));
}

/** Flatten nested catalog keys (used by the parity test). */
export function flatKeys(o: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flatKeys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));
}
