import { CampusMap } from '../components/campus-map';

/**
 * Full-viewport IIT Madras 3D Campus Map page for Project Grand Slam.
 * Drop this page straight into your router (or render `<CampusMap />` directly).
 */
export function CampusMapPage() {
  return (
    <CampusMap
      modelUrl="/models/campus_exterior.glb"
      metadataUrl="/models/campus_metadata.json"
      title="IIT Madras · Project Grand Slam"
      initialViewMode="aerial"
      streetEyeHeight={2.2}
      className="h-screen w-screen"
    />
  );
}

export default CampusMapPage;
