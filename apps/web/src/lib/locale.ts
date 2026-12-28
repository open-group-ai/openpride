import { LOCALES, type Locale } from '@openpride/shared/src/core.ts';

export const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

export function normaliseLocale(l: string | null | undefined): Locale | null {
  if (!l) return null;
  if ((LOCALES as readonly string[]).includes(l)) return l as Locale;
  if (l.startsWith('pt')) return 'pt-PT';
  if (l.startsWith('es')) return 'es';
  if (l.startsWith('en')) return 'en';
  return null;
}

export function initialLocale(): Locale {
  // A persisted manual choice wins; otherwise the first supported browser language; Portugal-first default.
  const browser = typeof navigator !== 'undefined' ? [...(navigator.languages ?? []), navigator.language] : [];
  return normaliseLocale(store.get('op.locale')) ?? browser.map(normaliseLocale).find((l): l is Locale => !!l) ?? 'pt-PT';
}
