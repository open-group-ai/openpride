import { loadMessages } from './lib/i18n';
import { initialLocale } from './lib/locale';
import { PHOTOS } from './lib/photos';

// A small script of its own that runs before the app's script is here: the visitor's texts, and on the home page its
// code and photo, download at the same time as the app instead of after it. The app asks again for whatever failed.
void loadMessages(initialLocale()).catch(() => {});
if (window.location.pathname === '/') {
  const photo = new Image();
  photo.fetchPriority = 'high';
  photo.src = window.matchMedia('(min-width: 600px)').matches ? PHOTOS.hero.src2 : PHOTOS.hero.src;
  void import('./pages/Home').catch(() => {});
}
