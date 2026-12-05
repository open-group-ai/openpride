import { useCallback, useEffect, useRef, useState } from 'react';
import { get } from './api';
import { useApp } from './app';

export type Query<T> = { data: T | null; error: unknown; loading: boolean; reload: () => void; setData: (fn: T | null | ((d: T | null) => T | null)) => void };

/** GET with loading/error state. Pass null to skip. Re-fetches when the path changes. */
export function useQuery<T = any>(path: string | null): Query<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) { setLoading(false); return; }
    const ac = new AbortController();
    setLoading(true); setError(null);
    get<T>(path, ac.signal)
      .then((d) => { setData(d); setLoading(false); })
      .catch((e) => { if ((e as Error).name !== 'AbortError') { setError(e); setLoading(false); } });
    return () => ac.abort();
  }, [path, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { data, error, loading, reload, setData: setData as Query<T>['setData'] };
}

/** Wrap a mutating call with pending state + localised error toast. Returns the result or undefined on failure. */
export function useAction() {
  const { toast, errorText } = useApp();
  const [pending, setPending] = useState<string | null>(null);
  const run = useCallback(async <R,>(key: string, fn: () => Promise<R>, okText?: string): Promise<R | undefined> => {
    setPending(key);
    try {
      const r = await fn();
      if (okText) toast(okText, 'ok');
      return r;
    } catch (e) {
      toast(errorText(e), 'error');
      return undefined;
    } finally {
      setPending(null);
    }
  }, [toast, errorText]);
  return { pending, run };
}

export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => { if (title) document.title = `${title} · OpenPride`; }, [title]);
}

export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}

export function useMediaQuery(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const fn = () => setM(mq.matches); mq.addEventListener('change', fn); return () => mq.removeEventListener('change', fn); }, [q]);
  return m;
}

export function useOnClickOutside(ref: React.RefObject<HTMLElement | null>, fn: () => void, active = true) {
  const cb = useRef(fn); cb.current = fn;
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) cb.current(); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') cb.current(); };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [ref, active]);
}
