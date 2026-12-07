import { pt } from './pt-PT.ts';
import { en } from './en.ts';
import { es } from './es.ts';
import { catalogLocale, formatMessage, type CatalogLocale, type Messages } from './core.ts';

export * from './core.ts';
/** All catalogues, loaded eagerly (API, tests). The web app loads one locale at a time instead. */
export const MESSAGES: Record<CatalogLocale, Messages> = { 'pt-PT': pt, en, es };

/** Resolve a dotted key with {var} interpolation; falls back to pt-PT then the key itself. */
export function t(locale: string, key: string, vars: Record<string, string | number> = {}): string {
  const l = catalogLocale(locale);
  return formatMessage(MESSAGES[l], pt, l, key, vars);
}
