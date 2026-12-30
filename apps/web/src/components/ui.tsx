import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useApp, useT } from '../lib/app';

export function Spinner({ label, className = '' }: { label?: string; className?: string }) {
  const t = useT();
  return (
    <span className={`inline-flex items-center gap-2 text-sub ${className}`} role="status">
      <Loader2 className="spin" size={18} aria-hidden />
      <span>{label ?? t('common.loading')}</span>
    </span>
  );
}

export function Loading({ rows = 3, card = true }: { rows?: number; card?: boolean }) {
  const t = useT();
  return (
    <div aria-busy="true" aria-live="polite" className="flex flex-col gap-3">
      <span className="sr-only">{t('common.loading')}</span>
      {Array.from({ length: rows }).map((_, i) => <div key={i} className={`skeleton ${card ? 'h-28' : 'h-6'}`} />)}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { errorText, t } = useApp();
  return (
    <div className="notice notice-danger flex items-start gap-3" role="alert">
      <AlertTriangle size={20} className="mt-0.5 shrink-0 text-danger" aria-hidden />
      <div className="flex-1">
        <p className="font-semibold">{errorText(error)}</p>
        {onRetry && <button type="button" className="btn btn-sm btn-outline mt-2" onClick={onRetry}>{t('common.retry')}</button>}
      </div>
    </div>
  );
}

export function Empty({ title, body, action, icon }: { title: string; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card p-8 text-center flex flex-col items-center gap-3 bg-bg2 border-dashed">
      {icon && <div className="text-sub" aria-hidden>{icon}</div>}
      <p className="font-semibold text-[17px]">{title}</p>
      {body && <div className="text-sub max-w-md">{body}</div>}
      {action}
    </div>
  );
}

/** Render loading / error / content for a useQuery result. */
export function Async<T>({ q, children, rows }: { q: { data: T | null; error: unknown; loading: boolean; reload: () => void }; children: (d: T) => ReactNode; rows?: number }) {
  if (q.loading && !q.data) return <Loading rows={rows} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return null;
  return <>{children(q.data)}</>;
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pt-6 pb-5 sm:pt-10 sm:pb-6">
      <div className="min-w-0">
        {eyebrow && <div className="text-sm font-semibold text-accent mb-1">{eyebrow}</div>}
        <h1 className="text-[28px] sm:text-[36px] font-extrabold">{title}</h1>
        {subtitle && <p className="text-sub mt-2 max-w-2xl text-[16px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Field({ label, hint, error, children, required, id: idProp }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string; required?: boolean }) => ReactNode; required?: boolean; id?: string }) {
  const gen = useId();
  const id = idProp ?? gen;
  const desc = [hint ? `${id}-h` : '', error ? `${id}-e` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id} className="label">{label}{required && <span className="text-danger" aria-hidden> *</span>}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': desc, required })}
      {hint && <p id={`${id}-h`} className="hint">{hint}</p>}
      {error && <p id={`${id}-e`} className="err">{error}</p>}
    </div>
  );
}

/** Accessible modal built on <dialog> (focus trap + Esc handled by the browser). */
export function Dialog({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  const titleId = useId();
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (!open) return;
    const trigger = document.activeElement;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); onClose(); }
      }}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={`m-auto p-0 rounded-[24px] border border-line bg-card text-ink shadow-card max-h-[90vh] backdrop:bg-black/50`}
      style={{ width: `min(94vw, ${wide ? 760 : 520}px)` }}>
      {open && (
        <div className="flex flex-col max-h-[90vh]">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-line">
            <h2 id={titleId} className="text-[18px] font-bold">{title}</h2>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t('common.close')}><X size={20} /></button>
          </div>
          <div className="px-5 py-4 overflow-y-auto">{children}</div>
          {footer && <div className="px-5 py-4 border-t border-line flex flex-wrap justify-end gap-2">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function DemoBadge({ show }: { show?: boolean }) {
  const t = useT();
  if (!show) return null;
  return <span className="badge badge-warn" title={t('common.demoHint')}>{t('common.demo')}</span>;
}

/** `guest`: what a signed-out visitor sees instead of being sent straight to the sign-in form. Links that carry something to open (a query or a fragment) still go to sign-in, which returns to them. */
export function RequireAuth({ children, guest }: { children: ReactNode; guest?: ReactNode }) {
  const { user, ready } = useApp();
  const loc = useLocation();
  if (!ready) return <div className="container-op py-16"><Spinner /></div>;
  if (!user && guest && !loc.search && !loc.hash) return <>{guest}</>;
  if (!user) return <Navigate to={`/signin?next=${encodeURIComponent(loc.pathname + loc.search + loc.hash)}`} replace />;
  return <>{children}</>;
}

export function SignInPrompt({ text }: { text?: string }) {
  const t = useT();
  const loc = useLocation();
  const next = encodeURIComponent(loc.pathname + loc.search + loc.hash);
  return (
    <div className="notice notice-accent flex flex-wrap items-center gap-3 justify-between">
      <span>{text ?? t('auth.signInToContinue')}</span>{' '}
      <span className="flex flex-wrap gap-2">
        <Link to={`/signin?next=${next}`} className="btn btn-sm btn-primary">{t('nav.signIn')}</Link>{' '}
        <Link to={`/signup?next=${next}`} className="btn btn-sm btn-outline">{t('nav.signUp')}</Link>
      </span>
    </div>
  );
}

export function Section({ title, action, children, className = '', id }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`mt-10 scroll-mt-24 ${className}`}>
      <div className="flex items-end justify-between gap-3 mb-4">
        <h2 className="text-[22px] font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode; count?: number }[]; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  // Phones show one swipeable row: keep the open tab in view without moving the page.
  useEffect(() => {
    const el = row.current; const on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, [value]);
  return (
    <div ref={row} className="tabbar" role="tablist" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" role="tab" aria-selected={value === it.id} className={`chip ${value === it.id ? 'is-active' : ''}`} onClick={() => onChange(it.id)}
          onFocus={(e) => { try { e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* old browsers */ } }}>
          {it.label}{typeof it.count === 'number' && it.count > 0 && <span className="badge !py-0 !px-1.5">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).map((s) => s[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?';
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span aria-hidden className="inline-flex items-center justify-center rounded-full font-bold shrink-0 text-[13px]"
      style={{ width: size, height: size, background: `hsl(${h} 70% 92%)`, color: `hsl(${h} 55% 28%)` }}>{initials}</span>
  );
}

export function CopyButton({ text, label, className = 'btn btn-sm btn-outline' }: { text: string; label?: string; className?: string }) {
  const { t, toast } = useApp();
  return (
    <button type="button" className={className} onClick={async () => {
      try { await navigator.clipboard.writeText(text); toast(t('common.copied')); } catch { toast(t('common.copyFailed'), 'error'); }
    }}>{label ?? t('common.copy')}</button>
  );
}
