import { useRef } from 'react';
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ExtraLandmark, ExtraLandmarkCategory } from '../../data/extraLandmarks';
import type { LabelMode, ViewMode } from './types';

function getCategoryAccent(category: ExtraLandmarkCategory): string {
  switch (category) {
    case 'Hostel':
      return '#38bdf8';
    case 'Food':
      return '#fb923c';
    case 'Facility':
      return '#a78bfa';
    case 'Academic':
      return '#fbbf24';
    case 'Gate':
      return '#34d399';
    case 'Sports':
      return '#f472b6';
    case 'Landmark':
    default:
      return '#e2e8f0';
  }
}

interface ExtraLandmarkPinProps {
  landmark: ExtraLandmark;
  viewMode: ViewMode;
  labelMode: LabelMode;
  isSelected: boolean;
  sceneRadius: number;
  onSelect: (landmark: ExtraLandmark) => void;
}

function ExtraLandmarkPin({
  landmark,
  viewMode,
  labelMode,
  isSelected,
  sceneRadius,
  onSelect,
}: ExtraLandmarkPinProps) {
  const scaleRef = useRef<THREE.Group>(null);
  const labelWrapRef = useRef<THREE.Group>(null);
  const posVec = useRef(new THREE.Vector3(landmark.x, landmark.y, landmark.z));
  const accent = getCategoryAccent(landmark.category);

  useFrame(({ camera }) => {
    const group = scaleRef.current;
    const labelWrap = labelWrapRef.current;
    if (!group || !labelWrap) return;

    const dist = camera.position.distanceTo(posVec.current);

    if (viewMode === 'street') {
      const maxStreetDist = Math.max(260, sceneRadius * 0.48);
      if (!isSelected && dist > maxStreetDist) {
        group.visible = false;
        return;
      }
      group.visible = true;
      const s = THREE.MathUtils.clamp(dist * 0.02, 0.55, 1.85);
      group.scale.setScalar(s * (isSelected ? 1.18 : 1));
      labelWrap.visible = labelMode !== 'off' || isSelected;
      return;
    }

    // Aerial View: fade/hide minor sub-labels cleanly when zoomed far out
    group.visible = true;
    const minS = Math.max(0.75, sceneRadius * 0.00115);
    const maxS = Math.max(3.2, sceneRadius * 0.0044);
    const baseScale = THREE.MathUtils.clamp(dist * 0.0064, minS, maxS);
    group.scale.setScalar(baseScale * (isSelected ? 1.22 : 1));

    const minorVisibleDist = Math.max(520, sceneRadius * 0.95);
    const showLabel =
      isSelected ||
      (labelMode === 'all') ||
      (labelMode === 'major' && (landmark.isMajor || dist < minorVisibleDist));

    labelWrap.visible = showLabel;
  });

  const baseFontSize = viewMode === 'street' ? 1.5 : 1.9;

  return (
    <Billboard position={[landmark.x, landmark.y, landmark.z]} follow>
      <group
        ref={scaleRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(landmark);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        {/* Crisp category pin icon so every added landmark is always clickable even if labels are off */}
        <mesh position={[0, -0.55, 0]} renderOrder={isSelected ? 26 : 16}>
          <circleGeometry args={[isSelected ? 0.8 : 0.52, 16]} />
          <meshBasicMaterial
            color={accent}
            depthTest={viewMode === 'street' && !isSelected}
          />
        </mesh>
        <mesh position={[0, -0.55, -0.02]} renderOrder={isSelected ? 25 : 15}>
          <ringGeometry args={[isSelected ? 0.85 : 0.55, isSelected ? 1.15 : 0.8, 16]} />
          <meshBasicMaterial
            color="#0f172a"
            depthTest={viewMode === 'street' && !isSelected}
          />
        </mesh>

        {/* Drop-map style bold uppercase label */}
        <group ref={labelWrapRef}>
          <Text
            fontSize={baseFontSize}
            fontWeight={800}
            letterSpacing={0.06}
            color={isSelected ? '#38bdf8' : '#f8fafc'}
            outlineColor="#0f172a"
            outlineWidth={baseFontSize * 0.16}
            outlineBlur={baseFontSize * 0.03}
            outlineOpacity={0.96}
            anchorX="center"
            anchorY="bottom"
            textAlign="center"
            maxWidth={26}
            lineHeight={1.06}
            renderOrder={isSelected ? 28 : 17}
            material-depthTest={viewMode === 'street' && !isSelected}
          >
            {landmark.shortLabel.toUpperCase()}
          </Text>
        </group>
      </group>
    </Billboard>
  );
}

interface ExtraLandmarksLayerProps {
  landmarks: ExtraLandmark[];
  iitLakePosition: THREE.Vector3 | null;
  viewMode: ViewMode;
  labelMode: LabelMode;
  selectedLandmarkId: string | null;
  sceneRadius: number;
  onSelectLandmark: (landmark: ExtraLandmark) => void;
}

/**
 * Renders all missing curated IIT Madras landmarks (`EXTRA_LANDMARKS`) using exact
 * Blender-origin GPS conversion at `y = 18`, plus the `IIT LAKE` drop-map label
 * anchored directly above the existing `IIT_Lake` GLB mesh's `THREE.Box3` top-center.
 */
export function ExtraLandmarksLayer({
  landmarks,
  iitLakePosition,
  viewMode,
  labelMode,
  selectedLandmarkId,
  sceneRadius,
  onSelectLandmark,
}: ExtraLandmarksLayerProps) {
  const lakeScaleRef = useRef<THREE.Group>(null);

  useFrame(({ camera }) => {
    if (!lakeScaleRef.current || !iitLakePosition) return;
    if (labelMode === 'off') {
      lakeScaleRef.current.visible = false;
      return;
    }
    lakeScaleRef.current.visible = true;
    const dist = camera.position.distanceTo(iitLakePosition);
    if (viewMode === 'street') {
      lakeScaleRef.current.scale.setScalar(THREE.MathUtils.clamp(dist * 0.018, 0.5, 1.8));
    } else {
      const minS = Math.max(0.85, sceneRadius * 0.0012);
      const maxS = Math.max(3.6, sceneRadius * 0.0048);
      lakeScaleRef.current.scale.setScalar(THREE.MathUtils.clamp(dist * 0.0068, minS, maxS));
    }
  });

  return (
    <group name="campus_extra_landmarks">
      {landmarks.map((lm) => (
        <ExtraLandmarkPin
          key={lm.id}
          landmark={lm}
          viewMode={viewMode}
          labelMode={labelMode}
          isSelected={selectedLandmarkId === lm.id}
          sceneRadius={sceneRadius}
          onSelect={onSelectLandmark}
        />
      ))}

      {/* IIT Lake label anchored directly above the real `IIT_Lake` GLB mesh Box3 top-center */}
      {iitLakePosition && (
        <Billboard position={[iitLakePosition.x, iitLakePosition.y + 18, iitLakePosition.z]} follow>
          <group ref={lakeScaleRef}>
            <Text
              fontSize={2.05}
              fontWeight={800}
              letterSpacing={0.09}
              color="#7dd3fc"
              outlineColor="#0f172a"
              outlineWidth={0.34}
              outlineOpacity={0.96}
              anchorX="center"
              anchorY="bottom"
              renderOrder={16}
              material-depthTest={false}
            >
              IIT LAKE
            </Text>
          </group>
        </Billboard>
      )}
    </group>
  );
}
