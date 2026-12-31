# IIT Madras 3D Campus Map — Project Grand Slam

Interactive 3D campus map built with React, TypeScript, Tailwind CSS, Three.js, `@react-three/fiber`, and `@react-three/drei`.

## Assets Expected in `public/models/`

Place your Blender export and metadata in `public/models/`:

- `public/models/campus_exterior.glb` (Draco-compressed GLB)
- `public/models/campus_metadata.json` (maps mesh names to `{ id, name, category, height, levels }`)

## Local Run

```bash
npm install
npm run dev
```

## Integrating Into an Existing Project Grand Slam Repo

1. Install dependencies (if not already present):
   ```bash
   npm install three @react-three/fiber @react-three/drei lucide-react
   npm install -D @types/three
   ```
2. Copy `src/components/campus-map/` and `src/pages/CampusMapPage.tsx` into your project's `src/`.
3. Render `<CampusMapPage />` on your route, or import `<CampusMap />` directly:
   ```tsx
   import { CampusMap } from './components/campus-map';

   <CampusMap
     modelUrl="/models/campus_exterior.glb"
     metadataUrl="/models/campus_metadata.json"
     streetEyeHeight={2.2}
   />
   ```

## Offline / Self-Hosted Draco Decoding

By default, `useGLTF` uses Google's versioned Draco 1.5.7 decoder CDN. To serve Draco decoders locally:

1. Copy `node_modules/three/examples/jsm/libs/draco/gltf/*` into `public/draco/`.
2. Pass `dracoDecoderPath="/draco/"` to `<CampusMap />`.

## Controls

- **Aerial View**: Drag to orbit, right-drag to pan, scroll to zoom, click any building or floating label to inspect & focus.
- **Street View (`2.2m`)**: Click any road/ground surface to smoothly glide while keeping your look direction, drag to look around, `WASD` / arrow keys to walk (`Shift` to sprint).
- **Search**: Press `/` or click the top-right search box to jump to any named building (e.g., Mandakini, NAC-1, Himalaya Mess).
