import type { Locale } from '@openpride/shared/src/core.ts';

const pause = () => new Promise<void>((done) => setTimeout(done, 800));

/** The chosen language, tried twice because one lost request is common on a phone, then Portuguese. False when none loads. */
export async function loadLanguage(load: (locale: string) => Promise<unknown>, locale: Locale, wait = pause): Promise<boolean> {
  try { await load(locale); return true; } catch { await wait(); }
  for (const l of new Set([locale, 'pt-PT'])) {
    try { await load(l); return true; } catch { /* try the next one */ }
  }
  return false;
}

const RELOAD: Record<string, [string, string]> = {
  'pt-PT': ['Não foi possível carregar a página.', 'Tentar de novo'],
  en: ['The page could not load.', 'Try again'],
  es: ['No se pudo cargar la página.', 'Intentar de nuevo'],
};

/** Shown without any catalogue, so the words live here. */
export function showReload(root: HTMLElement, locale: Locale) {
  const [message, action] = RELOAD[locale] ?? RELOAD['pt-PT'];
  const box = document.createElement('main');
  box.className = 'container-op py-20 text-center flex flex-col items-center gap-4';
  box.setAttribute('role', 'alert');
  const text = document.createElement('h1');
  text.className = 'text-[28px] font-extrabold';
  text.textContent = message;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-primary';
  button.textContent = action;
  button.addEventListener('click', () => window.location.reload());
  box.append(text, button);
  root.replaceChildren(box);
}
