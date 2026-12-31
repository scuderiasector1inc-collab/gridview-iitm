import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const UPSTREAM_BASE = 'https://traveliitmapi.mydigipin.in';
const LIVE_CACHE_TTL_MS = 4000;
const STOPS_CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * Lightweight Vite dev-server middleware serving `/api/buses` without CORS issues
 * and caching live snapshots for ~4 seconds (matching the Vercel `/api/buses.ts` route).
 */
function iitmBusProxyPlugin(): Plugin {
  let liveCache: { body: string; fetchedAt: number } | null = null;
  let stopsCache: { data: unknown[]; fetchedAt: number } | null = null;

  async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function getStops(): Promise<unknown[]> {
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

  return {
    name: 'iitm-bus-proxy',
    configureServer(server) {
      server.middlewares.use('/api/buses', async (req, res) => {
        const method = (req as { method?: string }).method;
        if (method && method !== 'GET') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: false, error: 'Method not allowed' }));
          return;
        }

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'public, max-age=4');

        if (liveCache && Date.now() - liveCache.fetchedAt < LIVE_CACHE_TTL_MS) {
          res.statusCode = 200;
          res.end(liveCache.body);
          return;
        }

        try {
          const [liveRaw, routesRaw, stops] = await Promise.all([
            fetchJson(`${UPSTREAM_BASE}/api/vehicle-data/live`),
            fetchJson(`${UPSTREAM_BASE}/api/vehicle-route/active`),
            getStops(),
          ]);

          const live = liveRaw as {
            vehicles?: Array<Record<string, unknown>>;
            generatedAt?: string;
            serverNow?: string;
          };
          const routes = routesRaw as {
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

          const body = JSON.stringify({
            success: true,
            source: UPSTREAM_BASE,
            vehicles,
            stops,
            generatedAt: live.generatedAt ?? new Date().toISOString(),
            serverNow: live.serverNow ?? new Date().toISOString(),
            cachedAt: new Date().toISOString(),
          });

          liveCache = { body, fetchedAt: Date.now() };
          res.statusCode = 200;
          res.end(body);
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Unable to reach live bus tracking API';
          res.statusCode = 502;
          res.end(
            JSON.stringify({
              success: false,
              error: message,
              vehicles: [],
              stops: stopsCache?.data ?? [],
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), iitmBusProxyPlugin()],
});
