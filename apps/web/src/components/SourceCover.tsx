import { Newspaper } from 'lucide-react';

/** White text on every pair passes 4.5:1. Publisher photos are not licensed to us, so the source name is the visual. */
const TONES = [['#5b21b6', '#2e1065'], ['#9d174d', '#500724'], ['#1e40af', '#172554'], ['#065f46', '#022c22'], ['#9a3412', '#431407'], ['#155e75', '#083344']];

export function sourceTone(name: string) {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

export function SourceCover({ name, large = false, className = '' }: { name: string; large?: boolean; className?: string }) {
  const [a, b] = sourceTone(name);
  return (
    <span className={`relative flex items-end overflow-hidden text-white ${large ? 'p-6 min-h-[150px]' : 'p-4 min-h-[88px]'} ${className}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
      <Newspaper aria-hidden size={large ? 132 : 84} strokeWidth={1.25} className="absolute -right-3 -top-3 opacity-15" />
      <span className={`relative font-extrabold tracking-tight leading-tight line-clamp-2 ${large ? 'text-[28px]' : 'text-[18px] max-sm:text-[16px] [overflow-wrap:anywhere]'}`}>{name}</span>
    </span>
  );
}
