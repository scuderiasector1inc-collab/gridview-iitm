import { ArrowUpFromLine, Crosshair, Eye, Layers3, Navigation, X } from 'lucide-react';
import { formatHeight, formatLevels, getCategoryBadgeClass } from './metadata';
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
 * Compact dark-mode info card displaying the selected building's name,
 * category badge (Hostel / Academic / Mess / Landmark / Building), height,
 * floor count, Focus, Street View, and Navigate actions.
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
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-20 rounded-2xl border border-slate-700/60 bg-slate-900/92 p-3.5 shadow-2xl shadow-slate-950/70 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:left-4 sm:top-20 sm:w-68 sm:p-4 lg:bottom-5 lg:top-auto lg:w-72">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getCategoryBadgeClass(
              building.category
            )}`}
          >
            {building.category}
          </span>
          <h2 className="mt-2 truncate text-base font-bold leading-snug text-slate-50">
            {building.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close building details"
          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Metrics grid */}
      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/55 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <ArrowUpFromLine className="h-3 w-3 text-sky-400" />
            <span>Height</span>
          </div>
          <div className="mt-1 text-sm font-bold text-slate-100">
            {formatHeight(building.height)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/55 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Layers3 className="h-3 w-3 text-sky-400" />
            <span>Floors</span>
          </div>
          <div className="mt-1 text-sm font-bold text-slate-100">
            {building.levels !== null ? formatLevels(building.levels) : '—'}
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onFocus(building)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-400/50 hover:bg-slate-800 cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5 text-sky-400" />
          <span>{viewMode === 'aerial' ? 'Focus' : 'Look At'}</span>
        </button>

        <button
          type="button"
          onClick={() => onJumpToStreet(building)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-2.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Street View</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => onNavigateHere(building)}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
      >
        <Navigation className="h-3.5 w-3.5" />
        <span>Navigate Here</span>
      </button>
    </div>
  );
}
