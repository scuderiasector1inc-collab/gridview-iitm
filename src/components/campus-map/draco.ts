import { useGLTF } from '@react-three/drei';

/**
 * Default asset paths for Project Grand Slam's IIT Madras campus model.
 */
export const DEFAULT_MODEL_URL = '/models/campus_exterior.glb';
export const DEFAULT_METADATA_URL = '/models/campus_metadata.json';

/**
 * Versioned Google Draco decoder CDN matching Three.js r172+.
 *
 * To run 100% offline / self-hosted, copy:
 *   `node_modules/three/examples/jsm/libs/draco/gltf/*`
 * into `public/draco/` and pass `dracoDecoderPath="/draco/"` to `<CampusMap />`.
 */
export const DEFAULT_DRACO_DECODER_PATH =
  'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

/**
 * Optionally preload the Draco-compressed campus GLB ahead of mounting the page.
 */
export function preloadCampusModel(
  modelUrl: string = DEFAULT_MODEL_URL,
  dracoDecoderPath: string = DEFAULT_DRACO_DECODER_PATH
): void {
  useGLTF.preload(modelUrl, dracoDecoderPath);
}
