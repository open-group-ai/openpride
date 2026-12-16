import { z } from 'zod';
import type { PlannedRow } from '../lib/sourceImport.ts';
import { inferJson, UNTRUSTED_NOTE, wrapUntrusted } from './gateway.ts';

const result = z.object({
  flags: z.array(z.object({
    index: z.number().int().min(0).max(11),
    reason: z.enum(['safety', 'age', 'price', 'time']),
  }).strict()).max(48),
}).strict();

function review(prompt: string, userId: string | null) {
  return inferJson('safety.triage', result,
    'Flag only concrete concerns for a human steward. Return {"flags":[{"index":0,"reason":"time"}]} or an empty flags array. ' +
    'Use safety for harassment, outing or coercive requests, age for stated restrictions, price or time for contradictory facts. ' +
    'Never flag LGBTQ+ identity, health or support topics themselves. Never decide publication. ' + UNTRUSTED_NOTE,
    wrapUntrusted(prompt), { userId, maxTokens: 600 });
}

// Reviewed public websites only. System refreshes have no member budget. One bounded call,
// no pasted files, private feeds, links, contact fields or model-authored copy.
export async function reviewPublicPreview(rows: PlannedRow[], userId: string | null, run: (prompt: string, userId: string | null) => Promise<unknown> = review) {
  const candidates = rows.filter(row => row.action === 'create' || row.action === 'update').slice(0, 12);
  if (!candidates.length) return;
  const excerpt = (text: string) => text.replace(/\S*(?:@|https?:\/\/|www\.)\S*|\+?\d[\d ().-]{7,}\d/gi, '[…]').slice(0, 320);
  const prompt = JSON.stringify(candidates.map((r, index) => ({
    index, title: excerpt(r.title), description: excerpt(r.description ?? ''),
    start: r.startsAt, end: r.endsAt, free: r.isFree, price: r.costMin,
  })));
  try {
    const { flags } = result.parse(await run(prompt, userId));
    for (const { index, reason } of flags) {
      const row = candidates[index];
      if (row) row.warnings = [...new Set([...(row.warnings ?? []), 'ai_' + reason])];
    }
  } catch {
    // The gateway records failures. Preserve deterministic checks and human review.
  }
}
