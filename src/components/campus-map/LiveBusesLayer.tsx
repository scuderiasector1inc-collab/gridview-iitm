import { useRef } from 'react';
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BusStop, LiveVehicle, TransitFilter } from './transit';
import type { ViewMode } from './types';

interface LiveVehicleMarkerProps {
  vehicle: LiveVehicle;
  isSelected: boolean;
  viewMode: ViewMode;
  onSelect: (vehicle: LiveVehicle) => void;
}

/** Smooth shortest-angle lerp for vehicle heading rotation in radians. */
function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Single glowing 3D Bus or E-Cart marker that smoothly lerps position `(x, 1.2, z)`
 * and compass heading as live GPS updates arrive from `/api/buses`.
 */
function LiveVehicleMarker({
  vehicle,
  isSelected,
  viewMode,
  onSelect,
}: LiveVehicleMarkerProps) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const initializedRef = useRef(false);
  const targetPosRef = useRef(new THREE.Vector3(vehicle.x, vehicle.y, vehicle.z));

  targetPosRef.current.set(vehicle.x, vehicle.y, vehicle.z);
  // Compass heading (0° = North = -Z, 90° = East = +X) -> Three.js Y rotation
  const targetYaw = -(vehicle.heading * Math.PI) / 180;

  const isBus = vehicle.kind === 'BUS';
  const isMoving = vehicle.motionStatus === 'MOVING' || vehicle.speed >= 3;
  const accentColor = isBus ? '#f59e0b' : '#22d3ee';
  const glowColor = isBus ? '#fde68a' : '#a5f3fc';

  useFrame(({ clock }, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;

    const delta = Math.min(rawDelta, 0.05);
    if (!initializedRef.current) {
      group.position.copy(targetPosRef.current);
      group.rotation.y = targetYaw;
      initializedRef.current = true;
    } else {
      const alpha = 1 - Math.exp(-3.2 * delta);
      group.position.lerp(targetPosRef.current, alpha);
      group.rotation.y = lerpAngle(group.rotation.y, targetYaw, alpha);
    }

    if (ringRef.current) {
      const t = clock.getElapsedTime();
      const pulseSpeed = isMoving ? 1.4 : 0.45;
      const cycle = (t * pulseSpeed) % 1;
      const scale = (isSelected ? 1.1 : 0.85) + cycle * (isMoving ? 1.8 : 0.6);
      ringRef.current.scale.set(scale, scale, 1);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (isSelected ? 0.9 : isMoving ? 0.72 : 0.35) * (1 - cycle * 0.85);
    }
  });

  // Compact glowing silhouettes scaled cleanly so they pop in Aerial View and stay neat in Street View
  const bodyW = isBus ? 4.4 : 3.0;
  const bodyH = isBus ? 3.8 : 2.6;
  const bodyL = isBus ? 9.5 : 5.4;

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(vehicle);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Pulsing ground halo ring */}
      <mesh ref={ringRef} position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={18}>
        <ringGeometry args={[isBus ? 5.2 : 3.5, isBus ? 6.8 : 4.7, 24]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.65} depthTest={false} />
      </mesh>

      {/* Subtle directional headlight nose pointing -Z */}
      <mesh position={[0, bodyH * 0.55, -bodyL * 0.62]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[bodyW * 0.48, isBus ? 3.6 : 2.5, 4]} />
        <meshBasicMaterial color={glowColor} transparent opacity={isMoving ? 0.85 : 0.4} />
      </mesh>

      {/* Glowing vehicle body */}
      <mesh position={[0, bodyH * 0.5 + 0.4, 0]} castShadow>
        <boxGeometry args={[bodyW, bodyH, bodyL]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={isSelected ? 1.5 : isMoving ? 0.95 : 0.55}
          roughness={0.28}
          metalness={0.3}
        />
      </mesh>

      {/* Roof highlight strip */}
      <mesh position={[0, bodyH + 0.55, 0]}>
        <boxGeometry args={[bodyW * 0.72, 0.45, bodyL * 0.78]} />
        <meshBasicMaterial color={glowColor} />
      </mesh>

      {/* Crisp floating ID label (always shown for selected, buses in Aerial, or close Street View) */}
      {(isSelected || isBus || viewMode === 'street') && (
        <Billboard position={[0, bodyH + (isSelected ? 10 : 7.5), 0]}>
          <Text
            fontSize={isSelected ? 5.2 : isBus ? 4.2 : 3.2}
            fontWeight={800}
            letterSpacing={0.05}
            color={accentColor}
            outlineColor="#0f172a"
            outlineWidth={0.85}
            anchorX="center"
            anchorY="bottom"
            renderOrder={30}
            material-depthTest={false}
          >
            {isSelected
              ? `${vehicle.vehicleNo}${isMoving ? ` · ${Math.round(vehicle.speed)} km/h` : ''}`
              : isBus
                ? vehicle.vehicleNo.slice(-4)
                : vehicle.vehicleNo}
          </Text>
        </Billboard>
      )}
    </group>
  );
}

interface LiveBusesLayerProps {
  visible: boolean;
  showStops: boolean;
  filter: TransitFilter;
  vehicles: LiveVehicle[];
  stops: BusStop[];
  selectedVehicleNo: string | null;
  viewMode: ViewMode;
  onSelectVehicle: (vehicle: LiveVehicle) => void;
  onSelectStop: (stop: BusStop) => void;
}

/**
 * Renders live IIT Madras buses, e-carts, and optional bus stop beacons inside the 3D scene.
 */
export function LiveBusesLayer({
  visible,
  showStops,
  filter,
  vehicles,
  stops,
  selectedVehicleNo,
  viewMode,
  onSelectVehicle,
  onSelectStop,
}: LiveBusesLayerProps) {
  if (!visible) return null;

  const filteredVehicles =
    filter === 'all' ? vehicles : vehicles.filter((v) => v.kind === filter);

  return (
    <group name="campus_live_transit">
      {/* Real IIT Madras Bus Stop Beacons */}
      {showStops &&
        stops.map((stop) => (
          <group
            key={stop.id}
            position={[stop.x, stop.y + 0.8, stop.z]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStop(stop);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            <mesh position={[0, 4.5, 0]}>
              <cylinderGeometry args={[0.25, 0.25, 9, 6]} />
              <meshBasicMaterial color="#94a3b8" transparent opacity={0.65} />
            </mesh>
            <mesh position={[0, 9.6, 0]}>
              <octahedronGeometry args={[2.1, 0]} />
              <meshStandardMaterial
                color="#e2e8f0"
                emissive="#f59e0b"
                emissiveIntensity={0.45}
                roughness={0.3}
              />
            </mesh>
          </group>
        ))}

      {/* Live Glowing Buses & E-Carts */}
      {filteredVehicles.map((vehicle) => (
        <LiveVehicleMarker
          key={vehicle.vehicleNo}
          vehicle={vehicle}
          isSelected={vehicle.vehicleNo === selectedVehicleNo}
          viewMode={viewMode}
          onSelect={onSelectVehicle}
        />
      ))}
    </group>
  );
}
