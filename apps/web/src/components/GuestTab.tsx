import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { Bell, Bookmark, CalendarDays, Clapperboard, MapPin, Sparkles, Ticket, Users, Utensils, type LucideIcon } from 'lucide-react';
import { useApp } from '../lib/app';
import { useDocumentTitle } from '../lib/hooks';
import { authHref } from '../lib/navigation';
import { PHOTOS } from '../lib/photos';

type Kind = 'inbox' | 'plan' | 'me';

function Row({ icon: Icon, title, detail }: { icon: LucideIcon; title: string; detail?: string }) {
  return (
    <li className="flex items-center gap-3 min-h-[44px]">
      <span className="inline-flex w-10 h-10 shrink-0 items-center justify-center rounded-[12px] bg-accent-soft text-accent"><Icon size={20} aria-hidden /></span>
      <span className="min-w-0 flex-1 font-semibold">{title}</span>
      {detail && <span className="shrink-0 text-[14px] text-sub tabular-nums">{detail}</span>}
    </li>
  );
}

function Example({ photo, title, children }: { photo: string; title: string; children: ReactNode }) {
  const { t } = useApp();
  return (
    <figure className="card card-shadow overflow-hidden m-0 w-full max-w-[460px] mx-auto">
      <div className="relative h-40 min-[900px]:h-56">
        <img src={photo} alt="" className="absolute inset-0 w-full h-full object-cover" />
        <span className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" aria-hidden />
        <span className="absolute left-4 top-4 rounded-full bg-black/65 px-3 py-1 text-[13px] font-semibold text-white">{t('guest.example')}</span>
        <figcaption className="absolute inset-x-4 bottom-3 text-white text-[22px] font-extrabold leading-tight">{title}</figcaption>
      </div>
      <ul className="p-4 flex flex-col gap-2">{children}</ul>
    </figure>
  );
}

/** What a private tab is for, shown to people who are not signed in: one line, the way in, and an example of what it keeps. */
export function GuestTab({ kind }: { kind: Kind }) {
  const { t } = useApp();
  const loc = useLocation();
  const title = t(`guest.${kind}.title`);
  useDocumentTitle(title);
  const signIn = (primary: boolean) => <Link to={authHref('/signin', loc)} className={`btn ${primary ? 'btn-primary' : 'btn-outline'}`}>{t('nav.signIn')}</Link>;
  return (
    <div className="container-op py-6 sm:py-14 grid grid-cols-1 items-center gap-7 min-[900px]:grid-cols-2 min-[900px]:gap-16">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[32px] min-[900px]:text-[48px] font-extrabold leading-[1.08] text-balance">{title}</h1>
          <p className="text-[17px] text-sub text-pretty">{t(`guest.${kind}.body`)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {kind === 'plan'
            ? <><Link to="/concierge" className="btn btn-primary"><Sparkles size={16} aria-hidden />{t('guest.plan.start')}</Link>{signIn(false)}</>
            : <>{signIn(true)}<Link to="/discover" className="btn btn-outline">{t('nav.discover')}</Link></>}
        </div>
      </div>
      {kind === 'inbox' && (
        <Example photo={PHOTOS.lisboa.src} title={t('guest.film')}>
          <Row icon={CalendarDays} title={t('guest.friday')} />
          <Row icon={MapPin} title="Lisboa" />
          <Row icon={Ticket} title={t('guest.free')} />
        </Example>
      )}
      {kind === 'plan' && (
        <Example photo={PHOTOS.porto.src} title={t('guest.plan.name')}>
          <Row icon={MapPin} title={t('guest.plan.meet')} detail="19:00" />
          <Row icon={Clapperboard} title={t('guest.film')} detail="19:30" />
          <Row icon={Utensils} title={t('guest.plan.dinner')} detail="21:45" />
          <Row icon={Users} title={t('guest.plan.going')} />
        </Example>
      )}
      {kind === 'me' && (
        <Example photo={PHOTOS.lisboa.src} title={t('guest.film')}>
          <Row icon={CalendarDays} title={t('guest.me.next')} detail={t('guest.friday')} />
          <Row icon={Bookmark} title={t('guest.me.saved')} detail="4" />
          <Row icon={Bell} title={t('guest.me.alerts')} detail={t('guest.me.alertsBody')} />
        </Example>
      )}
    </div>
  );
}
