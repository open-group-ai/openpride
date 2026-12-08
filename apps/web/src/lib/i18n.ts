// Loads one UI catalogue at a time. The shared barrel's eager MESSAGES/t stay unused here, so Rollup drops all three
// catalogues from the entry chunk and each locale becomes its own lazily fetched chunk.
import { catalogLocale, formatMessage, type CatalogLocale, type Messages } from '@openpride/shared/src/i18n/core.ts';

const loaders: Record<CatalogLocale, () => Promise<Messages>> = {
  'pt-PT': () => import('@openpride/shared/src/i18n/pt-PT.ts').then((m) => m.pt),
  en: () => import('@openpride/shared/src/i18n/en.ts').then((m) => m.en),
  es: () => import('@openpride/shared/src/i18n/es.ts').then((m) => m.es),
};
const cache: Partial<Record<CatalogLocale, Messages>> = {};
const pending: Partial<Record<CatalogLocale, Promise<Messages>>> = {};
let lastLoaded: CatalogLocale | null = null;

export const isLoaded = (locale: string) => !!cache[catalogLocale(locale)];

/** Fetch a catalogue once; concurrent callers share the request. A failed fetch can be retried. */
export function loadMessages(locale: string): Promise<Messages> {
  const l = catalogLocale(locale);
  if (cache[l]) return Promise.resolve(cache[l]!);
  pending[l] ??= loaders[l]().then((m) => { cache[l] = m; lastLoaded = l; return m; }).finally(() => { delete pending[l]; });
  return pending[l]!;
}

/** While a newly chosen locale loads, text stays in the previously loaded one instead of showing raw keys. */
export function t(locale: string, key: string, vars?: Record<string, string | number>): string {
  const l = catalogLocale(locale);
  const m = cache[l] ?? (lastLoaded ? cache[lastLoaded] : undefined);
  return formatMessage(m, undefined, cache[l] ? l : (lastLoaded ?? l), key, vars);
}
