// Only the opaque reference may enter browser history. Keep at most one pending question per tab.
type Handoff = { ref: string; message: string; member: string | null; expires: number };
let pending: Handoff | undefined;

export function prepareQuestion(message: string, member: string | null) {
  const ref = crypto.randomUUID();
  pending = { ref, message, member, expires: Date.now() + 60_000 };
  return { conciergeRef: ref };
}

export function takeQuestion(ref: unknown, member: string | null) {
  if (!pending || pending.ref !== ref) return null;
  const question = pending;
  pending = undefined;
  return question.member === member && Date.now() < question.expires ? question.message : null;
}
