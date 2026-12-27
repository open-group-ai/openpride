/** Home Screen install. The browser fires `beforeinstallprompt` once, often before React renders, so it is kept here. */
type InstallPrompt = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let saved: InstallPrompt | null = null;

export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as InstallPrompt; });
  window.addEventListener('appinstalled', () => { saved = null; });
}

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export type Device = 'iphone' | 'android';
/** The phone in the visitor's hand, or null on a computer. */
export function currentDevice(): Device | null {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone';
  return /Android/.test(ua) ? 'android' : null;
}

/** Shows the browser's own install prompt. Returns null when the browser has none to show. */
export async function promptInstall() {
  const p = saved;
  if (!p) return null;
  saved = null;
  await p.prompt();
  return (await p.userChoice).outcome;
}
