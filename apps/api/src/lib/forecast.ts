// Only fixed city centres go to Open-Meteo. Never forward listing data or request headers.
const centres = new Map([['lisboa', '38.72,-9.14'], ['lisbon', '38.72,-9.14'], ['porto', '41.15,-8.61']]);
type Listing = {
  outdoor: boolean; country: string; city: string | null; status: string; visibility: string; stale_unlisted: boolean;
  address_private: string | null; is_demo: boolean; starts_at: Date | string;
};
type Forecast = { temperature: number; precipitation: number };
const hour = 3600000;
export function forecastReader(key: string | undefined, request = fetch) {
  const cache = new Map<string, { expires: number; data: Promise<Map<number, Forecast>> }>();
  async function load(point: string) {
    const result = new Map<number, Forecast>();
    const [latitude, longitude] = point.split(',');
    const url = new URL('https://customer-api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({ latitude, longitude, apikey: key!,
      hourly: 'temperature_2m,precipitation_probability', timeformat: 'unixtime', forecast_days: '7' }).toString();
    try {
      const res = await request(url, { redirect: 'error', signal: AbortSignal.timeout(1200) });
      if (!res.ok) return result;
      const { hourly: h } = await res.json();
      if (!Array.isArray(h?.time) || h.time.length > 168) return result;
      for (const [i, time] of h.time.entries()) {
        const temp = h.temperature_2m?.[i], rain = h.precipitation_probability?.[i];
        if (Number.isSafeInteger(time) && Number.isFinite(temp) && Math.abs(temp) <= 70 &&
            Number.isFinite(rain) && rain >= 0 && rain <= 100)
          result.set(time * 1000, { temperature: Math.round(temp), precipitation: Math.round(rain) });
      }
    } catch { /* Keep upstream errors and credential-bearing URLs out of logs. */ }
    return result;
  }
  return async (e: Listing, physical: boolean, now = Date.now()) => {
    const point = centres.get(e.city?.trim().toLowerCase() ?? '');
    const at = new Date(e.starts_at).getTime();
    if (!key || !e.outdoor || !physical || !point || e.country !== 'PT' || e.visibility !== 'public' || e.status !== 'published' ||
        e.stale_unlisted || e.is_demo || e.address_private || !Number.isFinite(at) || at < now || at >= now + 168 * hour) return null;
    let entry = cache.get(point);
    if (!entry || entry.expires <= now) {
      entry = { expires: now + hour, data: load(point) };
      cache.set(point, entry);
    }
    return (await entry.data).get(Math.floor(at / hour) * hour) ?? null;
  };
}
export const eventForecast = forecastReader(process.env.OPEN_METEO_API_KEY);
