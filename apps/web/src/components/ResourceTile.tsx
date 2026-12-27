import { ArrowUpRight } from 'lucide-react';
import { useApp } from '../lib/app';
import { OrgLogo } from './OrgLogo';
import type { Resource } from '../lib/types';


/** Region codes read as places: "pt" is Portugal. */
export function regionLabel(geography: string, locale: string, t: (k: string) => string) {
  if (geography === 'global') return t('resources.global');
  if (geography.toLowerCase() === 'europe') return t('news.regions.eu'); // browsers have no display name for region 150
  if (geography === 'africa' || geography === 'oceania') return t(`news.regions.${geography}`);
  const code = geography.toLowerCase() === 'uk' ? 'GB' : geography.toUpperCase();
  try { return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? geography; } catch { return geography; }
}

/** Support closest to the reader first. */
export function sortNearest(all: Resource[], locale: string) {
  const order = locale.startsWith('es') ? ['es', 'pt', 'europe', 'global'] : ['pt', 'europe', 'global', 'uk'];
  const rank = (r: Resource) => { const i = order.indexOf(r.geography.toLowerCase()); return i < 0 ? order.length : i; };
  return [...all].sort((a, b) => rank(a) - rank(b));
}

export const nearestResources = (all: Resource[], locale: string, n: number) => sortNearest(all.filter((r) => !r.is_demo), locale).slice(0, n);

export function ResourceTile({ r }: { r: Resource }) {
  const { t, locale } = useApp();
  return (
    <a href={r.url} target="_blank" rel="noopener noreferrer" className="card group h-full p-4 flex items-center gap-3 hover:border-sub/40 transition-colors">
      <OrgLogo url={r.url} name={r.name} size={52} />
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-[16px] leading-snug break-words">{r.name}</span>
        <span className="block text-sub text-[13px]">{t(`resources.cat.${r.category}`)} · {regionLabel(r.geography, locale, t)}</span>
      </span>
      <ArrowUpRight size={18} aria-hidden className="shrink-0 text-sub transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
    </a>
  );
}
