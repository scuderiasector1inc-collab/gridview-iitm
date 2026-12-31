import { useProgress } from '@react-three/drei';
import { Loader2 } from 'lucide-react';

interface LoadingOverlayProps {
  /** True while campus_metadata.json is still fetching */
  metadataLoading: boolean;
  /** True once the scene has finished analyzing Box3 bounds */
  sceneReady: boolean;
}

/**
 * Clean dark-slate loading overlay tracking actual GLB download progress via drei's `useProgress`.
 */
export function LoadingOverlay({ metadataLoading, sceneReady }: LoadingOverlayProps) {
  const { active, progress, item } = useProgress();

  const shouldShow = metadataLoading || active || !sceneReady;
  if (!shouldShow) return null;

  const pct = metadataLoading
    ? 12
    : Math.min(100, Math.max(active ? 5 : 95, Math.round(progress)));

  const statusText = metadataLoading
    ? 'Loading campus metadata...'
    : active
      ? 'Downloading 3D campus model...'
      : 'Computing building bounds & labels...';

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-900/95 px-6 backdrop-blur-sm transition-opacity">
      <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-slate-700/60 bg-slate-900/90 p-7 text-center shadow-2xl shadow-slate-950/80">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-400/30">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>

        <h2 className="mt-4 text-sm font-bold uppercase tracking-[0.16em] text-slate-100">
          IIT Madras Campus Map
        </h2>
        <p className="mt-1.5 text-xs text-slate-400">{statusText}</p>

        {/* Progress bar */}
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-2 flex w-full items-center justify-between text-[11px] font-medium text-slate-500">
          <span className="max-w-[75%] truncate">
            {item ? item.split('/').pop() : 'Initializing WebGL...'}
          </span>
          <span className="tabular-nums text-sky-300">{pct}%</span>
        </div>
      </div>
    </div>
  );
}
