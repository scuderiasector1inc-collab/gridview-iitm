import type * as THREE from 'three';

/**
 * View modes supported by the 3D campus map.
 */
export type ViewMode = 'aerial' | 'street';

/**
 * Label visibility modes for floating 3D building names.
 * - `'major'`: Curated major landmarks (hostels, messes, academic blocks, SAC, Library)
 * - `'all'`: Every named building from metadata
 * - `'off'`: All floating labels hidden
 */
export type LabelMode = 'off' | 'major' | 'all';

/**
 * Travel modes for Google Maps-style campus navigation.
 * - `'walk'`: Allows all footpaths & narrow shortcuts for shortest walking distance
 * - `'cycle'`: Prefers wider named campus roads & avenues, avoiding narrow footpaths
 */
export type TravelMode = 'walk' | 'cycle' | 'transit';

/**
 * Raw metadata record stored per mesh name in `/models/campus_metadata.json`.
 */
export interface RawBuildingMetadata {
  id: string;
  name?: string | null;
  category?: string | null;
  height?: number | string | null;
  levels?: number | string | null;
}

/**
 * Map of GLB mesh/object names to raw building metadata.
 */
export type CampusMetadataMap = Record<string, RawBuildingMetadata>;

/**
 * Normalized category label for UI badges and label priority.
 */
export type BuildingCategory =
  | 'Hostel'
  | 'Academic'
  | 'Mess'
  | 'Landmark'
  | 'Building';

/**
 * Processed building entry resolved directly from the loaded GLB scene
 * and `/models/campus_metadata.json` with computed world-space bounds.
 */
export interface ResolvedBuilding {
  /** Stable identifier (metadata id or mesh name fallback) */
  id: string;
  /** Original GLB mesh/object name key */
  meshKey: string;
  /** Display name (filtered for generic OSM IDs when generating floating labels) */
  name: string;
  /** Whether this building has a meaningful human-readable name for labels/search */
  isNamed: boolean;
  /** Normalized category badge */
  category: BuildingCategory;
  /** Raw category string from metadata if present */
  rawCategory: string;
  /** Height in meters (metadata height if numeric, otherwise Box3 height) */
  height: number | null;
  /** Floor/level count if provided in metadata */
  levels: number | null;
  /** World-space bounding box merged across all meshes belonging to this building */
  box: THREE.Box3;
  /** World-space center of the bounding box */
  center: THREE.Vector3;
  /** World-space top-center position for drop-map floating labels */
  labelPosition: THREE.Vector3;
  /** Bounding box dimensions */
  size: THREE.Vector3;
  /** All Three.js meshes associated with this building for highlighting */
  meshes: THREE.Mesh[];
  /** Label priority (higher = shown more prominently / farther away) */
  labelPriority: number;
  /** Whether this building is a major landmark (shown in `'major'` label mode) */
  isMajor: boolean;
}

/**
 * Overall bounding metrics of the loaded campus GLB scene.
 */
export interface SceneMetrics {
  box: THREE.Box3;
  center: THREE.Vector3;
  size: THREE.Vector3;
  radius: number;
  groundY: number;
}

/**
 * Target camera glide instruction issued when switching modes, focusing a building,
 * resetting the view, or clicking the ground in Street View.
 */
export interface CameraGoal {
  /** Incrementing token so identical targets still re-trigger transitions */
  token: number;
  /** Desired camera world position */
  position: THREE.Vector3;
  /** Desired look-at target (used in Aerial mode; ignored if preserveDirection=true) */
  target?: THREE.Vector3;
  /** If true (Street View click-to-glide), keep current viewing direction unchanged */
  preserveDirection?: boolean;
  /** Optional smoothing speed multiplier */
  speed?: number;
}

/**
 * Configuration props for the self-contained `<CampusMap />` component.
 */
export interface CampusMapProps {
  /** URL to the Draco-compressed GLB model. Default: `/models/campus_exterior.glb` */
  modelUrl?: string;
  /** URL to the building metadata JSON. Default: `/models/campus_metadata.json` */
  metadataUrl?: string;
  /**
   * Draco decoder path or URL. Defaults to Google's versioned Draco 1.5.7 CDN.
   * For offline/self-hosted builds, copy Three's `draco/` files into `public/draco/`
   * and pass `"/draco/"`.
   */
  dracoDecoderPath?: string;
  /** Initial view mode. Default: `'aerial'` */
  initialViewMode?: ViewMode;
  /** Eye height above ground in meters for Street View. Default: `2.2` */
  streetEyeHeight?: number;
  /** Optional custom title shown in the HUD header */
  title?: string;
  /** Optional CSS class for the root container */
  className?: string;
}
