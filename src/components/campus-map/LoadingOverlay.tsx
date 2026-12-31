import { useProgress } from '@react-three/drei';
import { Loader2 } from 'lucide-react';

interface LoadingOverlayProps {
  metadataLoading: boolean;
  sceneReady: boolean;
}

/**
 * Restrained monochrome dark-mode loading overlay.
 */
export function LoadingOverlay({ metadataLoading, sceneReady }: LoadingOverlayProps) {
  const { active, progress, item } = useProgress();

  const shouldShow = metadataLoading || active || !sceneReady;
  if (!shouldShow) return null;

  const pct = metadataLoading
    ? 12
    : Math.min(100, Math.max(active ? 5 : 95, Math.round(progress)));

  const statusText = metadataLoading
    ? 'Loading metadata...'
    : active
      ? 'Downloading 3D campus model...'
      : 'Preparing campus view...';

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0F17] px-6 transition-opacity">
      <div className="flex w-full max-w-xs flex-col items-center rounded-xl border border-white/[0.08] bg-[#0B0F17]/95 p-6 text-center backdrop-blur-md">
        <Loader2 size={22} strokeWidth={1.75} className="animate-spin text-[#F8FAFC]" />

        <h2 className="mt-3 text-sm font-semibold tracking-tight text-[#F8FAFC]">
          IIT Madras GridView
        </h2>
        <p className="mt-1 text-xs text-[#94A3B8]">{statusText}</p>

        <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-[#F8FAFC] transition-all duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-2 flex w-full items-center justify-between text-[11px] text-[#94A3B8]/80">
          <span className="max-w-[75%] truncate">
            {item ? item.split('/').pop() : 'Initializing...'}
          </span>
          <span className="tabular-nums text-[#F8FAFC]">{pct}%</span>
        </div>
      </div>
    </div>
  );
}
