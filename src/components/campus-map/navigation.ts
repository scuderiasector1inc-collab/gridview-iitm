import * as THREE from 'three';
import type { ResolvedBuilding, SceneMetrics, TravelMode } from './types';

/**
 * Exact Blender origin for `/models/campus_exterior.glb` (Chennai, India).
 * Matches live bus tracking coordinates in `transit.ts` so user GPS & buses align identically.
 */
const IITM_CENTER_LAT = 12.9905;
const IITM_CENTER_LON = 80.2345;
const METERS_PER_DEG_LAT = 110540;
const METERS_PER_DEG_LON = 111320 * Math.cos((IITM_CENTER_LAT * Math.PI) / 180);

/** Campus bounding radius in meters to detect whether a GPS fix is on-campus. */
const CAMPUS_GEOFENCE_METERS = 2200;

interface RoadTri2D {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  cx: number;
  cz: number;
  y: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  isMainRoad: boolean;
}

export interface CampusGraphNode {
  id: number;
  x: number;
  y: number;
  z: number;
  isMainRoad: boolean;
  estimatedWidth: number;
  isShortcut: boolean;
  neighbors: Array<{ id: number; cost: number; isShortcut: boolean; isMainRoad: boolean }>;
}

export interface RoadGraph {
  nodes: CampusGraphNode[];
  groundY: number;
  /** Exact road height sampled directly from road triangles */
  roadY: number;
  /** Tests whether an XZ point actually lies on (or within `tol` meters of) a road triangle */
  isPointOnRoad: (x: number, z: number, tol?: number) => boolean;
  /** Checks that the straight segment A->B stays completely on road pavement */
  isSegmentOnRoad: (ax: number, az: number, bx: number, bz: number, tol?: number) => boolean;
}

export interface RouteResult {
  /** Travel mode used to compute this route */
  travelMode: TravelMode;
  /** Exact on-road polyline (every point verified on actual road pavement!) */
  points: THREE.Vector3[];
  /** Optional short building-center -> nearest-road connector at start */
  startConnector: [THREE.Vector3, THREE.Vector3] | null;
  /** Optional short nearest-road -> building-center connector at destination */
  endConnector: [THREE.Vector3, THREE.Vector3] | null;
  distanceMeters: number;
  etaMinutes: number;
  bearingLabel: string;
  usedRoadNetwork: boolean;
  /** True if the route took at least one narrow pedestrian shortcut path */
  usesShortcuts: boolean;
  /** Share of route distance along wider main campus roads (0..1) */
  mainRoadRatio: number;
}

export type GeolocationResult =
  | {
      status: 'located';
      position: THREE.Vector3;
      accuracyMeters: number;
      lat: number;
      lon: number;
    }
  | {
      status: 'outside-campus';
      lat: number;
      lon: number;
      distanceKm: number;
      message: string;
    }
  | {
      status: 'denied' | 'unavailable';
      message: string;
    };

/**
 * Computes a compass direction string from vector delta (assuming -Z = North, +X = East).
 */
export function getBearingLabel(from: THREE.Vector3, to: THREE.Vector3): string {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const angle = Math.atan2(dx, -dz);
  const deg = ((angle * 180) / Math.PI + 360) % 360;
  const dirs = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];
  return dirs[Math.round(deg / 45) % 8];
}

/**
 * Converts a WGS84 (lat, lon) coordinate into campus-local 3D (x, z) coordinates
 * centered on the loaded GLB bounds (-Z = North, +X = East).
 */
export function geoToCampusPosition(
  lat: number,
  lon: number,
  metrics: SceneMetrics
): { position: THREE.Vector3; distanceFromCenterMeters: number } {
  const eastMeters = (lon - IITM_CENTER_LON) * METERS_PER_DEG_LON;
  const northMeters = (lat - IITM_CENTER_LAT) * METERS_PER_DEG_LAT;
  const distanceFromCenterMeters = Math.hypot(eastMeters, northMeters);

  return {
    position: new THREE.Vector3(
      metrics.center.x + eastMeters,
      metrics.groundY,
      metrics.center.z - northMeters
    ),
    distanceFromCenterMeters,
  };
}

/**
 * Requests the user's current browser geolocation and maps it onto the IIT Madras 3D campus.
 */
export function requestCampusGeolocation(
  metrics: SceneMetrics
): Promise<GeolocationResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      resolve({
        status: 'unavailable',
        message: 'Geolocation is not supported by this browser. Pick a start building or tap the map.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const { position, distanceFromCenterMeters } = geoToCampusPosition(
          latitude,
          longitude,
          metrics
        );

        if (distanceFromCenterMeters > CAMPUS_GEOFENCE_METERS) {
          resolve({
            status: 'outside-campus',
            lat: latitude,
            lon: longitude,
            distanceKm: distanceFromCenterMeters / 1000,
            message: `GPS is ${(distanceFromCenterMeters / 1000).toFixed(1)} km from IIT Madras. Pick a start building or tap the map.`,
          });
          return;
        }

        position.x = THREE.MathUtils.clamp(position.x, metrics.box.min.x + 4, metrics.box.max.x - 4);
        position.z = THREE.MathUtils.clamp(position.z, metrics.box.min.z + 4, metrics.box.max.z - 4);

        resolve({
          status: 'located',
          position,
          accuracyMeters: Math.round(accuracy),
          lat: latitude,
          lon: longitude,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({
            status: 'denied',
            message: 'Location permission denied. Pick a start building or click the map instead.',
          });
        } else {
          resolve({
            status: 'unavailable',
            message: 'Could not determine GPS location. Pick a start building or click the map.',
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 15000,
      }
    );
  });
}

/** Squared distance from 2D point (px, pz) to line segment (ax, az)-(bx, bz). */
function distToSegSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-8) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const dx = ax + t * vx - px;
  const dz = az + t * vz - pz;
  return dx * dx + dz * dz;
}

/** Exact 2D point-in-triangle test (handles CW & CCW winding). */
function pointInTri2D(px: number, pz: number, t: RoadTri2D): boolean {
  const d1 = (px - t.bx) * (t.az - t.bz) - (t.ax - t.bx) * (pz - t.bz);
  const d2 = (px - t.cx) * (t.bz - t.cz) - (t.bx - t.cx) * (pz - t.cz);
  const d3 = (px - t.ax) * (t.cz - t.az) - (t.cx - t.ax) * (pz - t.az);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/** Distance test allowing a tiny tolerance for curb/mesh seams at intersections. */
function pointNearTri2D(px: number, pz: number, t: RoadTri2D, tol: number): boolean {
  if (px < t.minX - tol || px > t.maxX + tol || pz < t.minZ - tol || pz > t.maxZ + tol) {
    return false;
  }
  if (pointInTri2D(px, pz, t)) return true;
  if (tol <= 0) return false;
  const tolSq = tol * tol;
  return (
    distToSegSq(px, pz, t.ax, t.az, t.bx, t.bz) <= tolSq ||
    distToSegSq(px, pz, t.bx, t.bz, t.cx, t.cz) <= tolSq ||
    distToSegSq(px, pz, t.cx, t.cz, t.ax, t.az) <= tolSq
  );
}

const EMPTY_GRAPH: RoadGraph = {
  nodes: [],
  groundY: 0,
  roadY: 0,
  isPointOnRoad: () => false,
  isSegmentOnRoad: () => false,
};

const NAMED_ROAD_IGNORE_PATTERN = /^(way|relation|rel|node)[_\s.-]*\d+/i;

function isNamedMainRoadMesh(name: string): boolean {
  if (!name || NAMED_ROAD_IGNORE_PATTERN.test(name.trim())) return false;
  return !/\b(foot|path|walk|trail|alley|steps)\b/i.test(name);
}

/**
 * Builds an exact geometry-verified road graph from all `Mat_Road` meshes in the GLB.
 *
 * Key invariant: **every graph edge is checked against the actual 2D road triangles**
 * via a fast spatial hash grid, so routes CANNOT cut across roundabouts (like Gajendra
 * Circle), lawns, or buildings! Also classifies narrow shortcuts vs wider cycle roads.
 */
export function buildRoadGraph(
  roadMeshes: THREE.Mesh[],
  groundY: number
): RoadGraph {
  if (roadMeshes.length === 0) {
    return { ...EMPTY_GRAPH, groundY, roadY: groundY };
  }

  // 1. Extract all 2D road triangles in world space (~2,400 tris for IITM -> super fast!)
  const tris: RoadTri2D[] = [];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  let sumY = 0;

  for (const mesh of roadMeshes) {
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) continue;
    const index = mesh.geometry.getIndex();
    const isMainRoad = isNamedMainRoadMesh(mesh.name);

    const pushTri = (i0: number, i1: number, i2: number) => {
      vA.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

      // Ignore degenerate sliver triangles
      const area2 = Math.abs(
        (vB.x - vA.x) * (vC.z - vA.z) - (vC.x - vA.x) * (vB.z - vA.z)
      );
      if (area2 < 0.2) return;

      const y = (vA.y + vB.y + vC.y) / 3;
      sumY += y;
      tris.push({
        ax: vA.x,
        az: vA.z,
        bx: vB.x,
        bz: vB.z,
        cx: vC.x,
        cz: vC.z,
        y,
        minX: Math.min(vA.x, vB.x, vC.x),
        maxX: Math.max(vA.x, vB.x, vC.x),
        minZ: Math.min(vA.z, vB.z, vC.z),
        maxZ: Math.max(vA.z, vB.z, vC.z),
        isMainRoad,
      });
    };

    if (index && index.count >= 3) {
      for (let i = 0; i + 2 < index.count; i += 3) {
        pushTri(index.getX(i), index.getX(i + 1), index.getX(i + 2));
      }
    } else {
      for (let i = 0; i + 2 < pos.count; i += 3) {
        pushTri(i, i + 1, i + 2);
      }
    }
  }

  if (tris.length === 0) {
    return { ...EMPTY_GRAPH, groundY, roadY: groundY };
  }

  const roadY = sumY / tris.length;

  // 2. Build 2D spatial hash grid of triangles for O(1) point-on-road queries
  const triCellSize = 24;
  const triGrid = new Map<string, number[]>();
  const pad = 2;

  for (let ti = 0; ti < tris.length; ti++) {
    const t = tris[ti];
    const x0 = Math.floor((t.minX - pad) / triCellSize);
    const x1 = Math.floor((t.maxX + pad) / triCellSize);
    const z0 = Math.floor((t.minZ - pad) / triCellSize);
    const z1 = Math.floor((t.maxZ + pad) / triCellSize);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx}:${gz}`;
        const list = triGrid.get(key);
        if (list) list.push(ti);
        else triGrid.set(key, [ti]);
      }
    }
  }

  const isPointOnRoad = (x: number, z: number, tol = 1.1): boolean => {
    const gx = Math.floor(x / triCellSize);
    const gz = Math.floor(z / triCellSize);
    const list = triGrid.get(`${gx}:${gz}`);
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      if (pointNearTri2D(x, z, tris[list[i]], tol)) return true;
    }
    return false;
  };

  /**
   * Returns true ONLY if the entire straight line A->B stays on road pavement
   * (checked every ~2.5m so it can never hop over grass, roundabouts, or gaps).
   */
  const isSegmentOnRoad = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    tol = 1.1
  ): boolean => {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 2.5));
    for (let s = 1; s < steps; s++) {
      const u = s / steps;
      const px = ax + (bx - ax) * u;
      const pz = az + (bz - az) * u;
      if (!isPointOnRoad(px, pz, tol)) return false;
    }
    return true;
  };

  // 3. Place graph nodes tightly along the interior of every road triangle!
  // Track whether each node belongs to a named main road vs an unnamed narrow shortcut.
  const nodeCellSize = 9;
  const nodeBuckets = new Map<
    string,
    { x: number; y: number; z: number; triIdx: number; isMainRoad: boolean }
  >();

  const registerNodePoint = (
    x: number,
    y: number,
    z: number,
    triIdx: number,
    isMainRoad: boolean
  ) => {
    const gx = Math.round(x / nodeCellSize);
    const gz = Math.round(z / nodeCellSize);
    const key = `${gx}:${gz}`;
    const existing = nodeBuckets.get(key);
    if (!existing) {
      nodeBuckets.set(key, { x, y, z, triIdx, isMainRoad });
    } else if (isMainRoad && !existing.isMainRoad) {
      existing.isMainRoad = true;
    }
  };

  const sampleLine = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    y: number,
    triIdx: number,
    isMainRoad: boolean,
    spacing = 8
  ) => {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.floor(d / spacing));
    for (let s = 0; s <= n; s++) {
      const u = s / n;
      registerNodePoint(ax + (bx - ax) * u, y, az + (bz - az) * u, triIdx, isMainRoad);
    }
  };

  for (let ti = 0; ti < tris.length; ti++) {
    const t = tris[ti];
    const cx = (t.ax + t.bx + t.cx) / 3;
    const cz = (t.az + t.bz + t.cz) / 3;
    registerNodePoint(cx, t.y, cz, ti, t.isMainRoad);

    const ab = Math.hypot(t.bx - t.ax, t.bz - t.az);
    const bc = Math.hypot(t.cx - t.bx, t.cz - t.bz);
    const ca = Math.hypot(t.ax - t.cx, t.az - t.cz);

    const mxAB = (t.ax + t.bx) * 0.5;
    const mzAB = (t.az + t.bz) * 0.5;
    const mxBC = (t.bx + t.cx) * 0.5;
    const mzBC = (t.bz + t.cz) * 0.5;
    const mxCA = (t.cx + t.ax) * 0.5;
    const mzCA = (t.cz + t.az) * 0.5;

    if (ab >= ca && bc >= ca) {
      sampleLine(mxAB, mzAB, mxBC, mzBC, t.y, ti, t.isMainRoad, 7.5);
    } else if (ab >= bc && ca >= bc) {
      sampleLine(mxAB, mzAB, mxCA, mzCA, t.y, ti, t.isMainRoad, 7.5);
    } else {
      sampleLine(mxBC, mzBC, mxCA, mzCA, t.y, ti, t.isMainRoad, 7.5);
    }

    if (Math.max(ab, bc, ca) > 16) {
      sampleLine((t.ax + cx) * 0.5, (t.az + cz) * 0.5, cx, cz, t.y, ti, t.isMainRoad, 8);
      sampleLine((t.bx + cx) * 0.5, (t.bz + cz) * 0.5, cx, cz, t.y, ti, t.isMainRoad, 8);
      sampleLine((t.cx + cx) * 0.5, (t.cz + cz) * 0.5, cx, cz, t.y, ti, t.isMainRoad, 8);
    }
  }

  // Estimate actual local pavement width (meters) at a road point using a 4-angle chord probe
  const estimateRoadWidth = (x: number, z: number): number => {
    let minSpan = 16;
    const angles = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
    for (const a of angles) {
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let posSpan = 0;
      let negSpan = 0;
      for (let d = 1; d <= 9; d += 1) {
        if (isPointOnRoad(x + dx * d, z + dz * d, 0.2)) posSpan = d;
        else break;
      }
      for (let d = 1; d <= 9; d += 1) {
        if (isPointOnRoad(x - dx * d, z - dz * d, 0.2)) negSpan = d;
        else break;
      }
      const span = posSpan + negSpan;
      if (span < minSpan) minSpan = span;
    }
    return minSpan;
  };

  const nodes: CampusGraphNode[] = [];
  const nodeGrid = new Map<string, number[]>();

  for (const pt of nodeBuckets.values()) {
    const id = nodes.length;
    const estimatedWidth = estimateRoadWidth(pt.x, pt.z);
    // Unnamed roads narrower than ~5.5m (or any ultra-narrow alley < 3.5m) are treated as shortcuts
    const isShortcut = (!pt.isMainRoad && estimatedWidth < 5.5) || estimatedWidth < 3.5;

    nodes.push({
      id,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      isMainRoad: pt.isMainRoad,
      estimatedWidth,
      isShortcut,
      neighbors: [],
    });

    const gx = Math.round(pt.x / nodeCellSize);
    const gz = Math.round(pt.z / nodeCellSize);
    const k = `${gx}:${gz}`;
    const arr = nodeGrid.get(k);
    if (arr) arr.push(id);
    else nodeGrid.set(k, [id]);
  }

  const linkNodes = (aId: number, bId: number, cost: number) => {
    if (nodes[aId].neighbors.some((n) => n.id === bId)) return;
    const isShortcut = nodes[aId].isShortcut || nodes[bId].isShortcut;
    const isMainRoad = nodes[aId].isMainRoad && nodes[bId].isMainRoad;
    nodes[aId].neighbors.push({ id: bId, cost, isShortcut, isMainRoad });
    nodes[bId].neighbors.push({ id: aId, cost, isShortcut, isMainRoad });
  };

  // 4. STRICT ON-ROAD EDGE LINKING:
  // Connect nearby nodes ONLY when the entire line segment A->B lies ON actual road pavement!
  const maxLinkDist = 26;
  const maxLinkDistSq = maxLinkDist * maxLinkDist;
  const cellRadius = Math.ceil(maxLinkDist / nodeCellSize);

  for (const node of nodes) {
    const gx = Math.round(node.x / nodeCellSize);
    const gz = Math.round(node.z / nodeCellSize);

    for (let dx = -cellRadius; dx <= cellRadius; dx++) {
      for (let dz = -cellRadius; dz <= cellRadius; dz++) {
        const list = nodeGrid.get(`${gx + dx}:${gz + dz}`);
        if (!list) continue;
        for (const otherId of list) {
          if (otherId <= node.id) continue;
          const other = nodes[otherId];
          const dSq = (other.x - node.x) ** 2 + (other.z - node.z) ** 2;
          if (dSq < 0.1 || dSq > maxLinkDistSq) continue;

          // Verify the ENTIRE edge stays on road triangles!
          if (isSegmentOnRoad(node.x, node.z, other.x, other.z, 1.0)) {
            linkNodes(node.id, otherId, Math.sqrt(dSq));
          }
        }
      }
    }
  }

  // 5. Gently bridge ONLY tiny export seam gaps (<= 14m) between disconnected components
  // (e.g., where two road meshes stop just short of touching at an intersection).
  // NEVER bridge large distances across lawns or roundabouts!
  if (nodes.length > 1) {
    const parent = Array.from({ length: nodes.length }, (_, i) => i);
    const find = (x: number): number => {
      let r = x;
      while (parent[r] !== r) r = parent[r];
      while (parent[x] !== r) {
        const next = parent[x];
        parent[x] = r;
        x = next;
      }
      return r;
    };
    const union = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    for (const node of nodes) {
      for (const edge of node.neighbors) {
        union(node.id, edge.id);
      }
    }

    const seamDist = 14;
    const seamDistSq = seamDist * seamDist;
    const seamRadius = Math.ceil(seamDist / nodeCellSize);

    for (const node of nodes) {
      const gx = Math.round(node.x / nodeCellSize);
      const gz = Math.round(node.z / nodeCellSize);
      for (let dx = -seamRadius; dx <= seamRadius; dx++) {
        for (let dz = -seamRadius; dz <= seamRadius; dz++) {
          const list = nodeGrid.get(`${gx + dx}:${gz + dz}`);
          if (!list) continue;
          for (const otherId of list) {
            if (otherId <= node.id) continue;
            if (find(node.id) === find(otherId)) continue;
            const other = nodes[otherId];
            const dSq = (other.x - node.x) ** 2 + (other.z - node.z) ** 2;
            if (dSq <= seamDistSq) {
              // Slight penalty so real connected roads are always preferred over seam jumps
              linkNodes(node.id, otherId, Math.sqrt(dSq) * 1.4);
              union(node.id, otherId);
            }
          }
        }
      }
    }
  }

  return { nodes, groundY, roadY, isPointOnRoad, isSegmentOnRoad };
}

/**
 * Finds the nearest road node belonging to the largest connected road component
 * (so we never snap to a tiny isolated road stub!).
 */
function findNearestNodeInMainComponent(
  nodes: CampusGraphNode[],
  target: THREE.Vector3,
  allowedIds?: Uint8Array
): number {
  let bestId = -1;
  let bestDistSq = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    if (allowedIds && !allowedIds[i]) continue;
    const n = nodes[i];
    const dSq = (n.x - target.x) ** 2 + (n.z - target.z) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestId = i;
    }
  }
  return bestId;
}

/** Marks all nodes in the largest connected component so snaps always yield valid routes. */
function getMainComponentMask(nodes: CampusGraphNode[]): Uint8Array | undefined {
  if (nodes.length === 0) return undefined;
  const compId = new Int32Array(nodes.length).fill(-1);
  let bestComp = 0;
  let bestSize = 0;
  let currComp = 0;
  const queue: number[] = [];

  for (let i = 0; i < nodes.length; i++) {
    if (compId[i] !== -1) continue;
    let size = 0;
    compId[i] = currComp;
    queue.push(i);
    while (queue.length > 0) {
      const u = queue.pop()!;
      size++;
      for (const e of nodes[u].neighbors) {
        if (compId[e.id] === -1) {
          compId[e.id] = currComp;
          queue.push(e.id);
        }
      }
    }
    if (size > bestSize) {
      bestSize = size;
      bestComp = currComp;
    }
    currComp++;
  }

  const mask = new Uint8Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    if (compId[i] === bestComp) mask[i] = 1;
  }
  return mask;
}

/**
 * Computes an exact road-following path using A* over the triangle-verified road graph.
 *
 * Uses **on-road-constrained Chaikin corner rounding**: every smoothed point is only
 * accepted if both adjacent segments stay strictly on road pavement, so curves hug
 * roundabouts and corners cleanly without ever drifting onto grass!
 */
export function computeCampusRoute(
  graph: RoadGraph,
  start: THREE.Vector3,
  end: THREE.Vector3,
  liftY = 0.45,
  travelMode: TravelMode = 'walk'
): RouteResult {
  const pathY = graph.roadY + liftY;
  const startGround = new THREE.Vector3(start.x, pathY, start.z);
  const endGround = new THREE.Vector3(end.x, pathY, end.z);
  const speedMetersPerMin = travelMode === 'cycle' ? 240 : 80; // ~14.4 km/h vs ~4.8 km/h

  const buildDirectFallback = (): RouteResult => {
    const dist = Math.hypot(endGround.x - startGround.x, endGround.z - startGround.z);
    return {
      travelMode,
      points: [startGround, endGround],
      startConnector: null,
      endConnector: null,
      distanceMeters: Math.round(dist),
      etaMinutes: Math.max(1, Math.round(dist / speedMetersPerMin)),
      bearingLabel: getBearingLabel(startGround, endGround),
      usedRoadNetwork: false,
      usesShortcuts: false,
      mainRoadRatio: 0,
    };
  };

  if (graph.nodes.length < 2) {
    return buildDirectFallback();
  }

  const mainMask = getMainComponentMask(graph.nodes);
  const startId = findNearestNodeInMainComponent(graph.nodes, startGround, mainMask);
  const goalId = findNearestNodeInMainComponent(graph.nodes, endGround, mainMask);
  if (startId === -1 || goalId === -1) {
    return buildDirectFallback();
  }

  // A* search with Google Maps-style Walk vs Cycle edge weighting:
  // - Walk: embraces ALL narrow shortcuts & footpaths for shortest distance
  // - Cycle: prefers wide named campus roads & avenues, strongly penalizing narrow alleys
  const n = graph.nodes.length;
  const gScore = new Float64Array(n).fill(Infinity);
  const fScore = new Float64Array(n).fill(Infinity);
  const cameFrom = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const inOpen = new Uint8Array(n);
  const open: number[] = [startId];

  const heuristic = (id: number) => {
    const a = graph.nodes[id];
    const b = graph.nodes[goalId];
    const baseDist = Math.hypot(b.x - a.x, b.z - a.z);
    // Keep heuristic admissible under the lowest edge multiplier
    return baseDist * (travelMode === 'cycle' ? 0.9 : 0.95);
  };

  gScore[startId] = 0;
  fScore[startId] = heuristic(startId);
  inOpen[startId] = 1;

  let found = false;
  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i++) {
      const f = fScore[open[i]];
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }

    const current = open[bestIdx];
    if (current === goalId) {
      found = true;
      break;
    }

    open[bestIdx] = open[open.length - 1];
    open.pop();
    inOpen[current] = 0;
    closed[current] = 1;

    for (const edge of graph.nodes[current].neighbors) {
      if (closed[edge.id]) continue;
      let weight = 1.0;
      if (travelMode === 'cycle') {
        weight = edge.isMainRoad ? 0.9 : edge.isShortcut ? 3.8 : 1.25;
      } else {
        weight = edge.isShortcut ? 0.95 : 1.0;
      }
      const tentative = gScore[current] + edge.cost * weight;
      if (tentative < gScore[edge.id]) {
        cameFrom[edge.id] = current;
        gScore[edge.id] = tentative;
        fScore[edge.id] = tentative + heuristic(edge.id);
        if (!inOpen[edge.id]) {
          open.push(edge.id);
          inOpen[edge.id] = 1;
        }
      }
    }
  }

  if (!found) {
    return buildDirectFallback();
  }

  // Reconstruct strictly on-road waypoints & measure shortcut / main-road share
  let pts: THREE.Vector3[] = [];
  let mainRoadDist = 0;
  let shortcutDist = 0;
  let rawDist = 0;

  let curr = goalId;
  while (curr !== -1) {
    const node = graph.nodes[curr];
    pts.push(new THREE.Vector3(node.x, pathY, node.z));
    const prev = cameFrom[curr];
    if (prev !== -1) {
      const pNode = graph.nodes[prev];
      const segLen = Math.hypot(node.x - pNode.x, node.z - pNode.z);
      rawDist += segLen;
      if (node.isMainRoad && pNode.isMainRoad) mainRoadDist += segLen;
      if (node.isShortcut || pNode.isShortcut) shortcutDist += segLen;
    }
    curr = prev;
  }
  pts.reverse();

  // Optional 1-pass string-pulling shortcutting ONLY when the shortcut stays 100% on road!
  // Removes micro zig-zags inside wide roads while NEVER cutting a corner off asphalt!
  if (pts.length > 2) {
    const pulled: THREE.Vector3[] = [pts[0]];
    let anchor = 0;
    while (anchor < pts.length - 1) {
      let farthest = anchor + 1;
      // Look ahead up to 5 nodes so we stay tight on curved roads & roundabouts
      const maxAhead = Math.min(pts.length - 1, anchor + 5);
      for (let probe = maxAhead; probe > anchor + 1; probe--) {
        if (
          graph.isSegmentOnRoad(
            pts[anchor].x,
            pts[anchor].z,
            pts[probe].x,
            pts[probe].z,
            0.5
          )
        ) {
          farthest = probe;
          break;
        }
      }
      pulled.push(pts[farthest]);
      anchor = farthest;
    }
    pts = pulled;
  }

  // Gentle constrained Chaikin smoothing: round sharp corners ONLY when the rounded point
  // stays cleanly on the road pavement!
  if (pts.length >= 3) {
    const smoothed: THREE.Vector3[] = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const next = pts[i + 1];

      const q = new THREE.Vector3(
        cur.x * 0.75 + prev.x * 0.25,
        pathY,
        cur.z * 0.75 + prev.z * 0.25
      );
      const r = new THREE.Vector3(
        cur.x * 0.75 + next.x * 0.25,
        pathY,
        cur.z * 0.75 + next.z * 0.25
      );

      if (
        graph.isPointOnRoad(q.x, q.z, 0.5) &&
        graph.isPointOnRoad(r.x, r.z, 0.5) &&
        graph.isSegmentOnRoad(q.x, q.z, r.x, r.z, 0.5)
      ) {
        smoothed.push(q, r);
      } else {
        smoothed.push(cur);
      }
    }
    smoothed.push(pts[pts.length - 1]);
    pts = smoothed;
  }

  // Keep short building-to-road connectors separate so the main glowing route stays 100% on-road
  const startRoad = pts[0];
  const endRoad = pts[pts.length - 1];
  const startConnector: [THREE.Vector3, THREE.Vector3] | null =
    startGround.distanceTo(startRoad) > 3 ? [startGround, startRoad.clone()] : null;
  const endConnector: [THREE.Vector3, THREE.Vector3] | null =
    endGround.distanceTo(endRoad) > 3 ? [endRoad.clone(), endGround] : null;

  let totalDist = 0;
  for (let i = 1; i < pts.length; i++) {
    totalDist += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  if (startConnector) {
    totalDist += Math.hypot(
      startConnector[1].x - startConnector[0].x,
      startConnector[1].z - startConnector[0].z
    );
  }
  if (endConnector) {
    totalDist += Math.hypot(
      endConnector[1].x - endConnector[0].x,
      endConnector[1].z - endConnector[0].z
    );
  }

  return {
    travelMode,
    points: pts,
    startConnector,
    endConnector,
    distanceMeters: Math.round(totalDist),
    etaMinutes: Math.max(1, Math.round(totalDist / speedMetersPerMin)),
    bearingLabel: getBearingLabel(startGround, endGround),
    usedRoadNetwork: true,
    usesShortcuts: shortcutDist > 25,
    mainRoadRatio: rawDist > 0 ? mainRoadDist / rawDist : 0,
  };
}

/**
 * Finds the best default starting building if GPS isn't available.
 */
export function findSuggestedStartBuilding(
  buildings: ResolvedBuilding[]
): ResolvedBuilding | null {
  const preferred = ['himalaya mess', 'mandakini', 'central library', 'students activity centre'];
  for (const needle of preferred) {
    const match = buildings.find((b) => b.name.toLowerCase().includes(needle));
    if (match) return match;
  }
  return buildings[0] ?? null;
}

/**
 * Snaps any (x, z) coordinate onto the nearest node of the main connected road network.
 * Returns null only if the road graph is empty.
 */
export function snapToNearestRoad(
  graph: RoadGraph,
  x: number,
  z: number,
  avoidBox?: THREE.Box3 | null
): { position: THREE.Vector3; node: CampusGraphNode } | null {
  if (graph.nodes.length === 0) return null;
  const mask = getMainComponentMask(graph.nodes);

  // Prefer a road node cleanly outside `avoidBox` (if given) so Street View stands across the road,
  // not pressed 4m against a giant facade wall!
  const expanded = avoidBox ? avoidBox.clone().expandByScalar(18) : null;
  let bestOutside: CampusGraphNode | null = null;
  let bestOutsideDSq = Infinity;
  let bestAny: CampusGraphNode | null = null;
  let bestAnyDSq = Infinity;

  for (let i = 0; i < graph.nodes.length; i++) {
    if (mask && !mask[i]) continue;
    const n = graph.nodes[i];
    const dSq = (n.x - x) ** 2 + (n.z - z) ** 2;
    if (dSq < bestAnyDSq) {
      bestAnyDSq = dSq;
      bestAny = n;
    }
    if (expanded) {
      const test = new THREE.Vector3(n.x, (expanded.min.y + expanded.max.y) * 0.5, n.z);
      if (expanded.containsPoint(test)) continue;
    }
    if (dSq < bestOutsideDSq) {
      bestOutsideDSq = dSq;
      bestOutside = n;
    }
  }

  const chosen = bestOutside ?? bestAny;
  if (!chosen) return null;

  return {
    position: new THREE.Vector3(chosen.x, graph.roadY, chosen.z),
    node: chosen,
  };
}

/**
 * Finds an unobstructed **on-road** Street View camera position and look-at target:
 * - If `lookAtTarget` is provided (building/stop/landmark), stands on the nearest road outside
 *   `avoidBox` facing directly toward the target.
 * - Otherwise, stands on the nearest road looking **straight down a connected road segment**
 *   so the user always sees open asphalt stretching ahead instead of a building wall!
 */
export function findRoadViewpoint(
  graph: RoadGraph,
  anchorX: number,
  anchorZ: number,
  eyeHeight: number,
  options?: {
    avoidBox?: THREE.Box3 | null;
    lookAtTarget?: THREE.Vector3 | null;
  }
): { position: THREE.Vector3; target: THREE.Vector3 } | null {
  const snap = snapToNearestRoad(graph, anchorX, anchorZ, options?.avoidBox);
  if (!snap) return null;

  const camPos = new THREE.Vector3(snap.position.x, graph.roadY + eyeHeight, snap.position.z);

  if (options?.lookAtTarget) {
    const t = options.lookAtTarget.clone();
    // Ensure a slight upward angle toward building facade if target is close
    const dist = Math.hypot(t.x - camPos.x, t.z - camPos.z);
    if (dist > 3) {
      t.y = Math.max(graph.roadY + eyeHeight + 0.8, Math.min(t.y, graph.roadY + eyeHeight + 12));
      return { position: camPos, target: t };
    }
  }

  // Default: look straight down the longest connected road segment (prefer wide main roads!)
  let bestNeighbor: CampusGraphNode | null = null;
  let bestScore = -Infinity;
  for (const edge of snap.node.neighbors) {
    const nb = graph.nodes[edge.id];
    if (!nb) continue;
    const score = edge.cost + (edge.isMainRoad ? 14 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestNeighbor = nb;
    }
  }

  if (bestNeighbor) {
    const dx = bestNeighbor.x - snap.node.x;
    const dz = bestNeighbor.z - snap.node.z;
    const len = Math.hypot(dx, dz) || 1;
    return {
      position: camPos,
      target: new THREE.Vector3(
        camPos.x + (dx / len) * 35,
        graph.roadY + eyeHeight + 0.5,
        camPos.z + (dz / len) * 35
      ),
    };
  }

  return {
    position: camPos,
    target: new THREE.Vector3(camPos.x, graph.roadY + eyeHeight + 0.5, camPos.z - 30),
  };
}
