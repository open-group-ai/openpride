import { z } from 'zod';
import { safeGetText } from './safeFetch.ts';

const bounds = new Map([
  ['lisboa', [38.69, -9.23, 38.80, -9.09]],
  ['porto', [41.13, -8.69, 41.19, -8.55]],
]);
const point = z.object({ lat: z.number(), lon: z.number() });
const venue = z.object({
  type: z.enum(['node','way','relation']), id: z.number().int().positive().safe(),
  center: point.optional(),
  tags: z.object({
    name: z.string().trim().min(2).max(160), lgbtq: z.enum(['primary','welcome']),
    amenity: z.enum(['bar','cafe','restaurant','nightclub','pub','community_centre']),
    access: z.enum(['yes','customers','permissive']).optional(),
    building: z.enum(['commercial','retail','public','yes']).optional(),
  }),
});
export const attribution = '© OpenStreetMap contributors';
export function candidates(city: string, data: unknown) {
  const box = bounds.get(city);
  if (!box) throw Error('unsupported_city');
  const [south, west, north, east] = box;
  const { elements } = z.object({ remark: z.never().optional(), elements: z.array(z.unknown()).max(200) }).parse(data);
  const seen = new Set<string>();
  return elements.flatMap(raw => {
    const parsed = venue.safeParse(raw);
    if (!parsed.success) return [];
    const { type, id, tags, center } = parsed.data;
    const position = point.safeParse(type === 'node' ? raw : center);
    if (!position.success) return [];
    const { lat, lon } = position.data;
    const key = type + '/' + id;
    if (lat < south || lat > north || lon < west || lon > east || seen.has(key)) return [];
    seen.add(key);
    const kind = ({ pub: 'bar', nightclub: 'club', community_centre: 'community_center' } as Record<string,string>)[tags.amenity] ?? tags.amenity;
    return [{ key, name: tags.name, kind, lat, lng: lon, url: 'https://www.openstreetmap.org/' + key }];
  }).sort((a,b) => a.key.localeCompare(b.key));
}

let testProvider: ((city: string) => ReturnType<typeof candidates>) | undefined;
export function setOverpassForTests(provider?: typeof testProvider) {
  if (process.env.OPENPRIDE_ENV !== "test") throw Error("test_only");
  testProvider = provider;
}

export async function overpass(city: string) {
  if (testProvider) return testProvider(city);
  const box = bounds.get(city);
  if (!box) return null;
  const query = '[out:json][timeout:10];nwr["lgbtq"~"^(primary|welcome)$"]["amenity"]["name"](' + box.join(',') + ');out center 200;';
  const url = 'https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(query);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await safeGetText(url, { timeoutMs: 13000, maxBytes: 512000, maxRedirects: 0, accept: 'application/json' });
    if (result?.status === 200) return candidates(city, JSON.parse(result.body));
    if (attempt || result?.retryAfter || (result && result.status < 500)) break;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw Error('overpass_unavailable');
}
