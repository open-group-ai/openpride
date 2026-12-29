/**
 * Photos used on the landing, city and sign-in pages. Every file is CC0 (public domain dedication), so no credit is
 * shown in the UI. Licence record, checked on Wikimedia Commons on 26 Dec 2026 (internal only, never rendered):
 * - hero:   File:Christopher_Street_Day_Berlin_2019_144.jpg, Leonhard Lenz, own work, CC0 1.0.
 *           Cropped so nobody in the foreground is recognisable; keep it that way if you re-crop.
 * - lisboa: File:Panorama_Lisabona_27.8.2024.jpg, August Dominus, CC0 1.0.
 * - porto:  File:Porto_Cityscapes_-_PortoCityscapes5671.jpg, lumoplank, CC0 1.0 (Flickr licence review passed).
 * Only add photos that are original, CC0 or public domain.
 */
export const PHOTOS = {
  // avif, avif2: the same two files at about half the bytes, for browsers that read AVIF.
  hero: { src: '/img/hero.webp', src2: '/img/hero-1600.webp', avif: '/img/hero.avif', avif2: '/img/hero-1600.avif' },
  lisboa: { src: '/img/lisboa.webp', name: 'Lisboa' },
  porto: { src: '/img/porto.webp', name: 'Porto' },
};

export type PhotoCity = 'lisboa' | 'porto';
export const isPhotoCity = (slug: string): slug is PhotoCity => slug === 'lisboa' || slug === 'porto';
