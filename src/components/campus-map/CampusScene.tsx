import { useEffect, useMemo, useRef } from 'react';
import { Environment, useGLTF } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { BuildingLabels } from './BuildingLabels';
import { CameraRig } from './CameraRig';
import { ExtraLandmarksLayer } from './ExtraLandmarksLayer';
import { LiveBusesLayer } from './LiveBusesLayer';
import { analyzeCampusScene, isWalkableMesh } from './metadata';
import { buildRoadGraph, type RoadGraph, type RouteResult } from './navigation';
import { RouteOverlay } from './RouteOverlay';
import type { TransitItinerary } from './transitPlanner';
import type { ExtraLandmark, OfficialTransitStop } from '../../data/extraLandmarks';
import type { LiveVehicle, TransitFilter } from './transit';
import type {
  CameraGoal,
  CampusMetadataMap,
  LabelMode,
  ResolvedBuilding,
  SceneMetrics,
  ViewMode,
} from './types';

export interface GlideMarkerState {
  token: number;
  position: THREE.Vector3;
}

interface CampusSceneProps {
  modelUrl: string;
  dracoDecoderPath: string;
  metadata: CampusMetadataMap;
  viewMode: ViewMode;
  labelMode: LabelMode;
  streetEyeHeight: number;
  selectedBuildingId: string | null;
  hoveredBuildingId: string | null;
  cameraGoal: CameraGoal | null;
  glideMarker: GlideMarkerState | null;
  isPickingStartOnMap: boolean;
  navStartPosition: THREE.Vector3 | null;
  navStartLabel: string;
  navDestinationPosition: THREE.Vector3 | null;
  navDestinationLabel: string;
  activeRoute: RouteResult | null;
  transitItinerary: TransitItinerary | null;
  transitVisible: boolean;
  transitShowStops: boolean;
  transitFilter: TransitFilter;
  transitVehicles: LiveVehicle[];
  officialStops: OfficialTransitStop[];
  extraLandmarks: ExtraLandmark[];
  selectedVehicleNo: string | null;
  selectedStopId: number | null;
  selectedLandmarkId: string | null;
  onSelectVehicle: (vehicle: LiveVehicle) => void;
  onSelectOfficialStop: (stop: OfficialTransitStop) => void;
  onSelectLandmark: (landmark: ExtraLandmark) => void;
  onSceneReady: (payload: {
    buildings: ResolvedBuilding[];
    searchableBuildings: ResolvedBuilding[];
    metrics: SceneMetrics;
    roadGraph: RoadGraph;
  }) => void;
  onSelectBuilding: (building: ResolvedBuilding | null) => void;
  onHoverBuilding: (buildingId: string | null) => void;
  onGroundClick: (point: THREE.Vector3) => void;
  onGoalComplete: () => void;
}

/**
 * Animated subtle pulse ring displayed on the ground/road where the user clicked
 * to glide in Street View.
 */
function GlideTargetMarker({ marker }: { marker: GlideMarkerState | null }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    startedAtRef.current = performance.now() / 1000;
  }, [marker?.token]);

  useFrame(() => {
    if (!marker || !ringRef.current || !innerRef.current) return;
    const elapsed = performance.now() / 1000 - startedAtRef.current;
    const cycle = (elapsed % 1.2) / 1.2;
    const scale = 0.6 + cycle * 2.2;
    ringRef.current.scale.set(scale, scale, 1);
    const mat = ringRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0, 0.85 * (1 - cycle));

    // Fade out cleanly after ~2.4 seconds
    if (elapsed > 2.4) {
      ringRef.current.visible = false;
      innerRef.current.visible = false;
    } else {
      ringRef.current.visible = true;
      innerRef.current.visible = true;
    }
  });

  if (!marker) return null;

  return (
    <group position={[marker.position.x, marker.position.y + 0.08, marker.position.z]}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.7, 0.92, 32]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={innerRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.32, 24]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Clones materials only for the currently highlighted mesh(es) so shared Blender
 * materials never inadvertently illuminate other buildings.
 */
function applyHighlightToMeshes(
  meshes: THREE.Mesh[],
  originals: Map<THREE.Mesh, THREE.Material | THREE.Material[]>,
  emissiveHex: string,
  emissiveIntensity: number
): THREE.Material[] {
  const clonedMaterials: THREE.Material[] = [];

  for (const mesh of meshes) {
    if (!originals.has(mesh)) {
      originals.set(mesh, mesh.material);
    }
    const baseMat = originals.get(mesh)!;

    const tintMaterial = (src: THREE.Material): THREE.Material => {
      const cloned = src.clone();
      const std = cloned as THREE.MeshStandardMaterial;
      if (std.emissive && typeof std.emissive.set === 'function') {
        std.emissive.set(emissiveHex);
        std.emissiveIntensity = emissiveIntensity;
      } else if ((cloned as THREE.MeshBasicMaterial).color) {
        (cloned as THREE.MeshBasicMaterial).color.lerp(
          new THREE.Color(emissiveHex),
          0.35
        );
      }
      clonedMaterials.push(cloned);
      return cloned;
    };

    mesh.material = Array.isArray(baseMat)
      ? baseMat.map(tintMaterial)
      : tintMaterial(baseMat);
  }

  return clonedMaterials;
}

/**
 * Core 3D IIT Madras campus scene: Draco GLB loading, Box3 analysis, lighting,
 * Environment, atmospheric distance fog, hover/selection highlighting, and labels.
 */
export function CampusScene({
  modelUrl,
  dracoDecoderPath,
  metadata,
  viewMode,
  labelMode,
  streetEyeHeight,
  selectedBuildingId,
  hoveredBuildingId,
  cameraGoal,
  glideMarker,
  isPickingStartOnMap,
  navStartPosition,
  navStartLabel,
  navDestinationPosition,
  navDestinationLabel,
  activeRoute,
  transitItinerary,
  transitVisible,
  transitShowStops,
  transitFilter,
  transitVehicles,
  officialStops,
  extraLandmarks,
  selectedVehicleNo,
  selectedStopId,
  selectedLandmarkId,
  onSelectVehicle,
  onSelectOfficialStop,
  onSelectLandmark,
  onSceneReady,
  onSelectBuilding,
  onHoverBuilding,
  onGroundClick,
  onGoalComplete,
}: CampusSceneProps) {
  // Load Draco-compressed GLB via drei's useGLTF
  const gltf = useGLTF(modelUrl, dracoDecoderPath);

  // Track pointer down coordinates to distinguish clicks from orbit/look drags
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  // Track original shared materials for clean highlight restoration
  const originalMaterialsRef = useRef<
    Map<THREE.Mesh, THREE.Material | THREE.Material[]>
  >(new Map());

  // Analyze loaded scene & compute Box3 bounds + road network graph once per GLB / metadata pair
  const analysis = useMemo(() => {
    const result = analyzeCampusScene(gltf.scene, metadata);
    const roadGraph = buildRoadGraph(result.roadMeshes, result.metrics.groundY);
    return { ...result, roadGraph };
  }, [gltf.scene, metadata]);

  // Enhance real GLB materials (`Mat_Ground`, `Mat_Road`, `Mat_Water`, facades)
  // so roads, water, and campus ground stand out crisply against #0f172a
  useEffect(() => {
    const loadedTextures: THREE.Texture[] = [];
    const loader = new THREE.TextureLoader();

    const tryApplyTexture = (mat: THREE.MeshStandardMaterial, url: string, repeat: number) => {
      loader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(repeat, repeat);
          mat.map = tex;
          mat.needsUpdate = true;
          loadedTextures.push(tex);
        },
        undefined,
        () => {
          // Graceful no-op when texture files aren't copied alongside the GLB
        }
      );
    };

    const seenMaterials = new Set<THREE.Material>();
    gltf.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || seenMaterials.has(m)) continue;
        seenMaterials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        const lower = (std.name ?? '').toLowerCase();

        if (lower === 'mat_ground') {
          std.color.set('#1f2f35');
          std.roughness = 0.96;
          std.metalness = 0;
          std.side = THREE.DoubleSide;
        } else if (lower === 'mat_road') {
          std.color.set('#46566c');
          std.roughness = 0.84;
          std.metalness = 0.04;
          std.polygonOffset = true;
          std.polygonOffsetFactor = -2;
          std.polygonOffsetUnits = -2;
          std.side = THREE.DoubleSide;
        } else if (lower === 'mat_water') {
          std.color.set('#0e7490');
          std.roughness = 0.18;
          std.metalness = 0.25;
          std.side = THREE.DoubleSide;
        } else if (lower === 'mat_hostel') {
          std.color.set('#d8cdc0');
          std.roughness = 0.78;
          tryApplyTexture(std, '/models/textures/facade_hostel.png', 1);
        } else if (lower === 'mat_academic') {
          std.color.set('#c4d3e3');
          std.roughness = 0.7;
          tryApplyTexture(std, '/models/textures/facade_academic.png', 1);
        } else if (lower === 'mat_building') {
          std.color.set('#b8c2ce');
          std.roughness = 0.82;
          tryApplyTexture(std, '/models/textures/facade_building.png', 1);
        }
        std.needsUpdate = true;
      }
    });

    return () => {
      for (const tex of loadedTextures) {
        tex.dispose();
      }
    };
  }, [gltf.scene]);

  // Lookup map by building ID for O(1) click/hover resolution
  const buildingById = useMemo(() => {
    const map = new Map<string, ResolvedBuilding>();
    for (const b of analysis.buildings) {
      map.set(b.id, b);
    }
    return map;
  }, [analysis.buildings]);

  // Notify parent once scene analysis completes
  useEffect(() => {
    onSceneReady({
      buildings: analysis.buildings,
      searchableBuildings: analysis.searchableBuildings,
      metrics: analysis.metrics,
      roadGraph: analysis.roadGraph,
    });
  }, [analysis, onSceneReady]);

  // Highlight selected and hovered buildings cleanly without mutating shared GLB materials
  useEffect(() => {
    const originals = originalMaterialsRef.current;
    const activeClones: THREE.Material[] = [];

    if (hoveredBuildingId && hoveredBuildingId !== selectedBuildingId) {
      const hovered = buildingById.get(hoveredBuildingId);
      if (hovered) {
        activeClones.push(
          ...applyHighlightToMeshes(hovered.meshes, originals, '#7dd3fc', 0.28)
        );
      }
    }

    if (selectedBuildingId) {
      const selected = buildingById.get(selectedBuildingId);
      if (selected) {
        activeClones.push(
          ...applyHighlightToMeshes(selected.meshes, originals, '#38bdf8', 0.52)
        );
      }
    }

    return () => {
      // Restore original materials and dispose clones to prevent GPU memory leaks
      for (const [mesh, originalMat] of originals.entries()) {
        mesh.material = originalMat;
      }
      originals.clear();
      for (const mat of activeClones) {
        mat.dispose();
      }
    };
  }, [selectedBuildingId, hoveredBuildingId, buildingById]);

  // Pointer handlers on the loaded GLB scene
  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();

    // Ignore drags (orbiting or looking around)
    if (pointerDownPosRef.current) {
      const dx = e.clientX - pointerDownPosRef.current.x;
      const dy = e.clientY - pointerDownPosRef.current.y;
      if (Math.hypot(dx, dy) > 6) {
        return;
      }
    }

    const hitMesh = e.object as THREE.Mesh;
    if (!hitMesh.isMesh) return;

    // 1. If user is picking a custom navigation start point on the map, accept ground/roads directly
    if (isPickingStartOnMap && isWalkableMesh(hitMesh)) {
      onGroundClick(e.point.clone());
      return;
    }

    // 2. Check if user clicked a building registered in metadata
    const buildingId = analysis.meshToBuildingId.get(hitMesh);
    if (buildingId) {
      const building = buildingById.get(buildingId);
      if (building) {
        onSelectBuilding(building);
        return;
      }
    }

    // 3. Otherwise in Street View, glide smoothly to clicked ground/road point
    if (viewMode === 'street' && isWalkableMesh(hitMesh)) {
      onGroundClick(e.point.clone());
      return;
    }

    // Clicking open ground in Aerial View clears active building selection
    if (viewMode === 'aerial' && isWalkableMesh(hitMesh)) {
      onSelectBuilding(null);
    }
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const hitMesh = e.object as THREE.Mesh;
    if (!hitMesh.isMesh) return;

    if (isPickingStartOnMap) {
      document.body.style.cursor = 'crosshair';
      return;
    }

    const buildingId = analysis.meshToBuildingId.get(hitMesh) ?? null;
    if (buildingId) {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
      if (hoveredBuildingId !== buildingId) onHoverBuilding(buildingId);
      return;
    }

    if (viewMode === 'street' && isWalkableMesh(hitMesh)) {
      document.body.style.cursor = 'crosshair';
    } else {
      document.body.style.cursor = 'auto';
    }

    if (hoveredBuildingId !== null) onHoverBuilding(null);
  };

  const handlePointerOut = () => {
    document.body.style.cursor = 'auto';
    onHoverBuilding(null);
  };

  // Scale sun shadow frustum & distance fog proportionally to the real campus bounds
  const { center, radius, groundY } = analysis.metrics;
  const shadowExtent = Math.max(250, radius * 1.15);
  const fogNear = Math.max(220, radius * 0.9);
  const fogFar = Math.max(700, radius * 2.85);

  return (
    <>
      {/* Dark-slate backdrop & atmospheric fog matching the drop-map horizon */}
      <color attach="background" args={['#0f172a']} />
      <fog attach="fog" args={['#0f172a', fogNear, fogFar]} />

      {/* Balanced ambient + hemisphere + directional sunlight + soft city IBL */}
      <ambientLight intensity={0.42} color="#cbd5e1" />
      <hemisphereLight args={['#e0f2fe', '#1e293b', 0.58]} />

      <directionalLight
        position={[center.x + radius * 0.95, groundY + radius * 1.15, center.z + radius * 0.65]}
        intensity={1.75}
        color="#fff7ed"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={10}
        shadow-camera-far={radius * 4.5}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />

      {/* Cool sky rim fill for architectural separation against #0f172a */}
      <directionalLight
        position={[center.x - radius * 0.85, groundY + radius * 0.55, center.z - radius * 0.7]}
        intensity={0.48}
        color="#93c5fd"
      />

      <Environment preset="city" environmentIntensity={0.45} />

      {/* Loaded Draco-compressed IIT Madras GLB campus */}
      <primitive
        object={gltf.scene}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
      />

      {/* Subtle infinite horizon skirt plane well beneath ground to prevent z-fighting */}
      <mesh
        position={[center.x, groundY - 1.25, center.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[radius * 12, radius * 12]} />
        <meshStandardMaterial color="#0f172a" roughness={1} metalness={0} />
      </mesh>

      {/* Active campus navigation route + beacons */}
      <RouteOverlay
        startPosition={navStartPosition}
        startLabel={navStartLabel}
        destinationPosition={navDestinationPosition}
        destinationLabel={navDestinationLabel}
        route={activeRoute}
        transitItinerary={transitItinerary}
        groundY={groundY}
        isStreetView={viewMode === 'street'}
      />

      {/* Live Public Transport buses, e-carts, and all 28 official Moving Mountains stops */}
      <LiveBusesLayer
        visible={transitVisible}
        showStops={transitShowStops}
        filter={transitFilter}
        vehicles={transitVehicles}
        officialStops={officialStops}
        selectedVehicleNo={selectedVehicleNo}
        selectedStopId={selectedStopId}
        viewMode={viewMode}
        labelMode={labelMode}
        onSelectVehicle={onSelectVehicle}
        onSelectOfficialStop={onSelectOfficialStop}
      />

      {/* Missing curated landmarks (extraLandmarks.ts) + real IIT_Lake mesh label */}
      <ExtraLandmarksLayer
        landmarks={extraLandmarks}
        iitLakePosition={analysis.iitLakePosition}
        viewMode={viewMode}
        labelMode={labelMode}
        selectedLandmarkId={selectedLandmarkId}
        sceneRadius={radius}
        onSelectLandmark={onSelectLandmark}
      />

      {/* Street View click-to-glide pulse marker */}
      <GlideTargetMarker marker={viewMode === 'street' ? glideMarker : null} />

      {/* Drop-map style floating 3D location labels */}
      <BuildingLabels
        buildings={analysis.labeledBuildings}
        viewMode={viewMode}
        labelMode={labelMode}
        selectedBuildingId={selectedBuildingId}
        hoveredBuildingId={hoveredBuildingId}
        sceneRadius={radius}
        onSelect={(b) => onSelectBuilding(b)}
        onHoverChange={onHoverBuilding}
      />

      {/* Dual-mode Aerial / Street View camera controller */}
      <CameraRig
        viewMode={viewMode}
        metrics={analysis.metrics}
        cameraGoal={cameraGoal}
        streetEyeHeight={streetEyeHeight}
        walkableMeshes={analysis.walkableMeshes}
        roadGraph={analysis.roadGraph}
        onGoalComplete={onGoalComplete}
      />
    </>
  );
}
