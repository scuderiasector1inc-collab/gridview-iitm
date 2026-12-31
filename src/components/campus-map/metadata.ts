import * as THREE from 'three';
import type {
  BuildingCategory,
  CampusMetadataMap,
  RawBuildingMetadata,
  ResolvedBuilding,
  SceneMetrics,
} from './types';

/**
 * Matches generic OSM/Blender fallback names that should never clutter the map.
 * Examples: `way_123456`, `relation_987`, `node_42`, `way-123`, `Building_001`
 */
const GENERIC_ID_PATTERN =
  /^(way|relation|rel|node|building|mesh|object|cube|untitled|unknown|unnamed)([_\s.-]*\d+)*$/i;

const PURE_NUMBER_PATTERN = /^\d+$/;

/**
 * Matches small staff/residential quarter codes and utility sheds that overwhelm
 * the Aerial overview of the real IIT Madras campus (`C1-01`, `B19_20`, `D-30`, `UG Sump`, etc.).
 */
const QUARTER_CODE_PATTERN =
  /^([A-G]{1,2}\d*[-_&/ ]*\d+[A-Z]?([_&/ -]+\d+[A-Z]?)*|[A-G]\d{1,2}|[BCDE]-?\d{1,2}|[A-Z]\d+[A-Z])$/i;

const UTILITY_NAME_PATTERN =
  /\b(sump|pump|substation|shed|toilet|tank|transformer|boiler|garage|guard|security|wtp|stp|plant|gate\s*house|meter|store|quarter|quarters|extension)\b/i;

/**
 * Trailing Blender duplicate suffix pattern, e.g. `Mandakini.001` -> `Mandakini`.
 */
const BLENDER_SUFFIX_PATTERN = /\.\d{3}$/;

/**
 * Keywords identifying walkable ground/road surfaces for Street View click-to-glide
 * and downward terrain raycasting.
 */
const WALKABLE_KEYWORDS = [
  'campus_ground',
  'ground',
  'road',
  'roads',
  'avenue',
  'cross',
  'loop',
  'link',
  'lane',
  'street',
  'path',
  'walkway',
  'pavement',
  'green_and_courts',
  'court',
];

const BUILDING_COLLECTION_KEYWORDS = ['building', 'buildings'];

/**
 * Fetches `/models/campus_metadata.json` and safely normalizes it into a lookup map.
 */
export async function fetchCampusMetadata(
  url: string,
  signal?: AbortSignal
): Promise<CampusMetadataMap> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(
      `Failed to load campus metadata from "${url}" (${response.status} ${response.statusText})`
    );
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(
      `Invalid metadata format in "${url}": expected an object mapping mesh names to building metadata.`
    );
  }
  return data as CampusMetadataMap;
}

/**
 * Returns true if the given string is a meaningful human-readable building name
 * (filtering out empty strings, `way_...`, `relation_...`, pure numbers, etc.).
 */
export function isDisplayableBuildingName(name?: string | null): boolean {
  if (!name) return false;
  const trimmed = name.trim();
  if (trimmed.length < 2) return false;
  if (PURE_NUMBER_PATTERN.test(trimmed)) return false;
  if (GENERIC_ID_PATTERN.test(trimmed)) return false;
  return true;
}

/**
 * Parses a numeric value from metadata fields that may be stored as number or string.
 */
function parseNumericField(value?: number | string | null): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string') {
    const match = value.match(/[\d.]+/);
    if (match) {
      const parsed = Number.parseFloat(match[0]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return null;
}

/**
 * Maps raw category/name strings from OSM metadata into crisp UI category badges.
 */
export function normalizeCategory(
  rawCategory?: string | null,
  name?: string | null
): BuildingCategory {
  const text = `${rawCategory ?? ''} ${name ?? ''}`.toLowerCase();

  if (
    text.includes('hostel') ||
    text.includes('dorm') ||
    text.includes('residential') ||
    text.includes('mandakini') ||
    text.includes('brahmaputra') ||
    text.includes('cauvery') ||
    text.includes('ganga') ||
    text.includes('godavari') ||
    text.includes('jamuna') ||
    text.includes('krishna') ||
    text.includes('mahanadi') ||
    text.includes('narmada') ||
    text.includes('pampa') ||
    text.includes('saraswathi') ||
    text.includes('sarayu') ||
    text.includes('sindhu') ||
    text.includes('tapti') ||
    text.includes('alaknanda') ||
    text.includes('bhadra') ||
    text.includes('sharavathi') ||
    text.includes('tunga') ||
    text.includes('sabarmati')
  ) {
    return 'Hostel';
  }

  if (text.includes('mess') || text.includes('dining') || text.includes('canteen') || text.includes('himalaya')) {
    return 'Mess';
  }

  if (
    text.includes('academic') ||
    text.includes('department') ||
    text.includes('university') ||
    text.includes('college') ||
    text.includes('school') ||
    text.includes('lecture') ||
    text.includes('lab') ||
    text.includes('nac') ||
    text.includes('crc') ||
    text.includes('cs') ||
    text.includes('msb') ||
    text.includes('esb') ||
    text.includes('hsb')
  ) {
    return 'Academic';
  }

  if (
    text.includes('library') ||
    text.includes('auditorium') ||
    text.includes('sac') ||
    text.includes('stadium') ||
    text.includes('oat') ||
    text.includes('gate') ||
    text.includes('temple') ||
    text.includes('hospital') ||
    text.includes('landmark') ||
    text.includes('center') ||
    text.includes('centre') ||
    text.includes('research park') ||
    text.includes('heritage') ||
    text.includes('gajendra')
  ) {
    return 'Landmark';
  }

  return 'Building';
}

/**
 * Returns true if the building is a major IIT Madras landmark worth displaying
 * in the decluttered default `'major'` label mode.
 */
function isMajorLandmark(
  name: string,
  category: BuildingCategory,
  footprintArea: number
): boolean {
  const trimmed = name.trim();
  if (QUARTER_CODE_PATTERN.test(trimmed)) return false;
  if (UTILITY_NAME_PATTERN.test(trimmed)) return false;

  if (category === 'Hostel' || category === 'Mess') return true;
  if (
    /\b(sac|students activity|library|nac|new academic|gajendra|himalaya|nilgiri|vindhya|mandakini|brahmaputra|cauvery|ganga|godavari|jamuna|krishna|mahanadi|narmada|pampa|saraswathi|sarayu|sindhu|tapti|alaknanda|bhadra|sharavathi|tunga|sabarmati|tamiraparani|swimming|sports complex|quark|taramani|bose-einstein|vana vani|kendriya|administration|ic&sr|research park|oat|open air)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Include major academic departments & large buildings
  if (category === 'Academic' && footprintArea > 900) return true;
  if (category === 'Landmark') return true;

  return false;
}

/**
 * Computes label importance so major campus zones stand out cleanly in Aerial View.
 */
function computeLabelPriority(
  category: BuildingCategory,
  name: string,
  footprintArea: number
): number {
  let score = 0;
  if (QUARTER_CODE_PATTERN.test(name.trim())) score -= 45;
  if (UTILITY_NAME_PATTERN.test(name)) score -= 35;

  if (category === 'Landmark') score += 45;
  else if (category === 'Mess') score += 42;
  else if (category === 'Hostel') score += 38;
  else if (category === 'Academic') score += 30;
  else score += 10;

  if (/new academic|nac|himalaya|mandakini|gajendra|sac|central library|brahmaputra|alaknanda|saraswathi|cauvery|jamuna|ganga|godavari|narmada/i.test(name)) {
    score += 24;
  }

  // Boost larger structures slightly so major blocks win priority tie-breaks
  score += Math.min(20, Math.log10(Math.max(1, footprintArea)) * 5);
  return score;
}

/**
 * Returns true if the mesh belongs to the road network (`Mat_Road` or road-named mesh).
 */
export function isRoadMesh(mesh: THREE.Object3D): boolean {
  const mat = (mesh as THREE.Mesh).material;
  const matNames = Array.isArray(mat)
    ? mat.map((m) => (m?.name ?? '').toLowerCase())
    : [((mat as THREE.Material | undefined)?.name ?? '').toLowerCase()];

  if (matNames.some((mn) => mn.includes('road') || mn.includes('asphalt'))) {
    return true;
  }

  const lower = mesh.name.toLowerCase();
  return /\b(road|avenue|cross|loop|link|lane|street|path|walkway)\b/.test(lower) ||
    lower.includes('_road') ||
    lower.includes('_avenue') ||
    lower.includes('_cross');
}

/**
 * Walks up the Three.js hierarchy or checks material names to see if a mesh belongs
 * to a walkable surface (`Mat_Ground`, `Mat_Road`, `Campus_Ground`, avenues, etc.).
 */
export function isWalkableMesh(mesh: THREE.Object3D): boolean {
  const mat = (mesh as THREE.Mesh).material;
  const matNames = Array.isArray(mat)
    ? mat.map((m) => (m?.name ?? '').toLowerCase())
    : [((mat as THREE.Material | undefined)?.name ?? '').toLowerCase()];

  if (matNames.some((mn) => mn.includes('ground') || mn.includes('road') || mn.includes('grass') || mn.includes('court'))) {
    return true;
  }

  let current: THREE.Object3D | null = mesh;
  while (current) {
    const lower = current.name.toLowerCase();
    if (BUILDING_COLLECTION_KEYWORDS.some((kw) => lower === kw || lower.startsWith(`${kw}_`))) {
      return false;
    }
    if (WALKABLE_KEYWORDS.some((kw) => lower.includes(kw))) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/**
 * Walks up the Three.js hierarchy looking for a matching entry in `campus_metadata.json`.
 * Handles Blender `.001` suffixes and parent-group naming cleanly.
 */
function findMetadataForObject(
  object: THREE.Object3D,
  metadata: CampusMetadataMap,
  lowerKeyMap: Map<string, string>
): { key: string; entry: RawBuildingMetadata } | null {
  let current: THREE.Object3D | null = object;
  while (current) {
    const name = current.name;
    if (name) {
      if (metadata[name]) {
        return { key: name, entry: metadata[name] };
      }

      const stripped = name.replace(BLENDER_SUFFIX_PATTERN, '');
      if (stripped !== name && metadata[stripped]) {
        return { key: stripped, entry: metadata[stripped] };
      }

      const lowerMatch =
        lowerKeyMap.get(name.toLowerCase()) ??
        lowerKeyMap.get(stripped.toLowerCase());
      if (lowerMatch && metadata[lowerMatch]) {
        return { key: lowerMatch, entry: metadata[lowerMatch] };
      }
    }
    current = current.parent;
  }
  return null;
}

/**
 * Traverses the loaded GLB scene, matches meshes against `campus_metadata.json`,
 * computes exact world-space `THREE.Box3` bounds for every building and the whole campus,
 * and returns deduplicated `ResolvedBuilding` records + `meshToBuilding` lookup map.
 */
export function analyzeCampusScene(
  root: THREE.Object3D,
  metadata: CampusMetadataMap
): {
  buildings: ResolvedBuilding[];
  labeledBuildings: ResolvedBuilding[];
  searchableBuildings: ResolvedBuilding[];
  meshToBuildingId: WeakMap<THREE.Mesh, string>;
  walkableMeshes: THREE.Mesh[];
  roadMeshes: THREE.Mesh[];
  iitLakePosition: THREE.Vector3 | null;
  metrics: SceneMetrics;
} {
  root.updateMatrixWorld(true);

  const lowerKeyMap = new Map<string, string>();
  for (const key of Object.keys(metadata)) {
    lowerKeyMap.set(key.toLowerCase(), key);
  }

  const meshToBuildingId = new WeakMap<THREE.Mesh, string>();
  const walkableMeshes: THREE.Mesh[] = [];
  const roadMeshes: THREE.Mesh[] = [];
  const overallBox = new THREE.Box3();
  const groundBox = new THREE.Box3();
  const lakeBox = new THREE.Box3();

  interface Accumulator {
    id: string;
    meshKey: string;
    raw: RawBuildingMetadata;
    box: THREE.Box3;
    meshes: THREE.Mesh[];
  }

  const groups = new Map<string, Accumulator>();
  const tempBox = new THREE.Box3();

  root.traverse((node) => {
    if (!(node as THREE.Mesh).isMesh) return;
    const mesh = node as THREE.Mesh;

    // Enable crisp shadows on scene meshes
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    tempBox.setFromObject(mesh);
    if (!tempBox.isEmpty()) {
      overallBox.union(tempBox);
      if (mesh.name.toLowerCase().includes('iit_lake')) {
        lakeBox.union(tempBox);
      }
    }

    const match = findMetadataForObject(mesh, metadata, lowerKeyMap);
    if (match) {
      const { key, entry } = match;
      const groupId = entry.id || key;
      meshToBuildingId.set(mesh, groupId);

      const existing = groups.get(groupId);
      if (existing) {
        if (!tempBox.isEmpty()) existing.box.union(tempBox);
        existing.meshes.push(mesh);
      } else {
        groups.set(groupId, {
          id: groupId,
          meshKey: key,
          raw: entry,
          box: tempBox.clone(),
          meshes: [mesh],
        });
      }
      return;
    }

    // Track ground/road meshes for Street View click-to-glide & road-network navigation
    if (isWalkableMesh(mesh)) {
      walkableMeshes.push(mesh);
      if (isRoadMesh(mesh)) {
        roadMeshes.push(mesh);
      }
      if (!tempBox.isEmpty()) {
        groundBox.union(tempBox);
      }
      // Roads & ground shouldn't cast messy self-shadow acne
      mesh.castShadow = false;
    }
  });

  // Fallback overall bounds if scene is unexpectedly empty
  if (overallBox.isEmpty()) {
    overallBox.set(new THREE.Vector3(-250, 0, -250), new THREE.Vector3(250, 20, 250));
  }

  const overallCenter = new THREE.Vector3();
  const overallSize = new THREE.Vector3();
  overallBox.getCenter(overallCenter);
  overallBox.getSize(overallSize);

  const groundY = !groundBox.isEmpty() ? groundBox.min.y : overallBox.min.y;
  const radius = Math.max(overallSize.x, overallSize.z) * 0.5 || 250;

  const buildings: ResolvedBuilding[] = [];
  const labelPadding = Math.max(3, Math.min(8, radius * 0.012));

  for (const acc of groups.values()) {
    if (acc.box.isEmpty()) continue;

    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    acc.box.getCenter(center);
    acc.box.getSize(size);

    const rawName = (acc.raw.name ?? '').trim();
    const isNamed = isDisplayableBuildingName(rawName);
    const displayName = isNamed ? rawName : acc.raw.id || acc.meshKey;
    const category = normalizeCategory(acc.raw.category, displayName);

    const metaHeight = parseNumericField(acc.raw.height);
    const computedHeight = size.y > 0.5 ? Number(size.y.toFixed(1)) : null;
    const height = metaHeight ?? computedHeight;
    const levels = parseNumericField(acc.raw.levels);

    const footprintArea = Math.max(1, size.x * size.z);
    const labelOffset = Math.max(labelPadding, Math.min(12, size.y * 0.25 + 2.5));

    const labelPosition = new THREE.Vector3(
      center.x,
      acc.box.max.y + labelOffset,
      center.z
    );

    buildings.push({
      id: acc.id,
      meshKey: acc.meshKey,
      name: displayName,
      isNamed,
      category,
      rawCategory: acc.raw.category ?? category,
      height,
      levels: levels !== null ? Math.round(levels) : null,
      box: acc.box,
      center,
      labelPosition,
      size,
      meshes: acc.meshes,
      labelPriority: computeLabelPriority(category, displayName, footprintArea),
      isMajor: isMajorLandmark(displayName, category, footprintArea),
    });
  }

  // Deduplicate floating labels by normalized name (keep largest / highest-priority structure)
  const bestByName = new Map<string, ResolvedBuilding>();
  for (const b of buildings) {
    if (!b.isNamed) continue;
    const key = b.name.toLowerCase().replace(/\s+/g, ' ').trim();
    const prev = bestByName.get(key);
    if (!prev || b.labelPriority > prev.labelPriority) {
      bestByName.set(key, b);
    }
  }

  const labeledBuildings = Array.from(bestByName.values()).sort(
    (a, b) => b.labelPriority - a.labelPriority
  );

  const searchableBuildings = [...labeledBuildings].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  let iitLakePosition: THREE.Vector3 | null = null;
  if (!lakeBox.isEmpty()) {
    const lakeCenter = new THREE.Vector3();
    lakeBox.getCenter(lakeCenter);
    iitLakePosition = new THREE.Vector3(lakeCenter.x, lakeBox.max.y, lakeCenter.z);
  }

  return {
    buildings,
    labeledBuildings,
    searchableBuildings,
    meshToBuildingId,
    walkableMeshes,
    roadMeshes,
    iitLakePosition,
    metrics: {
      box: overallBox,
      center: overallCenter,
      size: overallSize,
      radius,
      groundY,
    },
  };
}

/**
 * Formats a building's height concisely for display.
 */
export function formatHeight(height: number | null): string {
  if (height === null || !Number.isFinite(height)) return '—';
  return `${height.toFixed(height % 1 === 0 ? 0 : 1)} m`;
}

/**
 * Formats a building's floor/level count concisely for display.
 */
export function formatLevels(levels: number | null): string {
  if (levels === null || !Number.isFinite(levels)) return '—';
  return `${levels} ${levels === 1 ? 'floor' : 'floors'}`;
}

/**
 * Returns Tailwind badge classes per building category (dark slate theme).
 */
export function getCategoryBadgeClass(category: BuildingCategory): string {
  switch (category) {
    case 'Hostel':
      return 'bg-sky-500/20 text-sky-300 border-sky-400/40';
    case 'Academic':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/40';
    case 'Mess':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
    case 'Landmark':
      return 'bg-violet-500/20 text-violet-300 border-violet-400/40';
    default:
      return 'bg-slate-500/20 text-slate-300 border-slate-400/40';
  }
}
