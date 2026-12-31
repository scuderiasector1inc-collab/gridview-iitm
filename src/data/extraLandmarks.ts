/**
 * Curated missing IIT Madras landmarks & official Moving Mountains bus/E-cart stops.
 *
 * Every coordinate below comes directly from verified sources (zero invented coords):
 * - Landmarks: `https://traveliitmapi.mydigipin.in/api/campus/search` (OSM / IITM campus collection)
 * - Stops: Extracted directly from `https://mm.themint.space/static/js/main.6b300677.js`
 *
 * Converted to `/models/campus_exterior.glb` local 3D coordinates using the exact Blender origin:
 * - ORIGIN_LAT = 12.9905, ORIGIN_LON = 80.2345
 * - x = (lon - 80.2345) * 111320 * Math.cos(12.9905 * Math.PI / 180)
 * - z = -((lat - 12.9905) * 110540)
 * - y = 18 (landmark labels) | y = 4 (bus / E-cart stops)
 */

export const BLENDER_ORIGIN_LAT = 12.9905;
export const BLENDER_ORIGIN_LON = 80.2345;

export function gpsToBlender3D(
  lat: number,
  lon: number,
  y: number
): { x: number; y: number; z: number } {
  return {
    x: (lon - BLENDER_ORIGIN_LON) * 111320 * Math.cos((BLENDER_ORIGIN_LAT * Math.PI) / 180),
    y,
    z: -((lat - BLENDER_ORIGIN_LAT) * 110540),
  };
}

export type ExtraLandmarkCategory =
  | 'Hostel'
  | 'Food'
  | 'Facility'
  | 'Landmark'
  | 'Academic'
  | 'Gate'
  | 'Sports';

export interface ExtraLandmark {
  id: string;
  name: string;
  shortLabel: string;
  category: ExtraLandmarkCategory;
  description: string;
  lat: number;
  lon: number;
  /** Whether to show at full overview zoom (true) or fade in as camera zooms closer (false) */
  isMajor: boolean;
  source: string;
  x: number;
  y: number;
  z: number;
}

export type OfficialStopType = 'bus' | 'cart' | 'both';

export interface OfficialTransitStop {
  id: number;
  name: string;
  shortName: string;
  lat: number;
  lon: number;
  stopType: OfficialStopType;
  routes: string[];
  x: number;
  y: number;
  z: number;
}

const RAW_EXTRA_LANDMARKS: Array<Omit<ExtraLandmark, 'x' | 'y' | 'z'>> = [
  {
    id: 'extra:swarnamukhi',
    name: 'Swarnamukhi Hostel',
    shortLabel: 'Swarnamukhi',
    category: 'Hostel',
    description: 'Student hostel missing from campus_exterior.glb extrusion.',
    lat: 12.991658,
    lon: 80.234955,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:sfc',
    name: 'Students Facility Centre (SFC)',
    shortLabel: 'SFC / NSFC',
    category: 'Facility',
    description: 'Students Facility Centre (opposite Sharavathi Hostel area).',
    lat: 12.990069,
    lon: 80.234044,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:oat',
    name: 'Open Air Theatre (OAT)',
    shortLabel: 'OAT',
    category: 'Landmark',
    description: 'Iconic open-air amphitheatre near SAC and Gajendra Circle.',
    lat: 12.98926,
    lon: 80.23303,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:gajendra-circle',
    name: 'Gajendra Circle',
    shortLabel: 'Gajendra Circle',
    category: 'Landmark',
    description: 'Central campus landmark roundabout connecting academic & hostel zones.',
    lat: 12.991533,
    lon: 80.233564,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:zaitoon',
    name: 'Zaitoon',
    shortLabel: 'Zaitoon',
    category: 'Food',
    description: 'Popular late-night campus restaurant near the hostel zone.',
    lat: 12.985322,
    lon: 80.236251,
    isMajor: false,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:gurunath',
    name: 'Gurunath / GSFC',
    shortLabel: 'Gurunath',
    category: 'Food',
    description: 'Campus department store & food spot in the hostel zone.',
    lat: 12.98647,
    lon: 80.23559,
    isMajor: false,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:main-gate',
    name: 'Main Gate',
    shortLabel: 'Main Gate',
    category: 'Gate',
    description: 'Primary northern entrance to IIT Madras on Sardar Patel Road.',
    lat: 13.006079,
    lon: 80.24193,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:taramani-gate',
    name: 'Taramani Gate',
    shortLabel: 'Taramani Gate',
    category: 'Gate',
    description: 'Southern campus gate near the hostel zone & Research Park road.',
    lat: 12.984928,
    lon: 80.238661,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:velachery-gate',
    name: 'Velachery Gate',
    shortLabel: 'Velachery Gate',
    category: 'Gate',
    description: 'Western entrance to IIT Madras near Engineering Design & NAC.',
    lat: 12.987864,
    lon: 80.223206,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:manohar-watsa-stadium',
    name: 'Manohar Watsa Stadium',
    shortLabel: 'Watsa Stadium',
    category: 'Sports',
    description: 'Main athletic stadium on Delhi Avenue.',
    lat: 12.993154,
    lon: 80.235832,
    isMajor: true,
    source: 'IITM Campus Collection (#155)',
  },
  {
    id: 'extra:cricket-ground',
    name: 'Cricket Ground',
    shortLabel: 'Cricket Ground',
    category: 'Sports',
    description: 'Campus cricket ground near the western academic zone.',
    lat: 12.989068,
    lon: 80.226198,
    isMajor: false,
    source: 'IITM Campus Directory',
  },
  {
    id: 'extra:gymkhana',
    name: 'Gymkhana',
    shortLabel: 'Gymkhana',
    category: 'Sports',
    description: 'Student sports & recreation hub near the hostel zone.',
    lat: 12.98708,
    lon: 80.232635,
    isMajor: true,
    source: 'IITM Campus Directory',
  },
];

export const EXTRA_LANDMARKS: ExtraLandmark[] = RAW_EXTRA_LANDMARKS.map((item) => ({
  ...item,
  ...gpsToBlender3D(item.lat, item.lon, 18),
}));

/**
 * All 28 official Moving Mountains stops extracted directly from
 * `https://mm.themint.space/static/js/main.6b300677.js` (`HOSTEL_MAIN`, `MAIN_HOSTEL`, `RP_ED`, `ED_RP`).
 */
const BUS_ROUTE_STOP_IDS = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
]);
const CART_ROUTE_STOP_IDS = new Set([2, 3, 4, 5, 6, 7, 19, 20, 21, 22, 23, 28, 29]);

const ROUTE_STOP_MEMBERSHIP: Array<{ label: string; stopIds: Set<number> }> = [
  {
    label: 'Hostel → Main Gate (Bus)',
    stopIds: new Set([26, 24, 22, 20, 6, 5, 3, 1, 2, 4, 7, 8, 10, 12, 14, 16, 18]),
  },
  {
    label: 'Main Gate → Hostel (Bus)',
    stopIds: new Set([18, 17, 15, 13, 11, 9, 6, 5, 3, 1, 2, 4, 7, 19, 21, 23, 25, 26]),
  },
  {
    label: 'Research Park → ED (E-Cart)',
    stopIds: new Set([28, 22, 21, 20, 6, 5, 3, 29]),
  },
  {
    label: 'ED → Research Park (E-Cart)',
    stopIds: new Set([29, 2, 4, 7, 19, 21, 23, 28]),
  },
];

const RAW_MOVING_MOUNTAINS_STOPS: Array<{
  id: number;
  name: string;
  shortName: string;
  lat: number;
  lon: number;
}> = [
  { id: 1, name: 'Velachery Gate IIT Campus Stop', shortName: 'Velachery Gate', lat: 12.988763557585395, lon: 80.22367960515129 },
  { id: 2, name: 'NAC2 Stop Towards GC', shortName: 'NAC2', lat: 12.990236, lon: 80.227548 },
  { id: 3, name: 'NAC2 Towards Velachery Stop', shortName: 'NAC2', lat: 12.9898636, lon: 80.2271109 },
  { id: 4, name: 'CRC Towards GC Stop', shortName: 'CRC', lat: 12.99089, lon: 80.230274 },
  { id: 5, name: 'CRC Towards Velachery Stop', shortName: 'CRC', lat: 12.9907968, lon: 80.2301666 },
  { id: 6, name: 'HSB Stop Towards Velachery Stop', shortName: 'HSB', lat: 12.9907678, lon: 80.2316895 },
  { id: 7, name: 'HSB Stop Towards GC', shortName: 'HSB', lat: 12.991037, lon: 80.232065 },
  { id: 8, name: 'KV Stop Towards Main Gate', shortName: 'KV', lat: 12.991868573807471, lon: 80.23367454352295 },
  { id: 9, name: 'KV Stop Towards GC', shortName: 'KV', lat: 12.99191, lon: 80.233785 },
  { id: 10, name: 'Post Office Stop Towards Main Gate', shortName: 'Post Office', lat: 12.9938868, lon: 80.2342876 },
  { id: 11, name: 'Post Office Stop Towards GC', shortName: 'Post Office', lat: 12.9939334, lon: 80.2345935 },
  { id: 12, name: 'E1 Stop Towards Main Gate', shortName: 'E1', lat: 12.9960173, lon: 80.2359173 },
  { id: 13, name: 'E1 Stop Towards GC', shortName: 'E1', lat: 12.996117, lon: 80.236184 },
  { id: 14, name: 'Vana Vani Stop Towards Main Gate', shortName: 'Vana Vani', lat: 12.998704, lon: 80.2391799 },
  { id: 15, name: 'Vana Vani Stop Towards GC', shortName: 'Vana Vani', lat: 12.999084, lon: 80.23938 },
  { id: 16, name: 'D1 Stop Towards Main Gate', shortName: 'D1', lat: 13.002546, lon: 80.240091 },
  { id: 17, name: 'D1 Stop Towards GC', shortName: 'D1', lat: 13.002679, lon: 80.240219 },
  { id: 18, name: 'Main Gate', shortName: 'Main Gate', lat: 13.00612964850378, lon: 80.24191299117685 },
  { id: 19, name: 'GC Stop Towards Hostel', shortName: 'Gajendra Circle', lat: 12.991342, lon: 80.233637 },
  { id: 20, name: 'Library Stop', shortName: 'Central Library', lat: 12.9907517, lon: 80.2334554 },
  { id: 21, name: 'OAT Stop Towards Hostel', shortName: 'OAT', lat: 12.989257, lon: 80.233031 },
  { id: 22, name: 'Gymkhana Stop Towards GC', shortName: 'Gymkhana', lat: 12.9866372, lon: 80.2332951 },
  { id: 23, name: 'Gymkhana Stop Towards Hostel', shortName: 'Gymkhana', lat: 12.986615, lon: 80.233366 },
  { id: 24, name: 'Narmada Stop Towards GC', shortName: 'Narmada', lat: 12.9862759, lon: 80.2350107 },
  { id: 25, name: 'Narmada Stop Towards Hostel', shortName: 'Narmada', lat: 12.986546, lon: 80.235301 },
  { id: 26, name: 'Jamuna and Ganga Stand', shortName: 'Jamuna & Ganga', lat: 12.986566332825637, lon: 80.23855704439099 },
  { id: 28, name: 'RP Stand', shortName: 'Research Park', lat: 12.990088, lon: 80.241799 },
  { id: 29, name: 'ED Stand', shortName: 'Engineering Design', lat: 12.989874633072303, lon: 80.22646042038593 },
];

export const MOVING_MOUNTAINS_STOPS: OfficialTransitStop[] = RAW_MOVING_MOUNTAINS_STOPS.map(
  (stop) => {
    const hasBus = BUS_ROUTE_STOP_IDS.has(stop.id);
    const hasCart = CART_ROUTE_STOP_IDS.has(stop.id);
    const stopType: OfficialStopType =
      hasBus && hasCart ? 'both' : hasCart ? 'cart' : 'bus';
    const routes = ROUTE_STOP_MEMBERSHIP.filter((r) => r.stopIds.has(stop.id)).map(
      (r) => r.label
    );
    return {
      ...stop,
      stopType,
      routes,
      ...gpsToBlender3D(stop.lat, stop.lon, 4),
    };
  }
);
