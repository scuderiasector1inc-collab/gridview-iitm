import * as THREE from 'three';
import {
  MOVING_MOUNTAINS_STOPS,
  type OfficialTransitStop,
} from '../../data/extraLandmarks';
import { computeCampusRoute, type RoadGraph, type RouteResult } from './navigation';
import type { LiveVehicle } from './transit';

/**
 * Official ordered Moving Mountains route definitions extracted from `mm.themint.space`.
 * Preserves exact boarding -> alighting sequence so we never route backward on a one-way loop!
 */
interface OfficialOrderedRoute {
  code: string;
  label: string;
  vehicleKind: 'BUS' | 'EV';
  /** If true, vehicle runs express point-to-point and does NOT pick up/drop off at intermediate stops */
  expressOnly?: boolean;
  stopIds: number[];
}

const ORDERED_ROUTES: OfficialOrderedRoute[] = [
  {
    code: 'HOSTEL_MAIN',
    label: 'Hostel → Main Gate',
    vehicleKind: 'BUS',
    stopIds: [26, 24, 22, 20, 6, 5, 3, 1, 2, 4, 7, 8, 10, 12, 14, 16, 18],
  },
  {
    code: 'MAIN_HOSTEL',
    label: 'Main Gate → Hostel',
    vehicleKind: 'BUS',
    stopIds: [18, 17, 15, 13, 11, 9, 6, 5, 3, 1, 2, 4, 7, 19, 21, 23, 25, 26],
  },
  {
    code: 'CAMPUS_CART_GC',
    label: 'Hostel → GC (Cart)',
    vehicleKind: 'EV',
    stopIds: [26, 24, 22, 20, 6, 5, 3, 2, 4, 7, 19],
  },
  {
    code: 'CAMPUS_CART_HOSTEL',
    label: 'GC → Hostel (Cart)',
    vehicleKind: 'EV',
    stopIds: [19, 21, 23, 25, 26],
  },
  {
    code: 'RP_ED',
    label: 'Research Park → ED',
    vehicleKind: 'EV',
    expressOnly: true,
    // Express point-to-point only (does not stop at intermediate stops)
    stopIds: [28, 29],
  },
  {
    code: 'ED_RP',
    label: 'ED → Research Park',
    vehicleKind: 'EV',
    expressOnly: true,
    // Express point-to-point only (does not stop at intermediate stops)
    stopIds: [29, 28],
  },
];

function isResearchParkExpressCart(v: LiveVehicle): boolean {
  const no = v.vehicleNo.toUpperCase();
  const rc = (v.routeCode ?? '').toUpperCase();
  return /-RP\b|\bRP\b/i.test(no) || rc === 'RP_ED' || rc === 'ED_RP';
}

const STOP_BY_ID = new Map<number, OfficialTransitStop>(
  MOVING_MOUNTAINS_STOPS.map((s) => [s.id, s])
);

export interface TransitItinerary {
  routeCode: string;
  routeLabel: string;
  vehicleKind: 'BUS' | 'EV';
  boardingStop: OfficialTransitStop;
  alightingStop: OfficialTransitStop;
  /** Exact matched live vehicle plate/number (null if no live vehicle is currently reporting) */
  liveVehicle: LiveVehicle | null;
  waitMinutes: number;
  walkToStop: RouteResult;
  busRide: RouteResult;
  walkFromStop: RouteResult;
  totalMinutes: number;
  totalMeters: number;
  walkDirectMinutes: number;
  isWalkingFaster: boolean;
  stopsCount: number;
}

/**
 * Matches the best live bus/E-cart serving `routeCode` approaching `boardingStop`.
 * Never invents fake plate numbers — returns `null` when no live vehicle matches.
 */
function matchLiveVehicleForRoute(
  routeCode: string,
  vehicleKind: 'BUS' | 'EV',
  expressOnly: boolean | undefined,
  boardingStop: OfficialTransitStop,
  liveVehicles: LiveVehicle[]
): { vehicle: LiveVehicle | null; waitMinutes: number } {
  const kindPool = expressOnly
    ? liveVehicles.filter((v) => v.kind === 'EV' && isResearchParkExpressCart(v))
    : liveVehicles.filter(
        (v) => v.kind === vehicleKind && !isResearchParkExpressCart(v)
      );

  if (kindPool.length === 0) {
    return { vehicle: null, waitMinutes: vehicleKind === 'BUS' ? 5 : 4 };
  }

  // Strongly prefer vehicles explicitly assigned to this exact routeCode
  const assigned = kindPool.filter(
    (v) => (v.routeCode ?? '').toUpperCase() === routeCode.toUpperCase()
  );
  const searchPool = assigned.length > 0 ? assigned : kindPool;

  let best: LiveVehicle | null = null;
  let bestDist = Infinity;
  for (const v of searchPool) {
    const d = Math.hypot(v.x - boardingStop.x, v.z - boardingStop.z);
    if (d < bestDist) {
      bestDist = d;
      best = v;
    }
  }

  if (!best) {
    return { vehicle: null, waitMinutes: vehicleKind === 'BUS' ? 5 : 4 };
  }

  if (bestDist < 45) return { vehicle: best, waitMinutes: 0 };
  const speedKmh = best.speed >= 4 ? Math.min(35, best.speed) : vehicleKind === 'BUS' ? 18 : 14;
  const waitMin = Math.max(1, Math.round((bestDist * 1.2) / ((speedKmh * 1000) / 60)));
  return { vehicle: best, waitMinutes: waitMin };
}

/**
 * Computes the best Google Maps-style Walk → Bus/E-Cart → Walk itinerary between
 * `start` and `end` using official ordered Moving Mountains routes, exact road-verified
 * paths, and real live vehicles from `/api/buses`.
 */
export function computeTransitItinerary(
  graph: RoadGraph,
  start: THREE.Vector3,
  end: THREE.Vector3,
  liveVehicles: LiveVehicle[],
  walkDirectRoute: RouteResult | null
): TransitItinerary | null {
  if (MOVING_MOUNTAINS_STOPS.length === 0) return null;

  let bestCandidate: {
    route: OfficialOrderedRoute;
    boarding: OfficialTransitStop;
    alighting: OfficialTransitStop;
    stopsCount: number;
    score: number;
    walk1Dist: number;
    rideDist: number;
    walk2Dist: number;
    liveVehicle: LiveVehicle | null;
    waitMinutes: number;
  } | null = null;

  // Evaluate every valid ordered (boardingIndex < alightingIndex) pair across all 4 official routes
  for (const route of ORDERED_ROUTES) {
    const validStops = route.stopIds
      .map((id) => STOP_BY_ID.get(id))
      .filter((s): s is OfficialTransitStop => Boolean(s));

    for (let i = 0; i < validStops.length - 1; i++) {
      const board = validStops[i];
      const walk1Dist = Math.hypot(board.x - start.x, board.z - start.z);
      // Ignore impractical boarding walks (> 900m) when better stops exist
      if (walk1Dist > 1200) continue;

      for (let j = i + 1; j < validStops.length; j++) {
        const alight = validStops[j];
        const walk2Dist = Math.hypot(end.x - alight.x, end.z - alight.z);
        if (walk2Dist > 1200) continue;

        const rideDist = Math.hypot(alight.x - board.x, alight.z - board.z);
        // Skip trivial 1-hop micro rides where endpoints are practically the same spot
        if (rideDist < 80) continue;

        const { vehicle, waitMinutes } = matchLiveVehicleForRoute(
          route.code,
          route.vehicleKind,
          route.expressOnly,
          board,
          liveVehicles
        );

        const rideSpeed = route.vehicleKind === 'BUS' ? 300 : 230; // m/min (~18 / ~14 km/h)
        const estMinutes =
          (walk1Dist * 1.18) / 80 +
          waitMinutes +
          (rideDist * 1.25) / rideSpeed +
          (walk2Dist * 1.18) / 80;

        // Slight bonus if a real live bus explicitly matches this exact routeCode
        const exactRouteBonus =
          vehicle && (vehicle.routeCode ?? '').toUpperCase() === route.code ? -1.0 : 0;
        const score = estMinutes + exactRouteBonus;

        if (!bestCandidate || score < bestCandidate.score) {
          bestCandidate = {
            route,
            boarding: board,
            alighting: alight,
            stopsCount: j - i,
            score,
            walk1Dist,
            rideDist,
            walk2Dist,
            liveVehicle: vehicle,
            waitMinutes,
          };
        }
      }
    }
  }

  if (!bestCandidate) return null;

  const boardVec = new THREE.Vector3(
    bestCandidate.boarding.x,
    graph.roadY,
    bestCandidate.boarding.z
  );
  const alightVec = new THREE.Vector3(
    bestCandidate.alighting.x,
    graph.roadY,
    bestCandidate.alighting.z
  );

  // Build exact road-verified 3D geometry for all 3 legs!
  const walkToStop = computeCampusRoute(graph, start, boardVec, 0.45, 'walk');
  const busRide = computeCampusRoute(graph, boardVec, alightVec, 0.55, 'cycle');
  const walkFromStop = computeCampusRoute(graph, alightVec, end, 0.45, 'walk');

  // Recompute exact realistic ride ETA based on actual road-graph distance
  const busSpeedMpm = bestCandidate.route.vehicleKind === 'BUS' ? 300 : 230;
  busRide.etaMinutes = Math.max(1, Math.round(busRide.distanceMeters / busSpeedMpm));

  const totalMinutes =
    walkToStop.etaMinutes +
    bestCandidate.waitMinutes +
    busRide.etaMinutes +
    walkFromStop.etaMinutes;

  const totalMeters =
    walkToStop.distanceMeters + busRide.distanceMeters + walkFromStop.distanceMeters;

  const walkDirectMinutes = walkDirectRoute?.etaMinutes ?? Math.max(1, Math.round(totalMeters / 80));

  return {
    routeCode: bestCandidate.route.code,
    routeLabel: bestCandidate.route.label,
    vehicleKind: bestCandidate.route.vehicleKind,
    boardingStop: bestCandidate.boarding,
    alightingStop: bestCandidate.alighting,
    liveVehicle: bestCandidate.liveVehicle,
    waitMinutes: bestCandidate.waitMinutes,
    walkToStop,
    busRide,
    walkFromStop,
    totalMinutes,
    totalMeters,
    walkDirectMinutes,
    isWalkingFaster: walkDirectMinutes <= totalMinutes,
    stopsCount: bestCandidate.stopsCount,
  };
}
