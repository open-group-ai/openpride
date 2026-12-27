import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { PHOTOS, type PhotoCity } from '../lib/photos';

export function CityTile({ city, to, note }: { city: PhotoCity; to: string; note: string }) {
  const p = PHOTOS[city];
  return (
    <Link to={to} className="group relative block overflow-hidden rounded-[22px] aspect-[16/9] bg-bg3">
      <img src={p.src} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 via-45% to-transparent" aria-hidden />
      <span className="absolute left-5 bottom-4 right-14 text-white">
        <span className="block text-[28px] font-extrabold leading-tight">{p.name}</span>
        <span className="block text-[14px] text-white/90">{note}</span>
      </span>
      <ArrowRight size={22} aria-hidden className="absolute right-5 bottom-5 text-white transition-transform group-hover:translate-x-1" />
    </Link>
  );
}
