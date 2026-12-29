import { focusedItem } from '../lib/inbox-alert';
import { receive } from '../lib/inbox-transfer';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { CalendarPlus, FileImage, Inbox, MapPin, Share2, Trash2 } from 'lucide-react';
import { calendarDates } from '@openpride/shared';
import { findPrivateAccess, isPublicLink } from '@openpride/shared/src/linkPolicy.ts';
import { Async, RequireAuth } from '../components/ui';
import { GuestTab } from '../components/GuestTab';
import { useApp } from '../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../lib/hooks';
import { del, post } from '../lib/api';
import { browserTz, fmtCardTime } from '../lib/format';

type Card = {
  id:string; kind:string; source_url:string|null; check_after:string|null; revision:number;
  facts:Record<'title'|'starts_at'|'ends_at'|'timezone'|'venue'|'price'|'currency'|'accessibility',string|null> &
    {cancelled:boolean;is_free:boolean|null};
};
const festival = 'https://www.europride2027.eu/en/';
const path = '/me/inbox';
async function poster(file:File) {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,1600/Math.max(bmp.width,bmp.height));
  canvas.width = Math.round(bmp.width*scale);
  canvas.height = Math.round(bmp.height*scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg',0.78).split(',')[1];
}

export default function PrivateInbox() {
  return <RequireAuth guest={<GuestTab kind="inbox" />}><Cards /></RequireAuth>;
}
function Cards() {
  const {t,toast,locale} = useApp();
  const nav = useNavigate();
  const {hash} = useLocation();
  const focus = focusedItem(hash);
  const q = useQuery<{items:Card[];google:boolean}>(focus ? path+'?focus='+focus : path);
  const {run,pending} = useAction();
  const [input,setInput] = useState('');
  const [key,setKey] = useState(() => crypto.randomUUID());
  const [image,setImage] = useState('');
  const [transfer,setTransfer] = useState<'loading'|'failed'|null>(null);
  useEffect(()=>{
    const hash = location.hash;
    if (!hash.startsWith('#pride=')) return;
    history.replaceState(history.state,'',location.pathname+location.search);
    setTransfer('loading');
    const browser = window as Window & {chrome?:{runtime?:Parameters<typeof receive>[1]}};
    receive(hash,browser.chrome?.runtime).then(({image,text})=>{
      setImage(image); setInput(text); setTransfer(null);
    },()=>setTransfer('failed'));
  },[]);
  useEffect(() => {
    if (q.data && (focus || hash === '#season')) document.getElementById(hash.slice(1))?.focus();
  }, [q.data, focus, hash]);
  const result = new URLSearchParams(location.search).get("calendar");
  const label = (key:string) => t('inbox.'+key);
  useDocumentTitle(t('nav.inbox'));
  async function save(file?:File) {
    const text = image && !file ? null : file && !/\.ics$/i.test(file.name) ? null : (file ? await file.text() : input).trim();
    const kind = text == null ? null : file || /^BEGIN:VCALENDAR/i.test(text) ? 'ics' : /^https?:\/\/\S+$/i.test(text) ? 'link' : 'invite';
    // Link policy v2, checked before any request: meeting rooms, invitations and private links never leave the browser.
    if (text != null && (kind === 'link' ? !isPublicLink(text) : !!findPrivateAccess(text))) {
      toast(t(kind === 'link' && !findPrivateAccess(text) ? 'errors.private_url' : 'errors.meeting_link'), 'error');
      return;
    }
    const saved = await run('save',async () => {
      if (text == null && !file) return post(path+'/poster',{mime:'image/jpeg',value:image,idempotencyKey:key});
      if (text == null && file) return post(path+'/poster',{mime:'image/jpeg',value:await poster(file),idempotencyKey:crypto.randomUUID()});
      return post(path,{value:text,kind,idempotencyKey:file ? crypto.randomUUID() : key});
    },label('saved'));
    if (saved) {
      if (!file) { setImage(''); setInput(''); setKey(crypto.randomUUID()); }
      q.reload();
    }
  }
  return <div className="mx-auto max-w-3xl px-4 py-8 space-y-5">
    {result && ['saved','duplicate','failed'].includes(result) && <p role="status">{label('google'+result)}</p>}
    <h1 className="text-3xl font-bold">{label('title')}</h1>
    {transfer==='failed' && <p role="alert">{t('errors.generic')}</p>}
    <fieldset disabled={!!pending || transfer==='loading'} aria-busy={transfer==='loading'} className="card p-4 space-y-3 min-w-0">
      {image ? <div>
        <img alt={label('poster')} className="max-h-72" src={'data:image/jpeg;base64,'+image}/>
        <button className="btn" onClick={()=>setImage('')}>{label('remove')}</button>
      </div> : <textarea className="w-full bg-bg rounded-xl border border-line p-3" rows={3} maxLength={64000}
        aria-label={label('hint')} placeholder={label('hint')} value={input}
        onChange={e=>{setInput(e.target.value);setKey(crypto.randomUUID());}} />}
      <div className="flex gap-3 flex-wrap">
        <button className="btn btn-primary" disabled={!image && !input.trim()} onClick={()=>save()}>{label('save')}</button>
        <label className="btn btn-secondary cursor-pointer focus-within:ring-2">
          <FileImage size={18}/>{label('file')}
          <input type="file" className="sr-only" accept="image/jpeg,image/webp,image/png,.ics" onChange={e=>{
            const file=e.target.files?.[0]; e.target.value=''; if (file) void save(file);
          }}/>
        </label>
      </div>
    </fieldset>
    {focus && q.data && !q.data.items.some(i=>i.id===focus) && <p role="status">{label('missing')}</p>}
    {q.data && !q.data.items.some(i=>i.source_url===festival) &&
      <aside id="season" tabIndex={-1} className="card p-4 flex gap-3 items-center flex-wrap justify-between">
        <div><strong>Pride 2027</strong> · <a href={festival} rel="noreferrer" target="_blank" className="underline">Torino EuroPride</a></div>
        <button className="btn btn-outline" disabled={!!pending} onClick={()=>run('festival', async()=>{
          await post(path,{kind:'link',value:festival,idempotencyKey:crypto.randomUUID()});
          q.reload();
        },label('saved'))}>{label('follow')}</button>
      </aside>}
    <Async q={q}>{({items,google})=>items.length ? items.map(item=>{
      const d=item.facts;
      const url=item.source_url && new URL(item.source_url);
      const title=d.title || (url && url.hostname) || label(item.kind);
      const status=d.cancelled?'cancelled':item.revision>1?'changed':item.check_after?'watching':'private';
      const price=d.is_free ? label('free') : d.price && [d.price,d.currency].filter(Boolean).join(' ');
      const last = d.ends_at || d.starts_at;
      const range = d.starts_at && last && /^\d{4}-\d{2}-\d{2}$/.test(d.starts_at) && /^\d{4}-\d{2}-\d{2}$/.test(last)
        && last >= d.starts_at && Number.isFinite(Date.parse(last));
      const time=fmtCardTime(d,locale,(from,to)=>t('inbox.range',{from,to}));
      const fields={time,zone:d.timezone,venue:d.venue,price,access:d.accessibility};
      const endpoint=path+'/'+item.id;
      const valid=(v:string|null)=>v && /(Z|[+-]\d\d:?\d\d)$/.test(v) && Number.isFinite(Date.parse(v));
      const dates=range ? [d.starts_at!,new Date(Date.parse(last!)+86400000).toISOString().slice(0,10)]
        .map(day=>day.replaceAll('-','')).join('/') : d.starts_at && valid(d.starts_at) && calendarDates({starts_at:d.starts_at,ends_at:valid(d.ends_at)?d.ends_at:null}).join('/');
      const share=[title,time,d.venue,item.source_url].filter(Boolean).join('\n');
      const place=encodeURIComponent(d.venue||'');
      return <article id={item.id===focus?hash.slice(1):item.source_url===festival?"season":undefined} tabIndex={-1} className="card scroll-mt-24 p-5 space-y-4 [overflow-wrap:anywhere]" key={item.id}>
        <div className="flex justify-between items-center gap-3 flex-wrap text-sm">
          {url ? <a className="underline" href={url.href} target="_blank" rel="noreferrer">{url.hostname}</a> : label(item.kind)}
          <span className="bg-bg2 rounded-full px-3 py-1">{label(status)}</span>
        </div>
        <h2 className="text-xl font-bold">{title}</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Object.entries(fields).map(([name,value])=><div key={name}>
            <dt className="text-sm text-sub">{label(name)}{value && ' · '+label('source')}</dt>
            <dd>{value||label('unknown')}</dd>
          </div>)}
        </dl>
        <div className="flex flex-wrap gap-2">
          {!d.cancelled && <button disabled={!!pending} className="btn btn-primary" onClick={()=>run(item.id,async()=>{
            const {planId}=await post<{planId:string}>(endpoint+'/plan',{timezone:browserTz()}); nav('/me/plans/'+planId);
          })}>{label('plan')}</button>}
          {dates && !d.cancelled && (google && d.title ?
            <button className="btn btn-secondary" disabled={!!pending} onClick={()=>{
              if (window.confirm(label('googleConfirm'))) run('calendar',async()=>{
                const {url}=await post<{url:string}>(endpoint+'/google',{revision:item.revision});
                location.assign(url);
              });
            }}><CalendarPlus size={18}/>{label('calendar')}</button> :
            <a className="btn btn-secondary" target="_blank" rel="noreferrer"
            href={'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',dates,text:title,location:d.venue||''})}>
            <CalendarPlus size={18}/>{label('calendar')}</a>)}
          <button className="btn btn-secondary" onClick={()=>run('share',()=>navigator.share ? navigator.share({text:share}) : navigator.clipboard.writeText(share))}>
            <Share2 size={18}/>{label('share')}</button>
          <a className="btn btn-secondary" href={'https://wa.me/?text='+encodeURIComponent(share)} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
        {d.venue && <div className="flex flex-wrap items-center gap-3 text-sm">
          <MapPin size={16}/>
          {Object.entries({'Citymapper':'https://citymapper.com/directions?endname=','Apple Maps':'https://maps.apple.com/?daddr=','Google Maps':'https://www.google.com/maps/dir/?api=1&destination='}).map(([name,base])=>
            <a className="underline" key={name} href={base+place} target="_blank" rel="noreferrer">{name}</a>)}
        </div>}
        <div className="flex flex-wrap items-center gap-3">
          {url && !url.search && <button disabled={!!pending} className="underline py-3" onClick={()=>{
            if (confirm(label('confirm')+'\n'+url.href)) void run('suggest',()=>post(endpoint+'/suggest',{consent:true}),label('sent'));
          }}>{label('suggest')}</button>}
          <button className="btn ml-auto" disabled={!!pending} aria-label={label('remove')} onClick={()=>run('remove',async()=>{
            await del(endpoint); q.reload();
          })}><Trash2 size={18}/></button>
        </div>
      </article>;
    }) : <div className="card p-6 space-y-3"><Inbox/><p>{label('empty')}</p></div>}</Async>
  </div>;
}
