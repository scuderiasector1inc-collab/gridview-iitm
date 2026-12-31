import { useMemo, useRef } from 'react';
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LabelMode, ResolvedBuilding, ViewMode } from './types';

interface BuildingLabelsProps {
  buildings: ResolvedBuilding[];
  viewMode: ViewMode;
  labelMode: LabelMode;
  selectedBuildingId: string | null;
  hoveredBuildingId: string | null;
  sceneRadius: number;
  onSelect: (building: ResolvedBuilding) => void;
  onHoverChange: (buildingId: string | null) => void;
}

const MAX_AERIAL_LABELS_MAJOR = 42;
const MAX_AERIAL_LABELS_ALL = 160;

/**
 * Renders crisp drop-map style floating 3D labels above building bounding boxes.
 *
 * Includes smart screen-space/distance decluttering so dense campuses like IIT Madras
 * stay clean at overview zoom while smoothly revealing nearby landmarks as you zoom in.
 * Supports `'off'`, `'major'` (curated landmarks), and `'all'` modes.
 */
export function BuildingLabels({
  buildings,
  viewMode,
  labelMode,
  selectedBuildingId,
  hoveredBuildingId,
  sceneRadius,
  onSelect,
  onHoverChange,
}: BuildingLabelsProps) {
  const groupRefs = useRef<Map<string, THREE.Group>>(new Map());
  const scaleRefs = useRef<Map<string, THREE.Group>>(new Map());
  const projVec = useRef(new THREE.Vector3());

  // Filter candidate buildings based on active label mode
  const candidates = useMemo(() => {
    if (labelMode === 'off') return [];
    const base =
      labelMode === 'major'
        ? buildings.filter(
            (b) => b.isMajor || b.id === selectedBuildingId || b.id === hoveredBuildingId
          )
        : buildings;

    const cap =
      viewMode === 'aerial'
        ? labelMode === 'major'
          ? MAX_AERIAL_LABELS_MAJOR
          : MAX_AERIAL_LABELS_ALL
        : 120;

    return base.slice(0, cap);
  }, [buildings, labelMode, viewMode, selectedBuildingId, hoveredBuildingId]);

  // Run lightweight priority-based screen-space collision culling inside useFrame
  useFrame(({ camera, size }) => {
    if (candidates.length === 0) return;

    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    const width = Math.max(1, size.width);
    const height = Math.max(1, size.height);
    const maxStreetDist = Math.max(240, sceneRadius * 0.45);

    // Ensure selected & hovered buildings always win screen-space collision checks
    const ordered = [...candidates].sort((a, b) => {
      if (a.id === selectedBuildingId) return -1;
      if (b.id === selectedBuildingId) return 1;
      if (a.id === hoveredBuildingId) return -1;
      if (b.id === hoveredBuildingId) return 1;
      return b.labelPriority - a.labelPriority;
    });

    for (const b of ordered) {
      const outer = groupRefs.current.get(b.id);
      const inner = scaleRefs.current.get(b.id);
      if (!outer || !inner) continue;

      const isPinned = b.id === selectedBuildingId || b.id === hoveredBuildingId;
      const dist = camera.position.distanceTo(b.labelPosition);

      // Distance culling in Street View
      if (viewMode === 'street' && !isPinned && dist > maxStreetDist) {
        outer.visible = false;
        continue;
      }

      // Project into normalized device coords for screen-space overlap prevention
      projVec.current.copy(b.labelPosition).project(camera);
      if (projVec.current.z < -1 || projVec.current.z > 1) {
        outer.visible = false;
        continue;
      }

      const sx = (projVec.current.x * 0.5 + 0.5) * width;
      const sy = (-projVec.current.y * 0.5 + 0.5) * height;

      // Skip off-screen labels (with small padding margin)
      if (!isPinned && (sx < -60 || sx > width + 60 || sy < -30 || sy > height + 30)) {
        outer.visible = false;
        continue;
      }

      // Estimate label pixel box to prevent dense text piling up
      const shortLen = Math.min(20, b.name.length);
      const estW = (labelMode === 'all' ? 5.6 : 6.4) * shortLen + 14;
      const estH = 22;

      if (!isPinned && labelMode !== 'all') {
        const overlaps = placed.some(
          (p) =>
            Math.abs(sx - p.x) < (estW + p.w) * 0.44 &&
            Math.abs(sy - p.y) < (estH + p.h) * 0.52
        );
        if (overlaps) {
          outer.visible = false;
          continue;
        }
      }

      placed.push({ x: sx, y: sy, w: estW, h: estH });
      outer.visible = true;

      if (viewMode === 'street') {
        const streetScale = THREE.MathUtils.clamp(dist * 0.019, 0.52, 1.75);
        inner.scale.setScalar(streetScale * (isPinned ? 1.15 : 1));
      } else {
        const minAerialScale = Math.max(0.75, sceneRadius * 0.0011);
        const maxAerialScale = Math.max(3.1, sceneRadius * 0.0044);
        const baseScale = THREE.MathUtils.clamp(
          dist * 0.0062,
          minAerialScale,
          maxAerialScale
        );
        inner.scale.setScalar(baseScale * (isPinned ? 1.2 : 1));
      }
    }
  });

  if (labelMode === 'off' || candidates.length === 0) return null;

  return (
    <group name="campus_floating_labels">
      {candidates.map((building) => {
        const isSelected = building.id === selectedBuildingId;
        const isHovered = building.id === hoveredBuildingId;
        const baseFontSize = viewMode === 'street' ? 1.5 : 1.85;
        const textColor = isSelected ? '#38bdf8' : isHovered ? '#e0f2fe' : '#f8fafc';
        const yOffset = isSelected ? 3 : isHovered ? 1.5 : 0;

        // Shorten ultra-long department names subtly for cleaner drop-map reading
        const rawUpper = building.name.toUpperCase();
        const displayLabel =
          rawUpper.length > 26
            ? rawUpper
                .replace('DEPARTMENT OF ', 'DEPT. ')
                .replace('STUDENTS ACTIVITY CENTRE ', '')
                .replace('NEW ACADEMIC COMPLEX ', 'NAC-')
                .trim()
            : rawUpper;

        return (
          <group
            key={building.id}
            ref={(el) => {
              if (el) groupRefs.current.set(building.id, el);
              else groupRefs.current.delete(building.id);
            }}
          >
            <Billboard
              position={[
                building.labelPosition.x,
                building.labelPosition.y + yOffset,
                building.labelPosition.z,
              ]}
              follow
            >
              <group
                ref={(el) => {
                  if (el) scaleRefs.current.set(building.id, el);
                  else scaleRefs.current.delete(building.id);
                }}
              >
                <Text
                  fontSize={baseFontSize}
                  fontWeight={800}
                  letterSpacing={0.06}
                  color={textColor}
                  outlineColor="#0f172a"
                  outlineWidth={baseFontSize * 0.16}
                  outlineBlur={baseFontSize * 0.03}
                  outlineOpacity={0.96}
                  anchorX="center"
                  anchorY="bottom"
                  textAlign="center"
                  maxWidth={26}
                  lineHeight={1.06}
                  renderOrder={isSelected ? 24 : 12}
                  material-depthTest={viewMode === 'street' && !isSelected}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(building);
                  }}
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    document.body.style.cursor = 'pointer';
                    onHoverChange(building.id);
                  }}
                  onPointerOut={(e) => {
                    e.stopPropagation();
                    document.body.style.cursor = 'auto';
                    onHoverChange(null);
                  }}
                >
                  {displayLabel}
                </Text>

                <mesh
                  position={[0, -0.55, 0]}
                  renderOrder={isSelected ? 23 : 11}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(building);
                  }}
                >
                  <circleGeometry args={[isSelected ? 0.55 : 0.34, 16]} />
                  <meshBasicMaterial
                    color={isSelected ? '#38bdf8' : '#f8fafc'}
                    transparent
                    opacity={isSelected ? 0.95 : 0.8}
                    depthTest={viewMode === 'street' && !isSelected}
                  />
                </mesh>
              </group>
            </Billboard>
          </group>
        );
      })}
    </group>
  );
}
