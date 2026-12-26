import { useState } from 'react';
import { EllipsisVertical, Globe, Share, Smartphone, SquarePlus } from 'lucide-react';
import { useApp } from '../lib/app';
import { currentDevice, isStandalone, promptInstall, type Device } from '../lib/install';
import { Dialog } from './ui';

/** iPhone and Android options for the web app. Swap a button for its store link once that store listing is public. */
export function InstallApp({ className = '' }: { className?: string }) {
  const { t, toast } = useApp();
  const [open, setOpen] = useState<Device | null>(null);
  if (isStandalone()) return null;
  const here = currentDevice();
  const start = async (d: Device) => {
    if (d === 'android' && here === 'android') {
      const outcome = await promptInstall().catch(() => null);
      if (outcome === 'accepted') toast(t('install.done'));
      if (outcome) return;
    }
    setOpen(d);
  };
  const steps = open === 'iphone'
    ? [...(here === 'iphone' ? [] : [[Globe, 'open'] as const]), [Share, 'share'] as const, [SquarePlus, 'add'] as const]
    : [...(here === 'android' ? [] : [[Globe, 'openAndroid'] as const]), [EllipsisVertical, 'menu'] as const, [SquarePlus, 'add'] as const];
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`} role="group" aria-label={t('install.title')} data-testid="install">
      <span className="text-[14px] font-semibold text-white/85 mr-1 inline-flex items-center gap-1.5"><Smartphone size={16} aria-hidden />{t('install.title')}</span>
      {/* The pair wraps together, never one button alone. */}
      <span className="inline-flex gap-2">{(['iphone', 'android'] as const).map((d) => (
        <button key={d} type="button" onClick={() => start(d)} aria-label={t('install.aria', { device: t(`install.${d}`) })}
          className="inline-flex items-center min-h-[44px] px-4 rounded-full border border-white/35 bg-white/10 hover:bg-white/20 text-white text-[14px] font-semibold transition-colors cursor-pointer">
          {t(`install.${d}`)}
        </button>
      ))}</span>
      <Dialog open={!!open} onClose={() => setOpen(null)} title={`${t('install.title')}${open ? ` · ${t(`install.${open}`)}` : ''}`}>
        <ol className="flex flex-col gap-4 py-1">
          {steps.map(([Icon, k]) => (
            <li key={k} className="flex items-center gap-4 text-[16px] font-semibold">
              <span className="w-11 h-11 shrink-0 rounded-[14px] bg-accent-soft text-accent flex items-center justify-center" aria-hidden><Icon size={20} /></span>
              {t(`install.${k}`)}
            </li>
          ))}
        </ol>
      </Dialog>
    </div>
  );
}
