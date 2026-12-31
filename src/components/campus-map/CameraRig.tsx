import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { snapToNearestRoad, type RoadGraph } from './navigation';
import type { CameraGoal, SceneMetrics, ViewMode } from './types';

interface CameraRigProps {
  viewMode: ViewMode;
  metrics: SceneMetrics;
  cameraGoal: CameraGoal | null;
  streetEyeHeight: number;
  walkableMeshes: THREE.Mesh[];
  roadGraph: RoadGraph;
  onGoalComplete?: () => void;
}

const KEY_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]);

/**
 * Checks whether keyboard focus is inside a text input so WASD walking never
 * interferes with typing in the building search bar.
 */
function isTypingInField(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    (el as HTMLElement).isContentEditable
  );
}

/**
 * Dual-mode camera controller:
 * - Aerial View: Damped OrbitControls for sweeping overview, orbit, pan, and zoom.
 * - Street View: Eye-level (~2.2m) free-roam with drag-to-look, WASD/arrow-key walking,
 *   and smooth click-to-glide (preserving viewing direction).
 */
export function CameraRig({
  viewMode,
  metrics,
  cameraGoal,
  streetEyeHeight,
  walkableMeshes,
  roadGraph,
  onGoalComplete,
}: CameraRigProps) {
  const { camera, gl } = useThree();
  const orbitRef = useRef<OrbitControlsImpl>(null);

  // Active glide animation state
  const activeGoalRef = useRef<{
    token: number;
    position: THREE.Vector3;
    target: THREE.Vector3 | null;
    preserveDirection: boolean;
    speed: number;
  } | null>(null);

  // Street View look & movement state (zero React state updates per frame)
  const keysPressedRef = useRef<Set<string>>(new Set());
  const isDraggingLookRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));

  // Reusable scratch vectors to avoid GC pressure inside useFrame
  const forwardVec = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());
  const moveVec = useRef(new THREE.Vector3());
  const raycasterRef = useRef(new THREE.Raycaster());
  const rayOriginRef = useRef(new THREE.Vector3());
  const downDirRef = useRef(new THREE.Vector3(0, -1, 0));

  // Sync cameraGoal into activeGoalRef whenever a new transition token arrives
  useEffect(() => {
    if (!cameraGoal) return;
    activeGoalRef.current = {
      token: cameraGoal.token,
      position: cameraGoal.position.clone(),
      target: cameraGoal.target ? cameraGoal.target.clone() : null,
      preserveDirection: Boolean(cameraGoal.preserveDirection),
      speed: cameraGoal.speed ?? 4.8,
    };

    // If entering Street View toward a specific target, precompute orientation
    if (viewMode === 'street' && !cameraGoal.preserveDirection && cameraGoal.target) {
      const tempCam = new THREE.PerspectiveCamera();
      tempCam.position.copy(cameraGoal.position);
      tempCam.lookAt(cameraGoal.target);
      eulerRef.current.setFromQuaternion(tempCam.quaternion, 'YXZ');
    } else if (viewMode === 'street' && cameraGoal.preserveDirection) {
      eulerRef.current.setFromQuaternion(camera.quaternion, 'YXZ');
    }
  }, [cameraGoal, viewMode, camera]);

  // Initialize yaw/pitch whenever switching into Street View
  useEffect(() => {
    if (viewMode === 'street') {
      camera.rotation.order = 'YXZ';
      eulerRef.current.setFromQuaternion(camera.quaternion, 'YXZ');
      // Gently level pitch so user doesn't stare straight at the asphalt after aerial drop
      eulerRef.current.x = THREE.MathUtils.clamp(eulerRef.current.x, -0.35, 0.25);
    } else {
      keysPressedRef.current.clear();
      isDraggingLookRef.current = false;
    }
  }, [viewMode, camera]);

  // Cancel aerial focus animation as soon as the user manually drags/zooms OrbitControls
  useEffect(() => {
    const controls = orbitRef.current;
    if (!controls || viewMode !== 'aerial') return;

    const handleStart = () => {
      activeGoalRef.current = null;
    };

    controls.addEventListener('start', handleStart);
    return () => {
      controls.removeEventListener('start', handleStart);
    };
  }, [viewMode]);

  // Keyboard listeners for Street View WASD / Arrow walking
  useEffect(() => {
    if (viewMode !== 'street') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingInField()) return;
      if (KEY_CODES.has(e.code)) {
        keysPressedRef.current.add(e.code);
        // Any walking key overrides a pending click-to-glide
        if (activeGoalRef.current?.preserveDirection) {
          activeGoalRef.current = null;
        }
        if (e.code.startsWith('Arrow')) {
          e.preventDefault();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
    };

    const handleBlur = () => {
      keysPressedRef.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [viewMode]);

  // Drag-to-look listeners on the canvas DOM element in Street View
  useEffect(() => {
    if (viewMode !== 'street') return;

    const dom = gl.domElement;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      isDraggingLookRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingLookRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      const sensitivity = 0.0032;
      eulerRef.current.y -= dx * sensitivity;
      eulerRef.current.x = THREE.MathUtils.clamp(
        eulerRef.current.x - dy * sensitivity,
        -THREE.MathUtils.degToRad(72),
        THREE.MathUtils.degToRad(72)
      );

      // Update camera quaternion immediately while keeping any active ground glide alive
      camera.quaternion.setFromEuler(eulerRef.current);
    };

    const handlePointerUp = () => {
      isDraggingLookRef.current = false;
    };

    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [viewMode, gl.domElement, camera]);

  // Raycast downward to maintain eye height over terrain/roads in Street View
  const sampleGroundHeight = (x: number, z: number, fallbackY: number): number => {
    if (walkableMeshes.length === 0) return fallbackY;
    const raycaster = raycasterRef.current;
    rayOriginRef.current.set(x, metrics.box.max.y + 50, z);
    raycaster.set(rayOriginRef.current, downDirRef.current);
    raycaster.near = 0;
    raycaster.far = metrics.size.y + 150;
    const hits = raycaster.intersectObjects(walkableMeshes, false);
    if (hits.length > 0) {
      return hits[0].point.y;
    }
    return fallbackY;
  };

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const goal = activeGoalRef.current;

    if (viewMode === 'aerial') {
      const controls = orbitRef.current;
      if (goal && controls) {
        const lerpAlpha = 1 - Math.exp(-goal.speed * delta);
        camera.position.lerp(goal.position, lerpAlpha);
        if (goal.target) {
          controls.target.lerp(goal.target, lerpAlpha);
        }
        controls.update();

        const posClose = camera.position.distanceTo(goal.position) < 0.75;
        const targetClose =
          !goal.target || controls.target.distanceTo(goal.target) < 0.5;
        if (posClose && targetClose) {
          camera.position.copy(goal.position);
          if (goal.target) controls.target.copy(goal.target);
          controls.update();
          activeGoalRef.current = null;
          onGoalComplete?.();
        }
      }
      return;
    }

    // Street View: apply smooth click-to-glide or building focus
    if (goal) {
      const lerpAlpha = 1 - Math.exp(-goal.speed * delta);
      camera.position.lerp(goal.position, lerpAlpha);

      if (!goal.preserveDirection && goal.target) {
        const targetQuat = new THREE.Quaternion();
        const tempMat = new THREE.Matrix4().lookAt(
          camera.position,
          goal.target,
          camera.up
        );
        targetQuat.setFromRotationMatrix(tempMat);
        camera.quaternion.slerp(targetQuat, lerpAlpha);
        eulerRef.current.setFromQuaternion(camera.quaternion, 'YXZ');
      } else {
        camera.quaternion.setFromEuler(eulerRef.current);
      }

      if (camera.position.distanceTo(goal.position) < 0.2) {
        camera.position.copy(goal.position);
        activeGoalRef.current = null;
        onGoalComplete?.();
      }
    } else {
      camera.quaternion.setFromEuler(eulerRef.current);
    }

    // Street View: WASD / Arrow-key walking relative to camera yaw
    const keys = keysPressedRef.current;
    const moveForward =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const moveRight =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

    if (moveForward !== 0 || moveRight !== 0) {
      const isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const baseSpeed = isSprinting ? 26 : 11; // meters per second

      forwardVec.current.set(0, 0, -1).applyEuler(eulerRef.current);
      forwardVec.current.y = 0;
      if (forwardVec.current.lengthSq() > 0.0001) {
        forwardVec.current.normalize();
      }

      rightVec.current
        .crossVectors(forwardVec.current, THREE.Object3D.DEFAULT_UP)
        .normalize();

      moveVec.current
        .set(0, 0, 0)
        .addScaledVector(forwardVec.current, moveForward)
        .addScaledVector(rightVec.current, moveRight);

      if (moveVec.current.lengthSq() > 0.0001) {
        moveVec.current.normalize().multiplyScalar(baseSpeed * delta);
        const curX = camera.position.x;
        const curZ = camera.position.z;
        const candX = THREE.MathUtils.clamp(
          curX + moveVec.current.x,
          metrics.box.min.x - 10,
          metrics.box.max.x + 10
        );
        const candZ = THREE.MathUtils.clamp(
          curZ + moveVec.current.z,
          metrics.box.min.z - 10,
          metrics.box.max.z + 10
        );

        let nextX = curX;
        let nextZ = curZ;

        // STRICT ON-ROAD MOVEMENT: Street View only moves along actual `Mat_Road` pavement!
        if (roadGraph.nodes.length > 0) {
          const tol = 2.0;
          if (roadGraph.isPointOnRoad(candX, candZ, tol)) {
            nextX = candX;
            nextZ = candZ;
          } else if (roadGraph.isPointOnRoad(candX, curZ, tol)) {
            // Slide cleanly along X road edge
            nextX = candX;
            nextZ = curZ;
          } else if (roadGraph.isPointOnRoad(curX, candZ, tol)) {
            // Slide cleanly along Z road edge
            nextX = curX;
            nextZ = candZ;
          } else if (!roadGraph.isPointOnRoad(curX, curZ, tol)) {
            // If user somehow drifted off road (e.g. resizing/transition), gently pull back onto road
            const snap = snapToNearestRoad(roadGraph, candX, candZ);
            if (snap) {
              nextX = THREE.MathUtils.lerp(curX, snap.position.x, 0.25);
              nextZ = THREE.MathUtils.lerp(curZ, snap.position.z, 0.25);
            }
          }
        } else {
          nextX = candX;
          nextZ = candZ;
        }

        const groundY =
          roadGraph.nodes.length > 0
            ? roadGraph.roadY
            : sampleGroundHeight(nextX, nextZ, metrics.groundY);
        camera.position.x = nextX;
        camera.position.z = nextZ;
        camera.position.y = THREE.MathUtils.lerp(
          camera.position.y,
          groundY + streetEyeHeight,
          1 - Math.exp(-10 * delta)
        );
      }
    }
  });

  if (viewMode === 'street') {
    return null;
  }

  return (
    <OrbitControls
      ref={orbitRef}
      makeDefault
      enableDamping
      dampingFactor={0.075}
      enablePan
      enableZoom
      enableRotate
      screenSpacePanning={false}
      minDistance={Math.max(18, metrics.radius * 0.05)}
      maxDistance={Math.max(400, metrics.radius * 2.8)}
      minPolarAngle={0.08}
      maxPolarAngle={Math.PI * 0.475}
    />
  );
}
