import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useT } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';
import { Logo } from '../../components/Layout';

/** Only allow same-site relative redirects. */
export function safeNext(v: string | null) {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : '/';
}

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useDocumentTitle(title);
  return (
    <div className="container-op py-8 sm:py-14">
      <div className="mx-auto w-full max-w-[440px]">
        <div className="card card-shadow p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <Logo />
            <h1 className="text-[26px] font-extrabold">{title}</h1>
            {subtitle && <p className="text-sub">{subtitle}</p>}
          </div>
          {children}
        </div>
        {footer && <div className="mt-5 text-center text-[15px] text-sub">{footer}</div>}
      </div>
    </div>
  );
}

type InputProps = { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string; required?: boolean };

export function PasswordInput({ p, value, onChange, autoComplete }: { p: InputProps; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const t = useT();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...p} type={show ? 'text' : 'password'} className="input !pr-14" autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="btn btn-ghost btn-icon absolute right-0 top-1/2 -translate-y-1/2 !min-h-[44px]" aria-pressed={show}
        aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')} onClick={() => setShow((s) => !s)}>
        {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </div>
  );
}

export function FormError({ msg }: { msg: string | null }) {
  return <div aria-live="assertive" role="alert">{msg && <p className="notice notice-danger">{msg}</p>}</div>;
}

export type AuthMethods = { sms?:boolean; whatsapp?:boolean; openidentity?:boolean; google?:boolean; apple?:boolean; meta?:boolean; instagram?:boolean; passkeys?: boolean; password: boolean; magicLink: boolean; emailSignup?: boolean; demo?: boolean; note?: string };
