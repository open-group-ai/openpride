import { useId, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { CalendarDays, Globe2, MapPin, Sparkles, Tag, Ticket } from 'lucide-react';
import { EVENT_CATEGORIES } from '@openpride/shared';
import { useApp } from '../lib/app';
import { presetRange } from '../lib/format';

type Patch = Record<string, string | null>;
type Suggestion = { id: string; icon: ReactNode; label: string; patch?: Patch; ask?: boolean };

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Search box with suggestions: one tap turns typed words into a filter, or hands the question to Pride Concierge. */
export function SearchSuggest({ value, onChange, onApply, cities, placeholder, describedBy }: {
  value: string; onChange: (v: string) => void; onApply: (patch: Patch) => void;
  cities: string[]; placeholder: string; describedBy?: string;
}) {
  const { t } = useApp();
  const navigate = useNavigate();
  const list = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = fold(value);

  const items = useMemo<Suggestion[]>(() => {
    if (!q) return [];
    const words = q.split(/\s+/).filter(Boolean);
    const hit = (label: string) => fold(label).split(/[\s-]+/).some((lw) => lw.startsWith(q) || words.some((w) => w.length > 2 && lw.startsWith(w)));
    const today = presetRange('today'), weekend = presetRange('weekend');
    const out: Suggestion[] = [];
    for (const c of [...new Set(['Lisboa', 'Porto', ...cities])]) if (hit(c)) out.push({ id: `city-${c}`, icon: <MapPin size={16} />, label: c, patch: { city: c, alsoOnline: null } });
    for (const c of EVENT_CATEGORIES) { const l = t(`categories.${c}`); if (hit(l)) out.push({ id: `cat-${c}`, icon: <Tag size={16} />, label: l, patch: { category: c } }); }
    const quick: Suggestion[] = [
      { id: 'today', icon: <CalendarDays size={16} />, label: t('landing.today'), patch: { from: today.from!, to: today.to! } },
      { id: 'weekend', icon: <CalendarDays size={16} />, label: t('landing.weekend'), patch: { from: weekend.from!, to: weekend.to! } },
      { id: 'free', icon: <Ticket size={16} />, label: t('landing.free'), patch: { free: 'true' } },
      { id: 'online', icon: <Globe2 size={16} />, label: t('landing.online'), patch: { attend: 'online', alsoOnline: null } },
    ];
    for (const s of quick) if (hit(s.label)) out.push(s);
    return [...out.slice(0, 5), { id: 'ask', icon: <Sparkles size={16} />, label: t('discover.askConciergeQ', { q: value.trim() }), ask: true }];
  }, [q, value, cities, t]);

  const show = open && items.length > 0;
  const choose = (s: Suggestion) => {
    setOpen(false); setActive(-1);
    if (s.ask) { navigate(`/concierge?q=${encodeURIComponent(value.trim())}`); return; }
    onApply({ ...s.patch!, q: null });
  };

  return (
    <div className="relative">
      <input
        id="disc-q" type="search" maxLength={80} autoComplete="off" role="combobox"
        aria-autocomplete="list" aria-expanded={show} aria-controls={list}
        aria-activedescendant={show && active >= 0 ? `${list}-${items[active].id}` : undefined}
        aria-describedby={describedBy}
        className="input !pl-11 !rounded-full !min-h-[48px]" placeholder={placeholder} value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
          else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(items[active]); }
          else if (e.key === 'Escape') { setOpen(false); setActive(-1); }
        }}
      />
      {show && (
        <ul id={list} role="listbox" aria-label={t('discover.suggestions')}
          className="absolute z-30 left-0 right-0 mt-2 card card-shadow p-1.5 pop-in">
          {items.map((s, i) => (
            <li key={s.id} id={`${list}-${s.id}`} role="option" aria-selected={i === active}
              className={`flex items-center gap-3 rounded-[12px] px-3 min-h-[44px] cursor-pointer text-[15px] ${i === active ? 'bg-accent-soft' : 'hover:bg-bg2'} ${s.ask ? 'text-accent font-semibold' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); choose(s); }} onMouseEnter={() => setActive(i)}>
              <span aria-hidden className={s.ask ? '' : 'text-sub'}>{s.icon}</span>
              <span className={s.ask ? 'line-clamp-2 py-2' : 'truncate'}>{s.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
