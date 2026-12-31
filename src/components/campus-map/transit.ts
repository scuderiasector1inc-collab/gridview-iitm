/**
 * Real-time IIT Madras Public Transport types & exact Blender coordinate conversion.
 *
 * Uses the exact Blender export origin for `/models/campus_exterior.glb`:
 * - ORIGIN_LAT = 12.9905
 * - ORIGIN_LON = 80.2345
 * - x = (lon - 80.2345) * 111320 * Math.cos(12.9905 * Math.PI / 180)
 * - z = -((lat - 12.9905) * 110540)
 * - y = 1.2
 */

export const CAMPUS_ORIGIN_LAT = 12.9905;
export const CAMPUS_ORIGIN_LON = 80.2345;
export const METERS_PER_DEG_LAT = 110540;
export const METERS_PER_DEG_LON = 111320 * Math.cos((CAMPUS_ORIGIN_LAT * Math.PI) / 180);

export type VehicleKind = 'BUS' | 'EV';
export type TransitFilter = 'all' | 'BUS' | 'EV';

export interface LiveVehicle {
  vehicleNo: string;
  kind: VehicleKind;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  motionStatus: 'MOVING' | 'STOPPED' | string;
  timestamp: string;
  positionAgeSeconds: number;
  routeCode: string | null;
  routeLabel: string;
  /** Local 3D coordinates inside `/models/campus_exterior.glb` */
  x: number;
  y: number;
  z: number;
}

export interface BusStop {
  id: string;
  name: string;
  shortName: string;
  directionHint: string | null;
  latitude: number;
  longitude: number;
  x: number;
  y: number;
  z: number;
}

export interface StopArrival {
  stop: BusStop;
  nearestVehicle: LiveVehicle | null;
  distanceMeters: number | null;
  etaLabel: string;
  etaMinutes: number | null;
}

export interface TransitSnapshot {
  vehicles: LiveVehicle[];
  stops: BusStop[];
  generatedAt: string;
}

/**
 * Converts real WGS84 (lat, lon) coordinates directly into `/models/campus_exterior.glb`
 * local 3D coordinates matching the Blender export origin.
 */
export function gpsToCampusXZ(
  lat: number,
  lon: number,
  y = 1.2
): { x: number; y: number; z: number } {
  return {
    x: (lon - CAMPUS_ORIGIN_LON) * METERS_PER_DEG_LON,
    y,
    z: -((lat - CAMPUS_ORIGIN_LAT) * METERS_PER_DEG_LAT),
  };
}

/**
 * Human-readable labels for active route codes returned by `/api/vehicle-route/active`.
 */
export function formatRouteCode(routeCode?: string | null): string {
  switch ((routeCode ?? '').toUpperCase()) {
    case 'MAIN_HOSTEL':
      return 'Main Gate → Hostel';
    case 'HOSTEL_MAIN':
      return 'Hostel → Main Gate';
    case 'RP_ED':
      return 'Research Park → ED';
    case 'ED_RP':
      return 'ED → Research Park';
    case '':
      return 'Campus Loop';
    default:
      return routeCode!.replace(/_/g, ' → ');
  }
}

/**
 * Splits a verbose OSM stop name like `"Admin Bus Stop(Towards Main Gate/Taramani Gate)"`
 * into a crisp display name and optional direction badge.
 */
function parseStopName(rawName: string): { shortName: string; directionHint: string | null } {
  const match = rawName.match(/^([^(]+)\(([^)]*)\)?/);
  if (!match) {
    return {
      shortName: rawName.replace(/\s*Bus Stop\s*/i, ' ').trim(),
      directionHint: null,
    };
  }
  const shortName = match[1].replace(/\s*Bus Stop\s*/i, ' ').trim();
  const dir = match[2]
    .replace(/^Towards\s*/i, '')
    .replace(/Velacherry/gi, 'Velachery')
    .trim();
  return {
    shortName: shortName || rawName,
    directionHint: dir || null,
  };
}

/**
 * Fetches live IIT Madras buses, e-carts, active routes, and stops from our
 * server-side proxy (`/api/buses` — handled by Vite dev middleware or Vercel function).
 */
export async function fetchTransitSnapshot(signal?: AbortSignal): Promise<TransitSnapshot> {
  const res = await fetch('/api/buses', { signal, headers: { Accept: 'application/json' } });
  const json = (await res.json()) as {
    success?: boolean;
    error?: string;
    vehicles?: Array<Record<string, unknown>>;
    stops?: Array<Record<string, unknown>>;
    generatedAt?: string;
  };

  if (!res.ok || !json.success) {
    throw new Error(json.error || `Bus feed returned HTTP ${res.status}`);
  }

  const vehicles: LiveVehicle[] = [];
  for (const raw of json.vehicles ?? []) {
    const lat = Number(raw.latitude);
    const lon = Number(raw.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const vehicleNo = String(raw.vehicleNo ?? raw.vehicleno ?? '').trim();
    if (!vehicleNo) continue;

    const kind: VehicleKind = String(raw.kind ?? '').toUpperCase() === 'BUS' ? 'BUS' : 'EV';
    const routeCode = raw.routeCode ? String(raw.routeCode) : null;
    const pos = gpsToCampusXZ(lat, lon, 1.2);

    vehicles.push({
      vehicleNo,
      kind,
      latitude: lat,
      longitude: lon,
      speed: Number.isFinite(Number(raw.speed)) ? Number(raw.speed) : 0,
      heading: Number.isFinite(Number(raw.heading)) ? Number(raw.heading) : 0,
      motionStatus: String(raw.motionStatus ?? 'STOPPED').toUpperCase(),
      timestamp: String(raw.positionTimestamp ?? raw.timestamp ?? json.generatedAt ?? ''),
      positionAgeSeconds: Number.isFinite(Number(raw.positionAgeSeconds))
        ? Math.max(0, Math.round(Number(raw.positionAgeSeconds)))
        : 0,
      routeCode,
      routeLabel: formatRouteCode(routeCode),
      ...pos,
    });
  }

  const seenStopCoords = new Set<string>();
  const stops: BusStop[] = [];
  for (const raw of json.stops ?? []) {
    const lat = Number(raw.lat ?? raw.latitude);
    const lon = Number(raw.lng ?? raw.lon ?? raw.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const coordKey = `${lat.toFixed(5)}:${lon.toFixed(5)}`;
    if (seenStopCoords.has(coordKey)) continue;
    seenStopCoords.add(coordKey);

    const name = String(raw.name ?? 'Bus Stop').trim();
    const { shortName, directionHint } = parseStopName(name);
    const pos = gpsToCampusXZ(lat, lon, 0.5);

    stops.push({
      id: String(raw.id ?? coordKey),
      name,
      shortName,
      directionHint,
      latitude: lat,
      longitude: lon,
      ...pos,
    });
  }

  return {
    vehicles,
    stops,
    generatedAt: json.generatedAt ?? new Date().toISOString(),
  };
}

/**
 * Computes approximate ETAs from the nearest active vehicle matching `filter`
 * to each real IIT Madras bus stop using live 3D campus distance & speed.
 */
export function computeStopArrivals(
  stops: BusStop[],
  vehicles: LiveVehicle[],
  filter: TransitFilter
): StopArrival[] {
  const pool =
    filter === 'all' ? vehicles : vehicles.filter((v) => v.kind === filter);

  return stops
    .map((stop) => {
      if (pool.length === 0) {
        return {
          stop,
          nearestVehicle: null,
          distanceMeters: null,
          etaLabel: 'No live vehicles',
          etaMinutes: null,
        };
      }

      let best: LiveVehicle | null = null;
      let bestDist = Infinity;
      for (const v of pool) {
        const d = Math.hypot(v.x - stop.x, v.z - stop.z);
        if (d < bestDist) {
          bestDist = d;
          best = v;
        }
      }

      if (!best) {
        return {
          stop,
          nearestVehicle: null,
          distanceMeters: null,
          etaLabel: '—',
          etaMinutes: null,
        };
      }

      const distMeters = Math.round(bestDist);
      if (distMeters < 45) {
        return {
          stop,
          nearestVehicle: best,
          distanceMeters: distMeters,
          etaLabel: 'At stop',
          etaMinutes: 0,
        };
      }

      // Use live speed if moving (> 4 km/h), otherwise realistic campus bus/cart average (~16 km/h)
      const speedKmh = best.speed >= 4 ? Math.min(35, best.speed) : best.kind === 'BUS' ? 18 : 14;
      const metersPerMin = (speedKmh * 1000) / 60;
      // Factor ~1.22 converts straight-line distance to realistic campus road distance
      const etaMin = Math.max(1, Math.round((distMeters * 1.22) / metersPerMin));

      return {
        stop,
        nearestVehicle: best,
        distanceMeters: distMeters,
        etaLabel: `~${etaMin} min`,
        etaMinutes: etaMin,
      };
    })
    .sort((a, b) => (a.distanceMeters ?? 99999) - (b.distanceMeters ?? 99999));
}
