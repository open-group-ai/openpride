import { useEffect, useState } from 'react';
import { PRACTICAL_FIELDS, type PracticalField } from '@openpride/shared/src/practical.ts';
import { get, put } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction } from '../../lib/hooks';
import { fmtDate } from '../../lib/format';
import { Loading } from '../../components/ui';

type Fact = { field: PracticalField; value: 'yes' | 'no' | 'partial'; note: string; source_url: string | null; provider: string; review_state: string; observed_at: string };
type Draft = Record<PracticalField, { value: '' | 'yes' | 'no' | 'partial'; note: string; sourceUrl: string }>;
const VALUES = ['', 'yes', 'partial', 'no'] as const;

/** Organizer attestation for this event's practical details (event-specific; venue claims do not count). */
export function PracticalEditor({ eventId, legacyTags, onSaved }: { eventId: string; legacyTags: string[]; onSaved?: () => void }) {
  const { t, locale } = useApp();
  const { run, pending } = useAction();
  const [asked, setAsked] = useState<PracticalField[]>([]);
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [base, setBase] = useState<Draft | null>(null);
  const [off, setOff] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    get<{ facts: Fact[]; asked?: PracticalField[] }>(`/organize/events/${eventId}/practical`).then((r) => {
      if (!alive) return;
      setFacts(r.facts); setAsked(r.asked ?? []);
      const mine = (f: PracticalField) => r.facts.find((x) => x.field === f && x.provider === 'organizer' && x.review_state !== 'withdrawn');
      const d = Object.fromEntries(PRACTICAL_FIELDS.map((f) => {
        const m = mine(f);
        return [f, { value: m?.value ?? (legacyTags.includes(f) ? 'yes' : ''), note: m?.note ?? '', sourceUrl: m?.source_url ?? '' }];
      })) as Draft;
      setDraft(d); setBase(d);
    }).catch((e) => { if (!alive) return; if (e?.status === 404) setOff(true); else setFacts([]); });
    return () => { alive = false; };
  }, [eventId, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (off) return null;
  if (!draft || !facts || !base) return <Loading rows={2} />;
  const set = (f: PracticalField, patch: Partial<Draft[PracticalField]>) => setDraft((d) => (d ? { ...d, [f]: { ...d[f], ...patch } } : d));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    // Send only what the organizer changed, so untouched (or disputed) fields keep their date and review state.
    const changedFields = PRACTICAL_FIELDS.filter((f) => JSON.stringify(draft![f]) !== JSON.stringify(base![f]));
    if (!changedFields.length) return;
    const body = { facts: changedFields.map((f) => ({ field: f, value: draft![f].value || null, note: draft![f].note.trim(), ...(draft![f].sourceUrl.trim() ? { sourceUrl: draft![f].sourceUrl.trim() } : {}) })) };
    if (await run('practical', () => put(`/organize/events/${eventId}/practical`, body), t('practical.editorSaved'))) { setN((x) => x + 1); onSaved?.(); }
  }
  return (
    <section className="mt-10" aria-labelledby="pe-h" data-testid="practical-editor">
      <h2 id="pe-h" className="text-[22px] font-bold">{t('practical.editorTitle')}</h2>
      <p className="hint mb-4">{t('practical.editorIntro')}</p>
      {asked.length > 0 && <p className="notice notice-accent mb-4" role="status" data-testid="access-asked">{t('practical.askedIntro', { fields: asked.map((f) => t(`practical.field.${f}`)).join(' · ') })}</p>}
      <form className="card p-5 flex flex-col gap-5" onSubmit={save}>
        {PRACTICAL_FIELDS.map((f) => {
          const stored = facts.find((x) => x.field === f && x.provider === 'organizer');
          return (
            <fieldset key={f} className="flex flex-col gap-2 border-t border-line pt-4 first:border-t-0 first:pt-0">
              <legend className="font-semibold">{t(`practical.field.${f}`)}</legend>
              {asked.includes(f) && <p className="text-[14px] font-semibold">{t('practical.askedField')}</p>}
              {stored && stored.review_state !== 'withdrawn' && <p className="hint">{fmtDate(stored.observed_at, locale)}{stored.review_state === 'disputed' ? ` · ${t('practical.status.conflicting')}` : ''}</p>}
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t(`practical.field.${f}`)}>
                {VALUES.map((v) => (
                  <label key={v || 'unset'} className="chip cursor-pointer min-h-[44px]">
                    <input type="radio" className="mr-1.5" name={`pe-${f}`} checked={draft[f].value === v} onChange={() => set(f, { value: v })} />
                    {t(`practical.editorValue.${v || 'unset'}`)}
                  </label>
                ))}
              </div>
              {draft[f].value && (
                <div className="grid gap-2 grid-cols-1 sm:grid-cols-2">
                  <div><label htmlFor={`pe-${f}-note`} className="label">{t('practical.editorNote')}</label><input id={`pe-${f}-note`} className="input" maxLength={200} value={draft[f].note} onChange={(e) => set(f, { note: e.target.value })} /></div>
                  <div><label htmlFor={`pe-${f}-src`} className="label">{t('practical.editorSource')}</label><input id={`pe-${f}-src`} type="url" inputMode="url" pattern="https://.+" title={t('practical.editorSourceHint')} className="input" maxLength={500} value={draft[f].sourceUrl} onChange={(e) => set(f, { sourceUrl: e.target.value })} /></div>
                </div>
              )}
            </fieldset>
          );
        })}
        <button className="btn btn-dark self-end" disabled={pending === 'practical'}>{pending === 'practical' ? t('common.saving') : t('practical.editorSave')}</button>
      </form>
    </section>
  );
}
