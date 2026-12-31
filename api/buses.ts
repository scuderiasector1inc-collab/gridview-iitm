/**
 * Vercel Serverless Function proxy for live IIT Madras bus & e-cart GPS data
 * sourced from `https://traveliitmapi.mydigipin.in` (backend powering mm.themint.space).
 *
 * Avoids browser CORS restrictions and caches live snapshots for ~4 seconds
 * (bus stops are cached longer at ~10 minutes).
 */

const UPSTREAM_BASE = 'https://traveliitmapi.mydigipin.in';
const LIVE_CACHE_TTL_MS = 4000;
const STOPS_CACHE_TTL_MS = 10 * 60 * 1000;

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

let liveCache: CacheEntry<unknown> | null = null;
let stopsCache: CacheEntry<unknown[]> | null = null;

async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Upstream ${url} returned HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getBusStops(): Promise<unknown[]> {
  if (stopsCache && Date.now() - stopsCache.fetchedAt < STOPS_CACHE_TTL_MS) {
    return stopsCache.data;
  }
  try {
    const json = (await fetchJson(
      `${UPSTREAM_BASE}/api/campus/search?q=stop&limit=50`
    )) as { results?: Array<{ type?: string; category?: string }> };
    const stops = (json.results ?? []).filter(
      (r) => r.type === 'bus_stop' || /stop/i.test(r.category ?? '')
    );
    stopsCache = { data: stops, fetchedAt: Date.now() };
    return stops;
  } catch {
    return stopsCache?.data ?? [];
  }
}

export interface VercelLikeRequest {
  method?: string;
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=4, stale-while-revalidate=4');

  if (liveCache && Date.now() - liveCache.fetchedAt < LIVE_CACHE_TTL_MS) {
    res.status(200).json(liveCache.data);
    return;
  }

  try {
    const [liveRaw, routesRaw, stops] = await Promise.all([
      fetchJson(`${UPSTREAM_BASE}/api/vehicle-data/live`),
      fetchJson(`${UPSTREAM_BASE}/api/vehicle-route/active`),
      getBusStops(),
    ]);

    const live = liveRaw as {
      success?: boolean;
      vehicles?: Array<Record<string, unknown>>;
      generatedAt?: string;
      serverNow?: string;
    };
    const routes = routesRaw as {
      success?: boolean;
      rows?: Array<{ vehicleNo?: string; routeCode?: string; active?: boolean }>;
    };

    const routeByVehicle = new Map<string, string>();
    for (const row of routes.rows ?? []) {
      if (row.active !== false && row.vehicleNo && row.routeCode) {
        routeByVehicle.set(String(row.vehicleNo).toUpperCase(), String(row.routeCode));
      }
    }

    const vehicles = (live.vehicles ?? []).map((v) => {
      const no = String(v.vehicleNo ?? v.vehicleno ?? '').toUpperCase();
      return {
        ...v,
        routeCode: routeByVehicle.get(no) ?? null,
      };
    });

    const payload = {
      success: true,
      source: UPSTREAM_BASE,
      vehicles,
      stops,
      generatedAt: live.generatedAt ?? new Date().toISOString(),
      serverNow: live.serverNow ?? new Date().toISOString(),
      cachedAt: new Date().toISOString(),
    };

    liveCache = { data: payload, fetchedAt: Date.now() };
    res.status(200).json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach live bus tracking API';
    res.status(502).json({
      success: false,
      error: message,
      vehicles: [],
      stops: stopsCache?.data ?? [],
    });
  }
}
