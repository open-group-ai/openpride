import { loadMessages } from './lib/i18n';
import { initialLocale } from './lib/locale';
import { PHOTOS } from './lib/photos';

// A small script of its own that runs before the app's script is here: the visitor's texts, and on the home page its
// code and photo, download at the same time as the app instead of after it. The app asks again for whatever failed.
void loadMessages(initialLocale()).catch(() => {});
if (window.location.pathname === '/') {
  // The type makes a browser without AVIF skip it; that one asks for the WebP when the page is drawn.
  const photo = document.createElement('link');
  Object.assign(photo, { rel: 'preload', as: 'image', type: 'image/avif', fetchPriority: 'high' });
  photo.href = window.matchMedia('(min-width: 600px)').matches ? PHOTOS.hero.avif2 : PHOTOS.hero.avif;
  document.head.append(photo);
  void import('./pages/Home').catch(() => {});
}
