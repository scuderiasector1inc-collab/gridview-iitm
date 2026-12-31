import { ArrowUpFromLine, Crosshair, Eye, Layers3, Navigation, X } from 'lucide-react';
import { formatHeight, formatLevels } from './metadata';
import type { ResolvedBuilding, ViewMode } from './types';

interface BuildingInfoCardProps {
  building: ResolvedBuilding | null;
  viewMode: ViewMode;
  onFocus: (building: ResolvedBuilding) => void;
  onJumpToStreet: (building: ResolvedBuilding) => void;
  onNavigateHere: (building: ResolvedBuilding) => void;
  onClose: () => void;
}

/**
 * Restrained monochrome dark-mode building info card (`#0B0F17/90`, `border-white/[0.08]`).
 */
export function BuildingInfoCard({
  building,
  viewMode,
  onFocus,
  onJumpToStreet,
  onNavigateHere,
  onClose,
}: BuildingInfoCardProps) {
  if (!building) return null;

  return (
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-20 rounded-xl border border-white/[0.08] bg-[#0B0F17]/90 p-3.5 shadow-2xl shadow-black/50 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:left-4 sm:top-20 sm:w-68 sm:p-4 lg:bottom-5 lg:top-auto lg:w-72">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] uppercase tracking-wider text-slate-400">
            {building.category}
          </span>
          <h2 className="mt-2 truncate text-base font-semibold leading-snug tracking-tight text-[#F8FAFC]">
            {building.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close building details"
          className="rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            <ArrowUpFromLine size={12} strokeWidth={1.75} />
            <span>Height</span>
          </div>
          <div className="mt-1 tabular-nums text-sm font-medium text-[#F8FAFC]">
            {formatHeight(building.height)}
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            <Layers3 size={12} strokeWidth={1.75} />
            <span>Floors</span>
          </div>
          <div className="mt-1 tabular-nums text-sm font-medium text-[#F8FAFC]">
            {building.levels !== null ? formatLevels(building.levels) : '—'}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onFocus(building)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:bg-white/[0.08] cursor-pointer"
        >
          <Crosshair size={14} strokeWidth={1.75} className="text-[#94A3B8]" />
          <span>{viewMode === 'aerial' ? 'Focus' : 'Look At'}</span>
        </button>

        <button
          type="button"
          onClick={() => onJumpToStreet(building)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:bg-white/[0.08] cursor-pointer"
        >
          <Eye size={14} strokeWidth={1.75} className="text-[#94A3B8]" />
          <span>Street View</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => onNavigateHere(building)}
        className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0B0F17] transition-opacity hover:opacity-90 cursor-pointer"
      >
        <Navigation size={14} strokeWidth={1.75} />
        <span>Directions</span>
      </button>
    </div>
  );
}
