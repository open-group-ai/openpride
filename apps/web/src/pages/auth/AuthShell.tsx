import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useT } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';
import { PHOTOS } from '../../lib/photos';

/** Only allow same-site relative redirects. */
export function safeNext(v: string | null) {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : '/';
}

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const t = useT();
  useDocumentTitle(title);
  return (
    <div className="container-op py-6 sm:py-12 grid grid-cols-1 items-stretch gap-10 min-[900px]:grid-cols-2">
      <div className="hidden min-[900px]:block relative overflow-hidden rounded-[24px] bg-[#1a0b3d] min-h-[560px]">
        <img src={PHOTOS.hero.src2} alt="" className="absolute inset-0 w-full h-full object-cover object-[12%_50%]" />
        <span className="absolute inset-0 bg-gradient-to-t from-[#1a0b3d] via-[#1a0b3d]/20 to-transparent" aria-hidden />
        <p className="absolute inset-x-8 bottom-8 text-white text-[34px] font-extrabold leading-[1.1] text-balance">{t('landing.title')}</p>
      </div>
      <div className="mx-auto w-full max-w-[440px] self-center">
        <div className="card card-shadow p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="text-[26px] font-extrabold">{title}</h1>
            {subtitle && <p className="text-sub">{subtitle}</p>}
          </div>
          {children}
        </div>
        {footer && <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[15px] text-sub">{footer}</div>}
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
