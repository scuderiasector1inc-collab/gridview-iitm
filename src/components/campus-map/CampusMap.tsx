import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import {
  EXTRA_LANDMARKS,
  MOVING_MOUNTAINS_STOPS,
  type ExtraLandmark,
  type OfficialTransitStop,
} from '../../data/extraLandmarks';
import { BuildingInfoCard } from './BuildingInfoCard';
import { CampusControlsHUD } from './CampusControlsHUD';
import { CampusScene, type GlideMarkerState } from './CampusScene';
import {
  DEFAULT_DRACO_DECODER_PATH,
  DEFAULT_METADATA_URL,
  DEFAULT_MODEL_URL,
} from './draco';
import { CampusErrorBoundary } from './ErrorBoundary';
import { LoadingOverlay } from './LoadingOverlay';
import { fetchCampusMetadata } from './metadata';
import {
  computeCampusRoute,
  findRoadViewpoint,
  findSuggestedStartBuilding,
  requestCampusGeolocation,
  snapToNearestRoad,
  type RoadGraph,
  type RouteResult,
} from './navigation';
import { NavigationPanel } from './NavigationPanel';
import { SearchOverlay } from './SearchOverlay';
import { ExtraLandmarkInfoCard, StopInfoCard } from './StopInfoCard';
import {
  fetchTransitSnapshot,
  type BusStop,
  type LiveVehicle,
  type TransitFilter,
} from './transit';
import { TransitPanel } from './TransitPanel';
import { computeTransitItinerary, type TransitItinerary } from './transitPlanner';
import type {
  CameraGoal,
  CampusMapProps,
  CampusMetadataMap,
  LabelMode,
  ResolvedBuilding,
  SceneMetrics,
  TravelMode,
  ViewMode,
} from './types';

/**
 * Computes an oblique drop-map aerial camera position framing the entire campus.
 */
function getAerialOverviewGoal(
  metrics: SceneMetrics,
  token: number
): CameraGoal {
  const { center, radius, groundY } = metrics;
  const dist = Math.max(260, radius * 1.45);
  const height = Math.max(145, radius * 0.88);
  return {
    token,
    position: new THREE.Vector3(
      center.x + dist * 0.34,
      groundY + height,
      center.z + dist * 0.86
    ),
    target: new THREE.Vector3(center.x, groundY + 6, center.z),
    preserveDirection: false,
    speed: 3.8,
  };
}

/**
 * Frames a computed navigation route cleanly from above so both Start & Destination are visible.
 */
function getRouteOverviewGoal(
  route: RouteResult,
  metrics: SceneMetrics,
  token: number
): CameraGoal {
  const box = new THREE.Box3();
  for (const pt of route.points) box.expandByPoint(pt);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const span = Math.max(size.x, size.z, 120);
  const dist = THREE.MathUtils.clamp(span * 1.45, 160, Math.max(600, metrics.radius * 1.65));
  return {
    token,
    position: new THREE.Vector3(
      center.x + dist * 0.35,
      metrics.groundY + dist * 0.72,
      center.z + dist * 0.82
    ),
    target: new THREE.Vector3(center.x, metrics.groundY + 6, center.z),
    preserveDirection: false,
    speed: 3.6,
  };
}

/**
 * Computes a flattering camera position to focus a selected building in Aerial View
 * or stand comfortably in front of it at eye-level in Street View.
 */
function getBuildingFocusGoal(
  building: ResolvedBuilding,
  mode: ViewMode,
  metrics: SceneMetrics,
  streetEyeHeight: number,
  token: number,
  roadGraph?: RoadGraph
): CameraGoal {
  const span = Math.max(building.size.x, building.size.y, building.size.z, 18);

  if (mode === 'street') {
    // Always stand on the nearest real road outside the building footprint looking at it!
    if (roadGraph && roadGraph.nodes.length > 0) {
      const vp = findRoadViewpoint(
        roadGraph,
        building.center.x,
        building.center.z,
        streetEyeHeight,
        {
          avoidBox: building.box,
          lookAtTarget: new THREE.Vector3(
            building.center.x,
            roadGraph.roadY + streetEyeHeight + Math.min(8, building.size.y * 0.45),
            building.center.z
          ),
        }
      );
      if (vp) {
        return {
          token,
          position: vp.position,
          target: vp.target,
          preserveDirection: false,
          speed: 4.2,
        };
      }
    }

    const standOff = Math.max(42, span * 1.38);
    const camPos = new THREE.Vector3(
      building.center.x + standOff * 0.52,
      metrics.groundY + streetEyeHeight,
      building.center.z + standOff * 0.86
    );
    const lookTarget = new THREE.Vector3(
      building.center.x,
      Math.max(metrics.groundY + streetEyeHeight + 2.5, building.center.y),
      building.center.z
    );
    return {
      token,
      position: camPos,
      target: lookTarget,
      preserveDirection: false,
      speed: 4.2,
    };
  }

  const dist = THREE.MathUtils.clamp(span * 2.15, 42, Math.max(180, metrics.radius * 0.5));
  return {
    token,
    position: new THREE.Vector3(
      building.center.x + dist * 0.58,
      building.box.max.y + dist * 0.52,
      building.center.z + dist * 0.82
    ),
    target: building.center.clone(),
    preserveDirection: false,
    speed: 4.4,
  };
}

/**
 * Self-contained interactive 3D IIT Madras Campus Map component for Project Grand Slam.
 *
 * Features:
 * - Aerial drop-map overview & eye-level (~2.2m) Street View with click-to-glide & WASD walking
 * - Decluttered drop-map `<Billboard>` + `<Text>` labels with clear `Names: ON / OFF` & `Major / All` toggles
 * - Road-network Campus Navigator with Browser Geolocation API, manual start picker, map-pick, & glowing 3D route
 * - Building click highlight, smooth camera focus, compact dark-mode info card & top-right search
 * - Draco-compressed GLB decoding wrapped in `<Suspense>` with live progress overlay
 */
export function CampusMap({
  modelUrl = DEFAULT_MODEL_URL,
  metadataUrl = DEFAULT_METADATA_URL,
  dracoDecoderPath = DEFAULT_DRACO_DECODER_PATH,
  initialViewMode = 'aerial',
  streetEyeHeight = 2.2,
  title = 'IIT Madras GridView',
  className = 'h-[100dvh] w-screen',
}: CampusMapProps) {
  const [metadata, setMetadata] = useState<CampusMetadataMap | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [sceneReady, setSceneReady] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode);
  const [labelMode, setLabelMode] = useState<LabelMode>('major');

  const [searchableBuildings, setSearchableBuildings] = useState<ResolvedBuilding[]>([]);
  const [selectedBuilding, setSelectedBuilding] = useState<ResolvedBuilding | null>(null);
  const [hoveredBuildingId, setHoveredBuildingId] = useState<string | null>(null);

  const [cameraGoal, setCameraGoal] = useState<CameraGoal | null>(null);
  const [glideMarker, setGlideMarker] = useState<GlideMarkerState | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  // Navigation state
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [travelMode, setTravelMode] = useState<TravelMode>('walk');
  const [startBuilding, setStartBuilding] = useState<ResolvedBuilding | null>(null);
  const [startCustomPoint, setStartCustomPoint] = useState<{
    position: THREE.Vector3;
    label: string;
  } | null>(null);
  const [destinationBuilding, setDestinationBuilding] = useState<ResolvedBuilding | null>(null);
  const [isPickingStartOnMap, setIsPickingStartOnMap] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [gpsTone, setGpsTone] = useState<'neutral' | 'success' | 'warning'>('neutral');

  // Public Transport (live buses & e-carts via `/api/buses`) state
  const [transitOpen, setTransitOpen] = useState(false);
  const [transitFilter, setTransitFilter] = useState<TransitFilter>('all');
  const [transitShowStops, setTransitShowStops] = useState(true);
  const [transitVehicles, setTransitVehicles] = useState<LiveVehicle[]>([]);
  const [transitStops, setTransitStops] = useState<BusStop[]>([]);
  const [transitLoading, setTransitLoading] = useState(false);
  const [transitError, setTransitError] = useState<string | null>(null);
  const [transitUpdatedAt, setTransitUpdatedAt] = useState<string | null>(null);
  const [selectedVehicleNo, setSelectedVehicleNo] = useState<string | null>(null);
  const [selectedOfficialStop, setSelectedOfficialStop] = useState<OfficialTransitStop | null>(null);
  const [selectedExtraLandmark, setSelectedExtraLandmark] = useState<ExtraLandmark | null>(null);

  const metricsRef = useRef<SceneMetrics | null>(null);
  const roadGraphRef = useRef<RoadGraph>({
    nodes: [],
    groundY: 0,
    roadY: 0,
    isPointOnRoad: () => false,
    isSegmentOnRoad: () => false,
  });
  const goalTokenRef = useRef(0);
  const initialFramedRef = useRef(false);

  const nextToken = () => {
    goalTokenRef.current += 1;
    return goalTokenRef.current;
  };

  // Compute BOTH Walk (uses shortcuts) and Cycle (prefers wide main roads) routes simultaneously
  // so Google Maps-style mode tabs display live ETAs for both options!
  const { walkRoute, cycleRoute } = useMemo(() => {
    const startPos = startCustomPoint?.position ?? startBuilding?.center ?? null;
    if (!startPos || !destinationBuilding) {
      return { walkRoute: null, cycleRoute: null };
    }
    return {
      walkRoute: computeCampusRoute(
        roadGraphRef.current,
        startPos,
        destinationBuilding.center,
        0.45,
        'walk'
      ),
      cycleRoute: computeCampusRoute(
        roadGraphRef.current,
        startPos,
        destinationBuilding.center,
        0.45,
        'cycle'
      ),
    };
  }, [startCustomPoint, startBuilding, destinationBuilding]);

  const activeRoute =
    travelMode === 'cycle' ? cycleRoute : travelMode === 'walk' ? walkRoute : null;

  // Compute Google Maps-style Walk -> Bus/E-Cart -> Walk itinerary using live buses & official stops
  const transitItinerary = useMemo<TransitItinerary | null>(() => {
    const startPos = startCustomPoint?.position ?? startBuilding?.center ?? null;
    if (!startPos || !destinationBuilding) return null;
    return computeTransitItinerary(
      roadGraphRef.current,
      startPos,
      destinationBuilding.center,
      transitVehicles,
      walkRoute
    );
  }, [startCustomPoint, startBuilding, destinationBuilding, transitVehicles, walkRoute]);

  const activeTransitItinerary = travelMode === 'transit' ? transitItinerary : null;

  const navStartPosition = startCustomPoint?.position ?? startBuilding?.center ?? null;
  const navStartLabel = startCustomPoint?.label ?? startBuilding?.name ?? '';
  const navDestinationPosition = destinationBuilding?.labelPosition ?? null;
  const navDestinationLabel = destinationBuilding?.name ?? '';

  // Frame route cleanly when Start/Destination changes (do NOT jump camera when toggling Walk/Cycle/Transit)
  const routeKey = `${startCustomPoint?.label ?? startBuilding?.id ?? ''}:${destinationBuilding?.id ?? ''}`;
  const lastFramedRouteKeyRef = useRef<string>('');
  useEffect(() => {
    const routeToFrame = activeRoute ?? activeTransitItinerary?.busRide ?? null;
    if (!routeToFrame || !metricsRef.current || viewMode !== 'aerial') return;
    if (lastFramedRouteKeyRef.current === routeKey) return;
    lastFramedRouteKeyRef.current = routeKey;
    setCameraGoal(getRouteOverviewGoal(routeToFrame, metricsRef.current, nextToken()));
  }, [activeRoute, activeTransitItinerary, viewMode, routeKey]);

  // Fetch campus_metadata.json on mount
  useEffect(() => {
    const controller = new AbortController();
    setMetadataError(null);

    fetchCampusMetadata(metadataUrl, controller.signal)
      .then((data) => {
        setMetadata(data);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const message =
          err instanceof Error ? err.message : 'Unable to fetch campus metadata.';
        console.warn('[CampusMap] Metadata load issue:', message);
        setMetadataError(message);
        setMetadata({});
      });

    return () => controller.abort();
  }, [metadataUrl]);

  // Fetch live bus & e-cart GPS snapshot from server-side `/api/buses` proxy
  const refreshTransit = useCallback(async (signal?: AbortSignal) => {
    setTransitLoading(true);
    try {
      const snap = await fetchTransitSnapshot(signal);
      setTransitVehicles(snap.vehicles);
      setTransitStops(snap.stops);
      setTransitUpdatedAt(snap.generatedAt);
      setTransitError(null);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Unable to reach live bus tracking API';
      setTransitError(msg);
    } finally {
      setTransitLoading(false);
    }
  }, []);

  // Poll `/api/buses` every 5 seconds once scene is ready (smooth live gliding!)
  useEffect(() => {
    if (!sceneReady) return;
    const controller = new AbortController();
    void refreshTransit(controller.signal);
    const interval = window.setInterval(() => {
      void refreshTransit();
    }, 5000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [sceneReady, refreshTransit]);

  // Focus camera onto a selected live bus or e-cart
  const handleSelectVehicle = useCallback(
    (vehicle: LiveVehicle) => {
      setSelectedVehicleNo(vehicle.vehicleNo);
      setSelectedBuilding(null);
      setTransitOpen(true);
      setNavigatorOpen(false);
      const metrics = metricsRef.current;
      if (!metrics) return;
      const target = new THREE.Vector3(vehicle.x, vehicle.y + 1.5, vehicle.z);
      if (viewMode === 'street') {
        setCameraGoal({
          token: nextToken(),
          position: new THREE.Vector3(
            vehicle.x + 28,
            metrics.groundY + streetEyeHeight,
            vehicle.z + 32
          ),
          target,
          preserveDirection: false,
          speed: 4.2,
        });
      } else {
        setCameraGoal({
          token: nextToken(),
          position: new THREE.Vector3(vehicle.x + 65, metrics.groundY + 75, vehicle.z + 85),
          target,
          preserveDirection: false,
          speed: 4.2,
        });
      }
    },
    [viewMode, streetEyeHeight]
  );

  // Merge extra landmarks as searchable ResolvedBuilding-shaped entries so search finds OAT, CFI, Main Gate, etc.
  const combinedSearchable = useMemo(() => {
    const extras: ResolvedBuilding[] = EXTRA_LANDMARKS.map((lm) => {
      const center = new THREE.Vector3(lm.x, 4, lm.z);
      const size = new THREE.Vector3(18, 12, 18);
      const box = new THREE.Box3().setFromCenterAndSize(center, size);
      return {
        id: lm.id,
        meshKey: lm.id,
        name: lm.name,
        isNamed: true,
        category:
          lm.category === 'Hostel'
            ? 'Hostel'
            : lm.category === 'Academic'
              ? 'Academic'
              : lm.category === 'Food'
                ? 'Mess'
                : 'Landmark',
        rawCategory: lm.category,
        height: null,
        levels: null,
        box,
        center,
        labelPosition: new THREE.Vector3(lm.x, lm.y, lm.z),
        size,
        meshes: [],
        labelPriority: lm.isMajor ? 60 : 40,
        isMajor: lm.isMajor,
      };
    });
    return [...searchableBuildings, ...extras].sort((a, b) => a.name.localeCompare(b.name));
  }, [searchableBuildings]);

  // Nearest live vehicle arrival for the currently selected official bus/E-cart stop
  const selectedStopArrival = useMemo(() => {
    if (!selectedOfficialStop) {
      return { vehicle: null as LiveVehicle | null, distanceMeters: null as number | null, etaLabel: '—' };
    }
    const pool = transitVehicles.filter((v) => {
      if (selectedOfficialStop.stopType === 'bus') return v.kind === 'BUS';
      if (selectedOfficialStop.stopType === 'cart') return v.kind === 'EV';
      return true;
    });
    let best: LiveVehicle | null = null;
    let bestDist = Infinity;
    for (const v of pool) {
      const d = Math.hypot(v.x - selectedOfficialStop.x, v.z - selectedOfficialStop.z);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    if (!best) return { vehicle: null, distanceMeters: null, etaLabel: 'No live vehicles' };
    const distM = Math.round(bestDist);
    if (distM < 45) return { vehicle: best, distanceMeters: distM, etaLabel: 'At stop' };
    const kmh = best.speed >= 4 ? Math.min(35, best.speed) : best.kind === 'BUS' ? 18 : 14;
    const min = Math.max(1, Math.round((distM * 1.22) / ((kmh * 1000) / 60)));
    return { vehicle: best, distanceMeters: distM, etaLabel: `~${min} min` };
  }, [selectedOfficialStop, transitVehicles]);

  // Focus camera onto a clicked official Moving Mountains bus/E-cart stop
  const handleSelectOfficialStop = useCallback(
    (stop: OfficialTransitStop) => {
      setSelectedOfficialStop(stop);
      setSelectedExtraLandmark(null);
      setSelectedVehicleNo(null);
      setSelectedBuilding(null);
      if (window.innerWidth < 640) {
        setTransitOpen(false);
        setNavigatorOpen(false);
      }
      const metrics = metricsRef.current;
      if (!metrics) return;
      const target = new THREE.Vector3(stop.x, metrics.groundY + 4, stop.z);
      if (viewMode === 'street') {
        setCameraGoal({
          token: nextToken(),
          position: new THREE.Vector3(stop.x + 22, metrics.groundY + streetEyeHeight, stop.z + 24),
          target,
          preserveDirection: false,
          speed: 4.2,
        });
      } else {
        setCameraGoal({
          token: nextToken(),
          position: new THREE.Vector3(stop.x + 58, metrics.groundY + 66, stop.z + 78),
          target,
          preserveDirection: false,
          speed: 4.2,
        });
      }
    },
    [viewMode, streetEyeHeight]
  );

  // Jump straight to eye-level Street View on the nearest real road at a selected stop
  const handleJumpStopToStreet = useCallback(() => {
    if (!selectedOfficialStop || !metricsRef.current) return;
    const metrics = metricsRef.current;
    setViewMode('street');
    setTransitOpen(false);
    setNavigatorOpen(false);

    const vp = findRoadViewpoint(
      roadGraphRef.current,
      selectedOfficialStop.x,
      selectedOfficialStop.z,
      streetEyeHeight
    );
    if (vp) {
      setCameraGoal({
        token: nextToken(),
        position: vp.position,
        target: vp.target,
        preserveDirection: false,
        speed: 4.2,
      });
      return;
    }

    setCameraGoal({
      token: nextToken(),
      position: new THREE.Vector3(
        selectedOfficialStop.x + 20,
        metrics.groundY + streetEyeHeight,
        selectedOfficialStop.z + 24
      ),
      target: new THREE.Vector3(
        selectedOfficialStop.x,
        metrics.groundY + streetEyeHeight + 1.5,
        selectedOfficialStop.z
      ),
      preserveDirection: false,
      speed: 4.2,
    });
  }, [selectedOfficialStop, streetEyeHeight]);

  // Focus camera onto a clicked extra landmark (OAT, CFI, Gajendra Circle, Main Gate, etc.)
  const handleSelectExtraLandmark = useCallback(
    (lm: ExtraLandmark) => {
      setSelectedExtraLandmark(lm);
      setSelectedOfficialStop(null);
      setSelectedVehicleNo(null);
      setSelectedBuilding(null);
      if (window.innerWidth < 640) {
        setTransitOpen(false);
        setNavigatorOpen(false);
      }
      const metrics = metricsRef.current;
      if (!metrics) return;
      const target = new THREE.Vector3(lm.x, metrics.groundY + 10, lm.z);
      if (viewMode === 'street') {
        setCameraGoal({
          token: nextToken(),
          position: new THREE.Vector3(lm.x + 34, metrics.groundY + streetEyeHeight, lm.z + 38),
          target,
          preserveDirection: false,
          speed: 4.2,
        });
      } else {
        setCameraGoal({
          token: nextToken(),
          position: new THREE.Vector3(lm.x + 75, metrics.groundY + 88, lm.z + 95),
          target,
          preserveDirection: false,
          speed: 4.2,
        });
      }
    },
    [viewMode, streetEyeHeight]
  );

  const handleJumpLandmarkToStreet = useCallback(() => {
    if (!selectedExtraLandmark || !metricsRef.current) return;
    const metrics = metricsRef.current;
    setViewMode('street');
    setTransitOpen(false);
    setNavigatorOpen(false);

    const vp = findRoadViewpoint(
      roadGraphRef.current,
      selectedExtraLandmark.x,
      selectedExtraLandmark.z,
      streetEyeHeight,
      {
        lookAtTarget: new THREE.Vector3(
          selectedExtraLandmark.x,
          roadGraphRef.current.roadY + streetEyeHeight + 3,
          selectedExtraLandmark.z
        ),
      }
    );
    if (vp) {
      setCameraGoal({
        token: nextToken(),
        position: vp.position,
        target: vp.target,
        preserveDirection: false,
        speed: 4.2,
      });
      return;
    }

    setCameraGoal({
      token: nextToken(),
      position: new THREE.Vector3(
        selectedExtraLandmark.x + 32,
        metrics.groundY + streetEyeHeight,
        selectedExtraLandmark.z + 36
      ),
      target: new THREE.Vector3(
        selectedExtraLandmark.x,
        metrics.groundY + streetEyeHeight + 3,
        selectedExtraLandmark.z
      ),
      preserveDirection: false,
      speed: 4.2,
    });
  }, [selectedExtraLandmark, streetEyeHeight]);

  // Focus camera onto a clicked bus stop from TransitPanel list
  const handleSelectStop = useCallback(
    (stop: BusStop) => {
      // Match to nearest official stop if available so StopInfoCard opens cleanly
      let best: OfficialTransitStop | null = null;
      let bestD = Infinity;
      for (const s of MOVING_MOUNTAINS_STOPS) {
        const d = Math.hypot(s.x - stop.x, s.z - stop.z);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      if (best && bestD < 80) {
        handleSelectOfficialStop(best);
        return;
      }
      setSelectedVehicleNo(null);
      setSelectedBuilding(null);
      const metrics = metricsRef.current;
      if (!metrics) return;
      const target = new THREE.Vector3(stop.x, metrics.groundY + 2, stop.z);
      setCameraGoal({
        token: nextToken(),
        position: new THREE.Vector3(stop.x + 55, metrics.groundY + 65, stop.z + 75),
        target,
        preserveDirection: false,
        speed: 4.2,
      });
    },
    [handleSelectOfficialStop]
  );

  // Receive computed Box3 bounds, buildings, and road navigation graph from CampusScene
  const handleSceneReady = useCallback(
    (payload: {
      buildings: ResolvedBuilding[];
      searchableBuildings: ResolvedBuilding[];
      metrics: SceneMetrics;
      roadGraph: RoadGraph;
    }) => {
      metricsRef.current = payload.metrics;
      roadGraphRef.current = payload.roadGraph;
      setSearchableBuildings(payload.searchableBuildings);
      setSceneReady(true);

      if (!initialFramedRef.current) {
        initialFramedRef.current = true;
        if (initialViewMode === 'street') {
          const { center, groundY, radius } = payload.metrics;
          setCameraGoal({
            token: nextToken(),
            position: new THREE.Vector3(
              center.x,
              groundY + streetEyeHeight,
              center.z + Math.min(45, radius * 0.15)
            ),
            target: new THREE.Vector3(center.x, groundY + streetEyeHeight + 1, center.z),
            preserveDirection: false,
            speed: 5,
          });
        } else {
          setCameraGoal(getAerialOverviewGoal(payload.metrics, nextToken()));
        }
      }
    },
    [initialViewMode, streetEyeHeight]
  );

  // Select & smoothly focus a building (handles both GLB buildings & extraLandmarks.ts entries)
  const handleSelectBuilding = useCallback(
    (building: ResolvedBuilding | null) => {
      if (building && building.id.startsWith('extra:')) {
        const extra = EXTRA_LANDMARKS.find((l) => l.id === building.id);
        if (extra) {
          handleSelectExtraLandmark(extra);
          return;
        }
      }
      setSelectedBuilding(building);
      if (building) {
        setSelectedOfficialStop(null);
        setSelectedExtraLandmark(null);
      }
      if (!building || !metricsRef.current) return;

      setCameraGoal(
        getBuildingFocusGoal(
          building,
          viewMode,
          metricsRef.current,
          streetEyeHeight,
          nextToken(),
          roadGraphRef.current
        )
      );
    },
    [viewMode, streetEyeHeight, handleSelectExtraLandmark]
  );

  // Open Navigator with selected building as destination
  const handleNavigateHere = useCallback(
    (building: ResolvedBuilding) => {
      setDestinationBuilding(building);
      setNavigatorOpen(true);
      setIsPickingStartOnMap(false);

      // Provide a helpful default start point if none set yet
      if (!startBuilding && !startCustomPoint) {
        const fallback = findSuggestedStartBuilding(
          searchableBuildings.filter((b) => b.id !== building.id)
        );
        if (fallback) {
          setStartBuilding(fallback);
          setGpsMessage(`Using ${fallback.name} as start — click "Use My GPS" or pick your location.`);
          setGpsTone('neutral');
        }
      }
    },
    [startBuilding, startCustomPoint, searchableBuildings]
  );

  // Focus top-down aerial view directly on the starting point / user's location (Google Maps style)
  const focusTopViewOnPoint = useCallback(
    (origin: THREE.Vector3, lookToward?: THREE.Vector3 | null) => {
      const metrics = metricsRef.current;
      if (!metrics) return;

      let dirX = 0;
      let dirZ = -1;
      if (lookToward) {
        const dx = lookToward.x - origin.x;
        const dz = lookToward.z - origin.z;
        const len = Math.hypot(dx, dz);
        if (len > 1) {
          dirX = dx / len;
          dirZ = dz / len;
        }
      }

      const backOffset = 75;
      const height = 210;
      setViewMode('aerial');
      setCameraGoal({
        token: nextToken(),
        position: new THREE.Vector3(
          origin.x - dirX * backOffset,
          metrics.groundY + height,
          origin.z - dirZ * backOffset
        ),
        target: new THREE.Vector3(
          origin.x + dirX * 20,
          metrics.groundY + 2,
          origin.z + dirZ * 20
        ),
        preserveDirection: false,
        speed: 4.2,
      });
    },
    []
  );

  // Request live GPS via Browser Geolocation API
  const handleUseGPS = useCallback(async () => {
    const metrics = metricsRef.current;
    if (!metrics) return;

    setGpsLoading(true);
    setGpsMessage(null);
    setIsPickingStartOnMap(false);

    const res = await requestCampusGeolocation(metrics);
    setGpsLoading(false);

    if (res.status === 'located') {
      setStartBuilding(null);
      setStartCustomPoint({ position: res.position, label: 'My GPS' });
      setGpsMessage(`Located on campus (±${res.accuracyMeters}m accuracy).`);
      setGpsTone('success');
      focusTopViewOnPoint(res.position, destinationBuilding?.center ?? null);
      return;
    }

    setGpsMessage(res.message);
    setGpsTone('warning');
  }, [destinationBuilding, focusTopViewOnPoint]);

  // Swap start & destination buildings
  const handleSwapRoute = useCallback(() => {
    if (!destinationBuilding && !startBuilding) return;
    const prevDest = destinationBuilding;
    const prevStart = startBuilding;
    setStartCustomPoint(null);
    setStartBuilding(prevDest);
    setDestinationBuilding(prevStart);
  }, [destinationBuilding, startBuilding]);

  // Clear route completely
  const handleClearRoute = useCallback(() => {
    setStartBuilding(null);
    setStartCustomPoint(null);
    setDestinationBuilding(null);
    setIsPickingStartOnMap(false);
    setGpsMessage(null);
  }, []);

  // Start navigation in top-down view focused on the starting point / user's location (NO auto Street View)
  const handleStartNavigation = useCallback(() => {
    const startPos = startCustomPoint?.position ?? startBuilding?.center ?? null;
    if (!startPos || !metricsRef.current) return;

    const targetRoute =
      activeRoute ?? activeTransitItinerary?.walkToStop ?? activeTransitItinerary?.busRide ?? null;
    const lookToward =
      targetRoute && targetRoute.points.length >= 2
        ? targetRoute.points[Math.min(5, targetRoute.points.length - 1)]
        : destinationBuilding?.center ?? null;

    setNavigatorOpen(false);
    setSelectedBuilding(null);
    setSelectedOfficialStop(null);
    setSelectedExtraLandmark(null);
    focusTopViewOnPoint(startPos, lookToward);
  }, [
    startCustomPoint,
    startBuilding,
    activeRoute,
    activeTransitItinerary,
    destinationBuilding,
    focusTopViewOnPoint,
  ]);

  // Jump straight to Street View on the nearest road facing a specific building
  const handleJumpToStreet = useCallback(
    (building: ResolvedBuilding) => {
      setSelectedBuilding(building);
      setViewMode('street');
      setTransitOpen(false);
      setNavigatorOpen(false);
      if (!metricsRef.current) return;

      setCameraGoal(
        getBuildingFocusGoal(
          building,
          'street',
          metricsRef.current,
          streetEyeHeight,
          nextToken(),
          roadGraphRef.current
        )
      );
    },
    [streetEyeHeight]
  );

  // Switch between Aerial View and Street View smoothly
  const handleChangeViewMode = useCallback(
    (nextMode: ViewMode) => {
      if (nextMode === viewMode) return;
      setViewMode(nextMode);
      setIsPickingStartOnMap(false);
      const metrics = metricsRef.current;
      if (!metrics) return;

      if (nextMode === 'aerial') {
        if (selectedBuilding) {
          setCameraGoal(
            getBuildingFocusGoal(
              selectedBuilding,
              'aerial',
              metrics,
              streetEyeHeight,
              nextToken(),
              roadGraphRef.current
            )
          );
        } else {
          setCameraGoal(getAerialOverviewGoal(metrics, nextToken()));
        }
        return;
      }

      // Entering Street View: ALWAYS snap onto a real open road (never inside a building!)
      setTransitOpen(false);
      setNavigatorOpen(false);

      if (selectedBuilding) {
        setCameraGoal(
          getBuildingFocusGoal(
            selectedBuilding,
            'street',
            metrics,
            streetEyeHeight,
            nextToken(),
            roadGraphRef.current
          )
        );
      } else {
        const vp = findRoadViewpoint(
          roadGraphRef.current,
          metrics.center.x,
          metrics.center.z,
          streetEyeHeight
        );
        if (vp) {
          setCameraGoal({
            token: nextToken(),
            position: vp.position,
            target: vp.target,
            preserveDirection: false,
            speed: 3.8,
          });
        } else {
          const offset = Math.min(40, metrics.radius * 0.14);
          setCameraGoal({
            token: nextToken(),
            position: new THREE.Vector3(
              metrics.center.x + offset * 0.3,
              metrics.groundY + streetEyeHeight,
              metrics.center.z + offset
            ),
            target: new THREE.Vector3(
              metrics.center.x,
              metrics.groundY + streetEyeHeight + 1.2,
              metrics.center.z
            ),
            preserveDirection: false,
            speed: 3.6,
          });
        }
      }
    },
    [viewMode, selectedBuilding, streetEyeHeight]
  );

  // Handle ground/road clicks (either Map-Pick Start or Street View click-to-glide)
  const handleGroundClick = useCallback(
    (point: THREE.Vector3) => {
      if (isPickingStartOnMap) {
        setStartBuilding(null);
        setStartCustomPoint({
          position: point.clone(),
          label: 'Pinned Spot',
        });
        setIsPickingStartOnMap(false);
        setGpsMessage('Start point pinned on map.');
        setGpsTone('success');
        return;
      }

      // In Street View, click-to-glide strictly stays on actual roads!
      const roadGraph = roadGraphRef.current;
      let glidePos = new THREE.Vector3(point.x, point.y + streetEyeHeight, point.z);
      if (roadGraph.nodes.length > 0) {
        if (roadGraph.isPointOnRoad(point.x, point.z, 1.5)) {
          glidePos.set(point.x, roadGraph.roadY + streetEyeHeight, point.z);
        } else {
          const snap = snapToNearestRoad(roadGraph, point.x, point.z);
          if (!snap) return;
          glidePos.set(snap.position.x, roadGraph.roadY + streetEyeHeight, snap.position.z);
        }
      }

      const token = nextToken();
      setGlideMarker({
        token,
        position: new THREE.Vector3(glidePos.x, roadGraph.roadY || point.y, glidePos.z),
      });
      setCameraGoal({
        token,
        position: glidePos,
        preserveDirection: true,
        speed: 4.5,
      });
    },
    [isPickingStartOnMap, streetEyeHeight]
  );

  // Reset camera overview
  const handleResetCamera = useCallback(() => {
    const metrics = metricsRef.current;
    if (!metrics) return;
    setSelectedBuilding(null);
    setSelectedOfficialStop(null);
    setSelectedExtraLandmark(null);
    setViewMode('aerial');
    setIsPickingStartOnMap(false);
    setResetSignal((n) => n + 1);
    setCameraGoal(getAerialOverviewGoal(metrics, nextToken()));
  }, []);

  const handleGoalComplete = useCallback(() => {
    setCameraGoal(null);
  }, []);

  return (
    <div
      className={`relative overflow-hidden bg-slate-900 text-slate-100 select-none ${className}`}
    >
      <CampusErrorBoundary modelUrl={modelUrl} metadataUrl={metadataUrl}>
        <Canvas
          shadows="percentage"
          dpr={[1, 2]}
          camera={{ fov: 46, near: 0.5, far: 12000, position: [260, 220, 420] }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {metadata !== null && (
            <Suspense fallback={null}>
              <CampusScene
                modelUrl={modelUrl}
                dracoDecoderPath={dracoDecoderPath}
                metadata={metadata}
                viewMode={viewMode}
                labelMode={labelMode}
                streetEyeHeight={streetEyeHeight}
                selectedBuildingId={selectedBuilding?.id ?? null}
                hoveredBuildingId={hoveredBuildingId}
                cameraGoal={cameraGoal}
                glideMarker={glideMarker}
                isPickingStartOnMap={isPickingStartOnMap}
                navStartPosition={navStartPosition}
                navStartLabel={navStartLabel}
                navDestinationPosition={navDestinationPosition}
                navDestinationLabel={navDestinationLabel}
                activeRoute={activeRoute}
                transitItinerary={activeTransitItinerary}
                transitVisible={transitOpen || transitVehicles.length > 0}
                transitShowStops={transitShowStops}
                transitFilter={transitFilter}
                transitVehicles={transitVehicles}
                officialStops={MOVING_MOUNTAINS_STOPS}
                extraLandmarks={EXTRA_LANDMARKS}
                selectedVehicleNo={selectedVehicleNo}
                selectedStopId={selectedOfficialStop?.id ?? null}
                selectedLandmarkId={selectedExtraLandmark?.id ?? null}
                onSelectVehicle={handleSelectVehicle}
                onSelectOfficialStop={handleSelectOfficialStop}
                onSelectLandmark={handleSelectExtraLandmark}
                onSceneReady={handleSceneReady}
                onSelectBuilding={handleSelectBuilding}
                onHoverBuilding={setHoveredBuildingId}
                onGroundClick={handleGroundClick}
                onGoalComplete={handleGoalComplete}
              />
            </Suspense>
          )}
        </Canvas>
      </CampusErrorBoundary>

      {/* Live Suspense / GLB download loading overlay */}
      <LoadingOverlay
        metadataLoading={metadata === null}
        sceneReady={sceneReady}
      />

      {/* Active map-pick banner */}
      {isPickingStartOnMap && (
        <div className="fixed left-1/2 top-4 z-40 -translate-x-1/2 rounded-lg border border-white/15 bg-[#0B0F17]/95 px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] shadow-xl backdrop-blur-md">
          Click any road or ground spot to set starting point
        </div>
      )}

      {/* Non-fatal metadata warning pill */}
      {metadataError && sceneReady && (
        <div className="fixed left-1/2 top-4 z-30 -translate-x-1/2 rounded-xl border border-amber-500/40 bg-amber-950/80 px-3.5 py-2 text-[11px] font-medium text-amber-200 shadow-lg backdrop-blur-md">
          Metadata missing ({metadataUrl}) — 3D geometry loaded without labels.
        </div>
      )}

      {/* HUD, Names Toggle, Navigator, Search Overlay & Building Info Card */}
      {sceneReady && (
        <>
          <CampusControlsHUD
            title={title}
            viewMode={viewMode}
            labelMode={labelMode}
            labeledCount={combinedSearchable.length}
            navigatorOpen={navigatorOpen}
            hasActiveRoute={Boolean(activeRoute || activeTransitItinerary)}
            transitOpen={transitOpen}
            transitCount={transitVehicles.length}
            stopsVisible={transitShowStops}
            onChangeViewMode={handleChangeViewMode}
            onChangeLabelMode={setLabelMode}
            onToggleNavigator={() => {
              setNavigatorOpen((v) => {
                const next = !v;
                if (next) {
                  setTransitOpen(false);
                  const focusOrigin = startCustomPoint?.position ?? startBuilding?.center ?? null;
                  if (focusOrigin) {
                    focusTopViewOnPoint(focusOrigin, destinationBuilding?.center ?? null);
                  } else if (viewMode === 'street' && metricsRef.current) {
                    setViewMode('aerial');
                    setCameraGoal(getAerialOverviewGoal(metricsRef.current, nextToken()));
                  }
                }
                return next;
              });
            }}
            onToggleTransit={() => {
              setTransitOpen((v) => {
                const next = !v;
                if (next) setNavigatorOpen(false);
                return next;
              });
            }}
            onToggleStops={() => setTransitShowStops((v) => !v)}
            onResetCamera={handleResetCamera}
          />

          <SearchOverlay
            buildings={combinedSearchable}
            selectedBuildingId={selectedBuilding?.id ?? selectedExtraLandmark?.id ?? null}
            resetSignal={resetSignal}
            onSelectBuilding={handleSelectBuilding}
          />

          <NavigationPanel
            isOpen={navigatorOpen}
            buildings={combinedSearchable}
            travelMode={travelMode}
            walkRoute={walkRoute}
            cycleRoute={cycleRoute}
            transitItinerary={transitItinerary}
            startBuilding={startBuilding}
            startCustomPoint={startCustomPoint ? { label: startCustomPoint.label } : null}
            destinationBuilding={destinationBuilding}
            gpsLoading={gpsLoading}
            gpsMessage={gpsMessage}
            gpsTone={gpsTone}
            isPickingStartOnMap={isPickingStartOnMap}
            onChangeTravelMode={setTravelMode}
            onClose={() => {
              setNavigatorOpen(false);
              setIsPickingStartOnMap(false);
            }}
            onUseGPS={handleUseGPS}
            onTogglePickStartOnMap={() => setIsPickingStartOnMap((v) => !v)}
            onSelectStartBuilding={(b) => {
              setStartCustomPoint(null);
              setStartBuilding(b);
              setIsPickingStartOnMap(false);
            }}
            onSelectDestination={setDestinationBuilding}
            onSwap={handleSwapRoute}
            onClearRoute={handleClearRoute}
            onStartNavigation={handleStartNavigation}
          />

          <TransitPanel
            isOpen={transitOpen}
            loading={transitLoading}
            error={transitError}
            lastUpdated={transitUpdatedAt}
            vehicles={transitVehicles}
            stops={transitStops}
            filter={transitFilter}
            showStops={transitShowStops}
            selectedVehicleNo={selectedVehicleNo}
            onChangeFilter={setTransitFilter}
            onToggleShowStops={() => setTransitShowStops((v) => !v)}
            onRefresh={() => void refreshTransit()}
            onSelectVehicle={handleSelectVehicle}
            onSelectStop={handleSelectStop}
            onClose={() => {
              setTransitOpen(false);
              setSelectedVehicleNo(null);
            }}
          />

          <BuildingInfoCard
            building={selectedBuilding}
            viewMode={viewMode}
            onFocus={handleSelectBuilding}
            onJumpToStreet={handleJumpToStreet}
            onNavigateHere={handleNavigateHere}
            onClose={() => setSelectedBuilding(null)}
          />

          <StopInfoCard
            stop={selectedOfficialStop}
            nearestVehicle={selectedStopArrival.vehicle}
            nearestDistanceMeters={selectedStopArrival.distanceMeters}
            etaLabel={selectedStopArrival.etaLabel}
            viewMode={viewMode}
            onFocus={() => {
              if (selectedOfficialStop) handleSelectOfficialStop(selectedOfficialStop);
            }}
            onJumpToStreet={handleJumpStopToStreet}
            onClose={() => setSelectedOfficialStop(null)}
          />

          <ExtraLandmarkInfoCard
            landmark={selectedExtraLandmark}
            viewMode={viewMode}
            onFocus={() => {
              if (selectedExtraLandmark) handleSelectExtraLandmark(selectedExtraLandmark);
            }}
            onJumpToStreet={handleJumpLandmarkToStreet}
            onNavigateHere={() => {
              if (!selectedExtraLandmark) return;
              const matched = combinedSearchable.find((b) => b.id === selectedExtraLandmark.id);
              if (matched) handleNavigateHere(matched);
            }}
            onClose={() => setSelectedExtraLandmark(null)}
          />
        </>
      )}
    </div>
  );
}
