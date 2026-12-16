import { execFile } from 'node:child_process';
import { extractEventDraft } from '../ai/agents.ts';
import { CaptureError, emptyDraft } from './capture.ts';
import { prepareFile } from './intake.ts';
import { extractPrivate } from './privateInbox.ts';

let running = 0;
export async function posterFacts(user: string, mime: string, value: string) {
  const file = await prepareFile(mime,value);
  if (file.kind !== 'image') throw new CaptureError('unsupported_type');
  const result = await extractEventDraft({images:[file.image]},user).catch(() => null);
  if (result) {
    const {draft, uncertain, evidence} = result;
    const fact = (key: keyof typeof draft) =>
      evidence[key] && !uncertain.includes(key) && draft[key] != null ? String(draft[key]).slice(0,200) : null;
    const title = fact('title');
    if (title) return { ...emptyDraft(), title, venue:fact('venue_name'), city:fact('city'),
      starts_at:fact('starts_at'), ends_at:fact('ends_at'), timezone:fact('timezone'),
      price:fact('cost_min'), currency:fact('currency'), accessibility:fact('accessibility'),
      is_free:fact('is_free') ? draft.is_free ?? null : null };
  }
  // No file on disk, inherited credentials or unbounded decoder processes.
  if (running >= 2) throw new CaptureError('rate_limited');
  running++;
  try {
    const text = await new Promise<string>((resolve,reject) => {
      const child = execFile('/usr/bin/prlimit',['--as=536870912','--cpu=8','--','/usr/bin/tesseract',
        'stdin','stdout','-l','eng+por+spa'], {env:{OMP_THREAD_LIMIT:'1'},timeout:10000,maxBuffer:65536},
        (err,out) => err ? reject(new CaptureError('unreadable')) : resolve(out.trim()));
      child.stdin?.on('error', () => reject(new CaptureError('unreadable')));
      child.stdin?.end(Buffer.from(file.image.data_base64,'base64'));
    });
    if (!text) throw new CaptureError('unreadable');
    return extractPrivate('poster',text);
  } finally { running--; }
}
