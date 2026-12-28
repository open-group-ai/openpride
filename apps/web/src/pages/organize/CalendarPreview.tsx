import { useState } from 'react';
import { useApp } from '../../lib/app';
import { useAction } from '../../lib/hooks';
import { post } from '../../lib/api';

type Result = { upcoming: number; past: number; held: number; unclear: number;
  events: { title: string; startsAt: string; timezone: string; venue: string | null; allDay: boolean }[] };

/** Shows what we can read from the address in the surrounding form. Nothing is submitted. */
export function CalendarPreview({ root }: { root: string }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [result, setResult] = useState<Result | null>(null);
  return <div className="grid gap-3">
    <button type="button" className="btn btn-outline justify-self-start" disabled={!!pending} onClick={async e => {
      const form = e.currentTarget.form!;
      const fields = ['citySlug', 'format', 'feed'].map(name => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement);
      if (!fields.every(field => field.reportValidity())) return;
      setResult(null);
      const [citySlug, format, feed] = fields.map(field => field.value);
      const read = await run('preview', () => post<Result>(root + '/preview', { citySlug, format, feed }));
      if (read) setResult(read);
    }}>{t(pending ? 'proposal.preview.reading' : 'proposal.preview.button')}</button>
    <div role="status">{result && <section className="notice grid gap-2">
      <p className="font-bold">{t(result.upcoming ? 'proposal.preview.found' : 'proposal.preview.none', { n: result.upcoming })}</p>
      {result.events.length > 0 && <ul className="grid gap-2">{result.events.map((event, index) => <li key={index} className="break-words">
        <strong>{event.title}</strong><br />
        {new Date(event.startsAt).toLocaleString(locale, { timeZone: event.timezone, dateStyle: 'medium', timeStyle: event.allDay ? undefined : 'short' })}{event.venue && ' · ' + event.venue}
      </li>)}</ul>}
      {(['past', 'unclear', 'held'] as const).map(key => result[key] > 0 && <p key={key}>{t('proposal.preview.' + key, { n: result[key] })}</p>)}
      <p>{t('proposal.preview.note')}</p>
    </section>}</div>
  </div>;
}
