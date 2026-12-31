import { useRef } from 'react';
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { OfficialTransitStop } from '../../data/extraLandmarks';
import type { LiveVehicle, TransitFilter } from './transit';
import type { LabelMode, ViewMode } from './types';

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
      <mesh ref={ringRef} position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={18}>
        <ringGeometry args={[isBus ? 5.2 : 3.5, isBus ? 6.8 : 4.7, 24]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.65} depthTest={false} />
      </mesh>

      <mesh position={[0, bodyH * 0.55, -bodyL * 0.62]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[bodyW * 0.48, isBus ? 3.6 : 2.5, 4]} />
        <meshBasicMaterial color={glowColor} transparent opacity={isMoving ? 0.85 : 0.4} />
      </mesh>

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

      <mesh position={[0, bodyH + 0.55, 0]}>
        <boxGeometry args={[bodyW * 0.72, 0.45, bodyL * 0.78]} />
        <meshBasicMaterial color={glowColor} />
      </mesh>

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

interface StopPinMarkerProps {
  stop: OfficialTransitStop;
  isSelected: boolean;
  viewMode: ViewMode;
  labelMode: LabelMode;
  onSelect: (stop: OfficialTransitStop) => void;
}

/**
 * Color-coded official Moving Mountains Bus / E-Cart stop marker placed at `y = 4`:
 * - Amber (`#f59e0b`): Bus-only stop
 * - Cyan (`#06b6d4`): E-Cart stand (RP Stand, ED Stand)
 * - Emerald-Amber (`#10b981` core + `#f59e0b` ring): Served by both Buses & E-Carts
 */
function StopPinMarker({
  stop,
  isSelected,
  viewMode,
  labelMode,
  onSelect,
}: StopPinMarkerProps) {
  const pinGroupRef = useRef<THREE.Group>(null);
  const labelGroupRef = useRef<THREE.Group>(null);
  const posRef = useRef(new THREE.Vector3(stop.x, stop.y, stop.z));

  const coreColor =
    stop.stopType === 'cart'
      ? '#06b6d4'
      : stop.stopType === 'both'
        ? '#10b981'
        : '#f59e0b';
  const ringColor = stop.stopType === 'cart' ? '#67e8f9' : '#fbbf24';

  useFrame(({ camera }) => {
    const pin = pinGroupRef.current;
    const grp = labelGroupRef.current;
    const dist = camera.position.distanceTo(posRef.current);

    if (pin) {
      if (viewMode === 'street') {
        // Hide pin if camera is practically inside it; otherwise render compact street-scale marker
        pin.visible = dist > 7;
        pin.scale.setScalar(0.38);
      } else {
        pin.visible = true;
        pin.scale.setScalar(1);
      }
    }

    if (!grp) return;
    if (isSelected && !(viewMode === 'street' && dist < 8)) {
      grp.visible = true;
      return;
    }
    // Keep Aerial View clean by showing stop names only when zoomed closer (or selected)
    const maxDist = viewMode === 'street' ? 140 : 280;
    grp.visible = labelMode !== 'off' && dist < maxDist && !(viewMode === 'street' && dist < 8);
  });

  return (
    <group
      ref={pinGroupRef}
      position={[stop.x, 0, stop.z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(stop);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Ground pole from road surface to y = 4 */}
      <mesh position={[0, 2, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 4, 8]} />
        <meshBasicMaterial color="#cbd5e1" transparent opacity={0.75} />
      </mesh>

      {/* Color-coded stop badge at y = 4 */}
      <group position={[0, stop.y, 0]}>
        <mesh renderOrder={isSelected ? 27 : 19}>
          <octahedronGeometry args={[isSelected ? 3.8 : 2.5, 0]} />
          <meshStandardMaterial
            color={coreColor}
            emissive={coreColor}
            emissiveIntensity={isSelected ? 1.4 : 0.75}
            roughness={0.25}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={18}>
          <ringGeometry args={[isSelected ? 4.4 : 3.0, isSelected ? 5.8 : 4.0, 20]} />
          <meshBasicMaterial
            color={ringColor}
            transparent
            opacity={isSelected ? 0.95 : 0.7}
            depthTest={false}
          />
        </mesh>

        {/* Stop label shown on selection or closer zoom */}
        <group ref={labelGroupRef}>
          <Billboard position={[0, isSelected ? 7.5 : 5.5, 0]}>
            <Text
              fontSize={isSelected ? 4.4 : 3.0}
              fontWeight={700}
              letterSpacing={0.04}
              color={isSelected ? '#fde68a' : '#f1f5f9'}
              outlineColor="#0f172a"
              outlineWidth={0.62}
              anchorX="center"
              anchorY="bottom"
              renderOrder={28}
              material-depthTest={false}
            >
              {stop.stopType === 'cart'
                ? `${stop.shortName.toUpperCase()} (EV)`
                : stop.shortName.toUpperCase()}
            </Text>
          </Billboard>
        </group>
      </group>
    </group>
  );
}

interface LiveBusesLayerProps {
  visible: boolean;
  showStops: boolean;
  filter: TransitFilter;
  vehicles: LiveVehicle[];
  officialStops: OfficialTransitStop[];
  selectedVehicleNo: string | null;
  selectedStopId: number | null;
  viewMode: ViewMode;
  labelMode: LabelMode;
  onSelectVehicle: (vehicle: LiveVehicle) => void;
  onSelectOfficialStop: (stop: OfficialTransitStop) => void;
}

/**
 * Renders live IIT Madras buses & e-carts plus all 28 official color-coded
 * Moving Mountains bus/E-cart stops inside the 3D scene.
 */
export function LiveBusesLayer({
  visible,
  showStops,
  filter,
  vehicles,
  officialStops,
  selectedVehicleNo,
  selectedStopId,
  viewMode,
  labelMode,
  onSelectVehicle,
  onSelectOfficialStop,
}: LiveBusesLayerProps) {
  const filteredVehicles =
    filter === 'all' ? vehicles : vehicles.filter((v) => v.kind === filter);

  const filteredStops = showStops
    ? officialStops.filter((s) => {
        if (filter === 'BUS') return s.stopType === 'bus' || s.stopType === 'both';
        if (filter === 'EV') return s.stopType === 'cart' || s.stopType === 'both';
        return true;
      })
    : [];

  return (
    <group name="campus_live_transit">
      {filteredStops.map((stop) => (
        <StopPinMarker
          key={stop.id}
          stop={stop}
          isSelected={stop.id === selectedStopId}
          viewMode={viewMode}
          labelMode={labelMode}
          onSelect={onSelectOfficialStop}
        />
      ))}

      {visible &&
        filteredVehicles.map((vehicle) => (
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
