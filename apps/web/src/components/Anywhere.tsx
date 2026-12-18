import { useState } from 'react';
import { Link } from 'react-router';
import { Globe2, Inbox, Users } from 'lucide-react';
import { useApp } from '../lib/app';
import { useQuery } from '../lib/hooks';
import { qs } from '../lib/api';
import type { EventItem } from '../lib/types';
import { EventGrid } from './EventCard';
import { Async } from './ui';

export function Anywhere({preview = true}: {preview?:boolean}) {
  const { t } = useApp();
  const [from] = useState(Date.now);
  const results = useQuery<{events:EventItem[]}>(preview ? '/events'+qs({
    dates:'first', real:true, attend:'online', limit:3,
    from:new Date(from).toISOString(), to:new Date(from+7*86400000).toISOString(),
  }) : null);
  return <section className="space-y-4 my-5 min-w-0">
    {preview && <Async q={results}>{({events})=>events.length ?
      <div className="space-y-3">
        <h3 className="font-bold text-lg flex gap-2 items-center"><Globe2 size={20}/>{t('inbox.onlineWeek')}</h3>
        <EventGrid events={events} compact/>
      </div> : null}</Async>}
    <div className="flex flex-wrap gap-2 justify-center">
      <Link className="btn btn-primary" to="/me/inbox"><Inbox size={18} aria-hidden/>{t('inbox.drop')}</Link>
      <Link className="btn btn-outline" to="/community?tab=groups"><Users size={18} aria-hidden/>{t('nav.community')}</Link>
      <Link className="btn btn-outline" to="/discover?attend=online&real=true"><Globe2 size={18} aria-hidden/>{t('landing.online')}</Link>
    </div>
  </section>;
}
