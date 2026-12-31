import { useEffect, useMemo, useRef } from 'react';
import { Billboard, Line, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RouteResult } from './navigation';

interface RouteOverlayProps {
  startPosition: THREE.Vector3 | null;
  startLabel: string;
  destinationPosition: THREE.Vector3 | null;
  destinationLabel: string;
  route: RouteResult | null;
  groundY: number;
  isStreetView?: boolean;
}

const PULSE_COUNT = 6;

/**
 * Renders the 3D campus navigation overlay:
 * - Glowing route ribbon glued tightly along exact road vertices (`CatmullRomCurve3` disabled
 *   for overshoot — piecewise exact polyline tube matching the asphalt!)
 * - Subtle dashed building-to-road connectors so the main route stays 100% on road pavement
 * - Pulsing cyan Start ("YOU") beacon & emerald Destination pin
 */
export function RouteOverlay({
  startPosition,
  startLabel,
  destinationPosition,
  destinationLabel,
  route,
  groundY,
  isStreetView = false,
}: RouteOverlayProps) {
  const startRingRef = useRef<THREE.Mesh>(null);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);

  // Build EXACT piecewise-linear CurvePath from verified on-road vertices
  // (zero Catmull-Rom overshoot outside road bends or roundabouts!)
  const routeVisuals = useMemo(() => {
    if (!route || route.points.length < 2) return null;

    const curvePath = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < route.points.length - 1; i++) {
      const a = route.points[i];
      const b = route.points[i + 1];
      if (a.distanceToSquared(b) < 1e-4) continue;
      curvePath.add(new THREE.LineCurve3(a, b));
    }

    if (curvePath.curves.length === 0) return null;

    const totalSegs = Math.min(400, Math.max(curvePath.curves.length * 2, 48));
    const coreRadius = isStreetView ? 0.5 : 1.15;
    const glowRadius = isStreetView ? 1.0 : 2.2;

    const coreGeo = new THREE.TubeGeometry(curvePath, totalSegs, coreRadius, 8, false);
    const glowGeo = new THREE.TubeGeometry(curvePath, totalSegs, glowRadius, 8, false);

    return { curvePath, coreGeo, glowGeo };
  }, [route, isStreetView]);

  // Dispose geometries cleanly when route updates or clears
  useEffect(() => {
    return () => {
      routeVisuals?.coreGeo.dispose();
      routeVisuals?.glowGeo.dispose();
    };
  }, [routeVisuals]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    // Pulse start location ring
    if (startRingRef.current) {
      const cycle = (t * 0.85) % 1;
      const scale = 0.8 + cycle * 2.6;
      startRingRef.current.scale.set(scale, scale, 1);
      const mat = startRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.8 * (1 - cycle);
    }

    // Flow bright orbs along the exact on-road curve path
    if (routeVisuals) {
      const speed = Math.max(0.08, Math.min(0.26, 38 / Math.max(80, route?.distanceMeters ?? 200)));
      for (let i = 0; i < PULSE_COUNT; i++) {
        const mesh = pulseRefs.current[i];
        if (!mesh) continue;
        const u = (t * speed + i / PULSE_COUNT) % 1;
        routeVisuals.curvePath.getPointAt(u, mesh.position);
      }
    }
  });

  return (
    <group name="campus_navigation_overlay">
      {/* Subtle dashed building -> road entry connectors */}
      {route?.startConnector && (
        <Line
          points={route.startConnector}
          color="#38bdf8"
          lineWidth={2}
          dashed
          dashSize={3}
          gapSize={2}
          transparent
          opacity={0.75}
          depthTest={false}
          renderOrder={21}
        />
      )}
      {route?.endConnector && (
        <Line
          points={route.endConnector}
          color="#34d399"
          lineWidth={2}
          dashed
          dashSize={3}
          gapSize={2}
          transparent
          opacity={0.75}
          depthTest={false}
          renderOrder={21}
        />
      )}

      {/* Start / Present Location Beacon */}
      {startPosition && (
        <group position={[startPosition.x, groundY + 0.6, startPosition.z]}>
          <mesh ref={startRingRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={25}>
            <ringGeometry args={[3.2, 4.4, 32]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} depthTest={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={26}>
            <circleGeometry args={[3.0, 24]} />
            <meshBasicMaterial color="#0284c7" transparent opacity={0.95} depthTest={false} />
          </mesh>
          <mesh position={[0, 14, 0]} renderOrder={27}>
            <cylinderGeometry args={[0.45, 0.45, 28, 8]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} depthTest={false} />
          </mesh>
          <Billboard position={[0, 32, 0]}>
            <Text
              fontSize={6.2}
              fontWeight={800}
              letterSpacing={0.08}
              color="#38bdf8"
              outlineColor="#0f172a"
              outlineWidth={1.05}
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

      {/* Exact On-Road Glowing Navigation Tube (Emerald for Walk, Sky Blue for Cycle) */}
      {routeVisuals && (
        <>
          <mesh geometry={routeVisuals.glowGeo} renderOrder={22}>
            <meshBasicMaterial
              color={route?.travelMode === 'cycle' ? '#60a5fa' : '#38bdf8'}
              transparent
              opacity={0.28}
              depthTest={isStreetView}
            />
          </mesh>
          <mesh geometry={routeVisuals.coreGeo} renderOrder={23}>
            <meshBasicMaterial
              color={route?.travelMode === 'cycle' ? '#38bdf8' : '#34d399'}
              transparent
              opacity={0.96}
              depthTest={isStreetView}
            />
          </mesh>

          {/* Animated flow pulses guiding user direction */}
          {Array.from({ length: PULSE_COUNT }).map((_, i) => (
            <mesh
              key={i}
              ref={(el) => {
                pulseRefs.current[i] = el;
              }}
              renderOrder={28}
            >
              <sphereGeometry args={[isStreetView ? 0.85 : 2.15, 12, 12]} />
              <meshBasicMaterial color="#f0fdfa" depthTest={isStreetView} />
            </mesh>
          ))}
        </>
      )}

      {/* Destination Marker */}
      {destinationPosition && (
        <group position={[destinationPosition.x, destinationPosition.y, destinationPosition.z]}>
          <mesh position={[0, 14, 0]} renderOrder={27}>
            <cylinderGeometry args={[0.5, 0.5, 28, 8]} />
            <meshBasicMaterial color="#34d399" transparent opacity={0.9} depthTest={false} />
          </mesh>
          <mesh position={[0, 29, 0]} renderOrder={29}>
            <octahedronGeometry args={[4.0, 0]} />
            <meshBasicMaterial color="#10b981" depthTest={false} />
          </mesh>
          <Billboard position={[0, 36, 0]}>
            <Text
              fontSize={6.2}
              fontWeight={800}
              letterSpacing={0.08}
              color="#34d399"
              outlineColor="#0f172a"
              outlineWidth={1.05}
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
