// Fragments stay out of HTTP requests. Keep supporting outstanding query links.
export function emailToken(query: URLSearchParams, hash: string) {
  const fragment = new URLSearchParams(hash.slice(1));
  const values = [...fragment.getAll('token'), ...query.getAll('token')];
  return values.length === 1 && values[0] ? values[0] : null;
}
