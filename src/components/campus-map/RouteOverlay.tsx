import { useEffect, useMemo, useRef } from 'react';
import { Billboard, Line, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RouteResult } from './navigation';
import type { TransitItinerary } from './transitPlanner';

interface RouteOverlayProps {
  startPosition: THREE.Vector3 | null;
  startLabel: string;
  destinationPosition: THREE.Vector3 | null;
  destinationLabel: string;
  route: RouteResult | null;
  transitItinerary: TransitItinerary | null;
  groundY: number;
  isStreetView?: boolean;
}

const PULSE_COUNT = 5;

function buildTubeFromPoints(points: THREE.Vector3[], radius: number) {
  if (points.length < 2) return null;
  const curvePath = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (a.distanceToSquared(b) < 1e-4) continue;
    curvePath.add(new THREE.LineCurve3(a, b));
  }
  if (curvePath.curves.length === 0) return null;
  const totalSegs = Math.min(400, Math.max(curvePath.curves.length * 2, 48));
  const geo = new THREE.TubeGeometry(curvePath, totalSegs, radius, 8, false);
  return { curvePath, geo };
}

/**
 * Renders the 3D campus navigation overlay in the restrained minimal dark palette:
 * - **Walk / Cycle:** Clean solid route tube along verified road vertices + subtle start/end connectors.
 * - **Transit (Walk -> Bus -> Walk):**
 *   - Dashed walking lines to/from the stops
 *   - Solid accent tube for the bus/E-cart leg
 *   - Clear `BOARD` & `ALIGHT` markers
 */
export function RouteOverlay({
  startPosition,
  startLabel,
  destinationPosition,
  destinationLabel,
  route,
  transitItinerary,
  groundY,
  isStreetView = false,
}: RouteOverlayProps) {
  const startRingRef = useRef<THREE.Mesh>(null);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);

  const singleVisuals = useMemo(() => {
    if (transitItinerary || !route || route.points.length < 2) return null;
    const coreRadius = isStreetView ? 0.45 : 1.05;
    const glowRadius = isStreetView ? 0.9 : 1.95;
    const core = buildTubeFromPoints(route.points, coreRadius);
    const glow = buildTubeFromPoints(route.points, glowRadius);
    if (!core || !glow) return null;
    return { curvePath: core.curvePath, coreGeo: core.geo, glowGeo: glow.geo };
  }, [route, transitItinerary, isStreetView]);

  const busVisuals = useMemo(() => {
    if (!transitItinerary || transitItinerary.busRide.points.length < 2) return null;
    const coreRadius = isStreetView ? 0.55 : 1.3;
    const glowRadius = isStreetView ? 1.05 : 2.3;
    const core = buildTubeFromPoints(transitItinerary.busRide.points, coreRadius);
    const glow = buildTubeFromPoints(transitItinerary.busRide.points, glowRadius);
    if (!core || !glow) return null;
    return { curvePath: core.curvePath, coreGeo: core.geo, glowGeo: glow.geo };
  }, [transitItinerary, isStreetView]);

  useEffect(() => {
    return () => {
      singleVisuals?.coreGeo.dispose();
      singleVisuals?.glowGeo.dispose();
    };
  }, [singleVisuals]);

  useEffect(() => {
    return () => {
      busVisuals?.coreGeo.dispose();
      busVisuals?.glowGeo.dispose();
    };
  }, [busVisuals]);

  const activeCurve = busVisuals?.curvePath ?? singleVisuals?.curvePath ?? null;
  const activeDist =
    transitItinerary?.busRide.distanceMeters ?? route?.distanceMeters ?? 200;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (startRingRef.current) {
      const cycle = (t * 0.7) % 1;
      const scale = 0.8 + cycle * 2.2;
      startRingRef.current.scale.set(scale, scale, 1);
      const mat = startRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 * (1 - cycle);
    }

    if (activeCurve) {
      const speed = Math.max(0.08, Math.min(0.24, 34 / Math.max(80, activeDist)));
      for (let i = 0; i < PULSE_COUNT; i++) {
        const mesh = pulseRefs.current[i];
        if (!mesh) continue;
        const u = (t * speed + i / PULSE_COUNT) % 1;
        activeCurve.getPointAt(u, mesh.position);
      }
    }
  });

  const singleColor = route?.travelMode === 'cycle' ? '#93c5fd' : '#f8fafc';
  const singleHalo = route?.travelMode === 'cycle' ? '#3b82f6' : '#94a3b8';

  const walkLeg1Pts = useMemo(() => {
    if (!transitItinerary) return null;
    const pts: THREE.Vector3[] = [];
    if (transitItinerary.walkToStop.startConnector) {
      pts.push(transitItinerary.walkToStop.startConnector[0]);
    }
    pts.push(...transitItinerary.walkToStop.points);
    if (transitItinerary.walkToStop.endConnector) {
      pts.push(transitItinerary.walkToStop.endConnector[1]);
    }
    return pts.length >= 2 ? pts : null;
  }, [transitItinerary]);

  const walkLeg2Pts = useMemo(() => {
    if (!transitItinerary) return null;
    const pts: THREE.Vector3[] = [];
    if (transitItinerary.walkFromStop.startConnector) {
      pts.push(transitItinerary.walkFromStop.startConnector[0]);
    }
    pts.push(...transitItinerary.walkFromStop.points);
    if (transitItinerary.walkFromStop.endConnector) {
      pts.push(transitItinerary.walkFromStop.endConnector[1]);
    }
    return pts.length >= 2 ? pts : null;
  }, [transitItinerary]);

  return (
    <group name="campus_navigation_overlay">
      {/* Walk / Cycle building-to-road dashed connectors */}
      {!transitItinerary && route?.startConnector && (
        <Line
          points={route.startConnector}
          color="#94a3b8"
          lineWidth={1.75}
          dashed
          dashSize={3}
          gapSize={2}
          transparent
          opacity={0.75}
          depthTest={false}
          renderOrder={21}
        />
      )}
      {!transitItinerary && route?.endConnector && (
        <Line
          points={route.endConnector}
          color="#cbd5e1"
          lineWidth={1.75}
          dashed
          dashSize={3}
          gapSize={2}
          transparent
          opacity={0.75}
          depthTest={false}
          renderOrder={21}
        />
      )}

      {/* Transit Mode: Dashed Walking Legs */}
      {walkLeg1Pts && (
        <Line
          points={walkLeg1Pts}
          color="#cbd5e1"
          lineWidth={2.5}
          dashed
          dashSize={4.5}
          gapSize={3}
          transparent
          opacity={0.92}
          depthTest={false}
          renderOrder={22}
        />
      )}
      {walkLeg2Pts && (
        <Line
          points={walkLeg2Pts}
          color="#cbd5e1"
          lineWidth={2.5}
          dashed
          dashSize={4.5}
          gapSize={3}
          transparent
          opacity={0.92}
          depthTest={false}
          renderOrder={22}
        />
      )}

      {/* Start Beacon */}
      {startPosition && (
        <group position={[startPosition.x, groundY + 0.6, startPosition.z]}>
          <mesh ref={startRingRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={25}>
            <ringGeometry args={[3.2, 4.4, 32]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.45} depthTest={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={26}>
            <circleGeometry args={[2.6, 24]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.95} depthTest={false} />
          </mesh>
          <mesh position={[0, 12, 0]} renderOrder={27}>
            <cylinderGeometry args={[0.35, 0.35, 24, 8]} />
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.7} depthTest={false} />
          </mesh>
          <Billboard position={[0, 28, 0]}>
            <Text
              fontSize={5.5}
              fontWeight={700}
              letterSpacing={0.07}
              color="#f8fafc"
              outlineColor="#0b0f17"
              outlineWidth={0.95}
              anchorX="center"
              anchorY="bottom"
              renderOrder={35}
              material-depthTest={false}
            >
              {`START · ${startLabel.toUpperCase()}`}
            </Text>
          </Billboard>
        </group>
      )}

      {/* Single-Mode Solid Route Tube (Walk / Cycle) */}
      {singleVisuals && (
        <>
          <mesh geometry={singleVisuals.glowGeo} renderOrder={22}>
            <meshBasicMaterial
              color={singleHalo}
              transparent
              opacity={0.22}
              depthTest={isStreetView}
            />
          </mesh>
          <mesh geometry={singleVisuals.coreGeo} renderOrder={23}>
            <meshBasicMaterial
              color={singleColor}
              transparent
              opacity={0.95}
              depthTest={isStreetView}
            />
          </mesh>
        </>
      )}

      {/* Transit Mode: Solid Bus / E-Cart Ride Tube + Boarding / Alighting Markers */}
      {busVisuals && transitItinerary && (
        <>
          <mesh geometry={busVisuals.glowGeo} renderOrder={22}>
            <meshBasicMaterial
              color="#3b82f6"
              transparent
              opacity={0.24}
              depthTest={isStreetView}
            />
          </mesh>
          <mesh geometry={busVisuals.coreGeo} renderOrder={23}>
            <meshBasicMaterial
              color="#60a5fa"
              transparent
              opacity={0.98}
              depthTest={isStreetView}
            />
          </mesh>

          {/* Boarding Stop Marker */}
          <group
            position={[
              transitItinerary.boardingStop.x,
              groundY + 0.9,
              transitItinerary.boardingStop.z,
            ]}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={27}>
              <ringGeometry args={[3.0, 4.4, 24]} />
              <meshBasicMaterial color="#60a5fa" depthTest={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={28}>
              <circleGeometry args={[2.3, 24]} />
              <meshBasicMaterial color="#f8fafc" depthTest={false} />
            </mesh>
            <Billboard position={[0, 14, 0]}>
              <Text
                fontSize={4.8}
                fontWeight={700}
                letterSpacing={0.06}
                color="#93c5fd"
                outlineColor="#0b0f17"
                outlineWidth={0.85}
                anchorX="center"
                anchorY="bottom"
                renderOrder={34}
                material-depthTest={false}
              >
                {`BOARD · ${transitItinerary.boardingStop.shortName.toUpperCase()}`}
              </Text>
            </Billboard>
          </group>

          {/* Alighting Stop Marker */}
          <group
            position={[
              transitItinerary.alightingStop.x,
              groundY + 0.9,
              transitItinerary.alightingStop.z,
            ]}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={27}>
              <ringGeometry args={[3.0, 4.4, 24]} />
              <meshBasicMaterial color="#93c5fd" depthTest={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={28}>
              <circleGeometry args={[2.3, 24]} />
              <meshBasicMaterial color="#0b0f17" depthTest={false} />
            </mesh>
            <Billboard position={[0, 14, 0]}>
              <Text
                fontSize={4.8}
                fontWeight={700}
                letterSpacing={0.06}
                color="#f8fafc"
                outlineColor="#0b0f17"
                outlineWidth={0.85}
                anchorX="center"
                anchorY="bottom"
                renderOrder={34}
                material-depthTest={false}
              >
                {`ALIGHT · ${transitItinerary.alightingStop.shortName.toUpperCase()}`}
              </Text>
            </Billboard>
          </group>
        </>
      )}

      {/* Subtle directional pulse dots traveling along active route / bus leg */}
      {activeCurve &&
        Array.from({ length: PULSE_COUNT }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              pulseRefs.current[i] = el;
            }}
            renderOrder={28}
          >
            <sphereGeometry args={[isStreetView ? 0.7 : 1.7, 12, 12]} />
            <meshBasicMaterial color="#ffffff" depthTest={isStreetView} />
          </mesh>
        ))}

      {/* Destination Marker */}
      {destinationPosition && (
        <group position={[destinationPosition.x, destinationPosition.y, destinationPosition.z]}>
          <mesh position={[0, 12, 0]} renderOrder={27}>
            <cylinderGeometry args={[0.38, 0.38, 24, 8]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.85} depthTest={false} />
          </mesh>
          <mesh position={[0, 25, 0]} renderOrder={29}>
            <octahedronGeometry args={[3.4, 0]} />
            <meshBasicMaterial color="#60a5fa" depthTest={false} />
          </mesh>
          <Billboard position={[0, 31, 0]}>
            <Text
              fontSize={5.5}
              fontWeight={700}
              letterSpacing={0.07}
              color="#f8fafc"
              outlineColor="#0b0f17"
              outlineWidth={0.95}
              anchorX="center"
              anchorY="bottom"
              renderOrder={35}
              material-depthTest={false}
            >
              {`DEST · ${destinationLabel.toUpperCase()}`}
            </Text>
          </Billboard>
        </group>
      )}
    </group>
  );
}
