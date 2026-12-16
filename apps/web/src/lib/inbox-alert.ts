const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function itemId(value: unknown) {
  return typeof value === 'string' && uuid.test(value) ? value.toLowerCase() : null;
}

export function focusedItem(hash: string) {
  return hash.startsWith('#item-') ? itemId(hash.slice(6)) : null;
}

export function inboxAlertLink(n: {kind:string;payload:Record<string,unknown>}) {
  const id = n.kind === 'inbox.changed' && itemId(n.payload?.itemId);
  return id ? '/me/inbox#item-' + id : null;
}

const labels = new Map([
  ['starts_at','time'], ['ends_at','time'], ['timezone','zone'], ['venue','venue'],
  ['price','price'], ['currency','price'], ['is_free','price'], ['cancelled','status'],
]);

export function changedFields(fields: unknown) {
  const keys = new Set<string>();
  if (Array.isArray(fields)) for (const field of fields) {
    const key = labels.get(field);
    if (key) keys.add('inbox.' + key);
  }
  return [...keys];
}
