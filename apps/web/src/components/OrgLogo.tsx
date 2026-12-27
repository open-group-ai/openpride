import { useState } from 'react';

/** Official marks, taken from each organisation's own site and served from /img/orgs/<host>.webp.
 * They only identify the organisation we link to. Anyone not listed gets their initials. */
const LOGOS = new Set([
  '76crimes.com',
  'advocate.com',
  'autostraddle.com',
  'casa-qui.pt',
  'dosmanzanas.com',
  'fundaciontriangulo.org',
  'hrc.org',
  'iglyo.org',
  'ilga-europe.org',
  'ilga-portugal.pt',
  'ilga.org',
  'lambdalegal.org',
  'mambaonline.com',
  'observatoriog.com.br',
  'opusdiversidades.org',
  'out.com',
  'rainbowrailroad.org',
  'shangay.com',
  'stonewall.org.uk',
  'switchboard.lgbt',
  'tgeu.org',
  'them.us',
  'thepinknews.com',
  'thetrevorproject.org',
  'translifeline.org',
  'xtramagazine.com',
]);

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const initials = (name: string) => name.replace(/^the /i, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Always on white, in both themes: most marks are drawn for a white page. Decorative, so the name must sit next to it. */
export function OrgLogo({ url, name, size = 48, className = '' }: { url: string; name: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const host = hostOf(url);
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.28) };
  return LOGOS.has(host) && !broken ? (
    <span aria-hidden style={box} className={`shrink-0 overflow-hidden bg-white ring-1 ring-line flex items-center justify-center ${className}`}>
      <img src={`/img/orgs/${host}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setBroken(true)} className="h-[78%] w-[78%] object-contain" />
    </span>
  ) : (
    <span aria-hidden style={{ ...box, fontSize: size * 0.34 }} className={`shrink-0 bg-accent-soft text-accent flex items-center justify-center font-extrabold leading-none ${className}`}>{initials(name)}</span>
  );
}
