import { Bus, Clock, Crosshair, Eye, MapPin, Navigation, X, Zap } from 'lucide-react';
import type { ExtraLandmark, OfficialTransitStop } from '../../data/extraLandmarks';
import type { LiveVehicle } from './transit';
import type { ViewMode } from './types';

interface StopInfoCardProps {
  stop: OfficialTransitStop | null;
  nearestVehicle: LiveVehicle | null;
  nearestDistanceMeters: number | null;
  etaLabel: string;
  viewMode: ViewMode;
  onFocus: () => void;
  onJumpToStreet: () => void;
  onClose: () => void;
}

/**
 * Restrained monochrome dark-mode card for official Moving Mountains Bus / E-Cart stops.
 */
export function StopInfoCard({
  stop,
  nearestVehicle,
  nearestDistanceMeters,
  etaLabel,
  viewMode,
  onFocus,
  onJumpToStreet,
  onClose,
}: StopInfoCardProps) {
  if (!stop) return null;

  const isCart = stop.stopType === 'cart';
  const Icon = isCart ? Zap : Bus;
  const label = isCart
    ? 'E-Cart Stand'
    : stop.stopType === 'both'
      ? 'Bus & E-Cart Stop'
      : 'Bus Stop';

  return (
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-20 rounded-xl border border-white/[0.08] bg-[#0B0F17]/90 p-3.5 shadow-2xl shadow-black/50 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:left-4 sm:top-20 sm:w-72 sm:p-4 lg:bottom-5 lg:top-auto">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] uppercase tracking-wider text-slate-400">
            <Icon size={12} strokeWidth={1.75} />
            {label}
          </span>
          <h2 className="mt-2 text-sm font-semibold leading-snug text-[#F8FAFC]">
            {stop.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close stop details"
          className="rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      <div className="mt-3 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            <Clock size={12} strokeWidth={1.75} />
            <span>Next Arrival</span>
          </div>
          <span className="tabular-nums text-xs font-semibold text-[#F8FAFC]">
            {etaLabel}
          </span>
        </div>
        {nearestVehicle && (
          <div className="mt-1.5 flex items-center gap-1.5 tabular-nums text-[11px] text-[#94A3B8]">
            <span className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#F8FAFC]">
              {nearestVehicle.vehicleNo}
            </span>
            <span>
              {nearestVehicle.kind}
              {nearestDistanceMeters !== null ? ` · ${nearestDistanceMeters} m` : ''}
            </span>
          </div>
        )}
      </div>

      {stop.routes.length > 0 && (
        <div className="mt-2.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            Routes
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {stop.routes.map((r) => (
              <span
                key={r}
                className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300"
              >
                {r}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onFocus}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:bg-white/[0.08] cursor-pointer"
        >
          <Crosshair size={14} strokeWidth={1.75} className="text-[#94A3B8]" />
          <span>{viewMode === 'aerial' ? 'Zoom' : 'Look At'}</span>
        </button>

        <button
          type="button"
          onClick={onJumpToStreet}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F8FAFC] px-2.5 py-2 text-xs font-medium text-[#0B0F17] transition-opacity hover:opacity-90 cursor-pointer"
        >
          <Eye size={14} strokeWidth={1.75} />
          <span>Street View</span>
        </button>
      </div>
    </div>
  );
}

interface ExtraLandmarkInfoCardProps {
  landmark: ExtraLandmark | null;
  viewMode: ViewMode;
  onFocus: () => void;
  onJumpToStreet: () => void;
  onNavigateHere: () => void;
  onClose: () => void;
}

/**
 * Restrained monochrome dark-mode card for curated IIT Madras landmarks.
 */
export function ExtraLandmarkInfoCard({
  landmark,
  viewMode,
  onFocus,
  onJumpToStreet,
  onNavigateHere,
  onClose,
}: ExtraLandmarkInfoCardProps) {
  if (!landmark) return null;

  return (
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-20 rounded-xl border border-white/[0.08] bg-[#0B0F17]/90 p-3.5 shadow-2xl shadow-black/50 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:left-4 sm:top-20 sm:w-72 sm:p-4 lg:bottom-5 lg:top-auto">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] uppercase tracking-wider text-slate-400">
            <MapPin size={12} strokeWidth={1.75} />
            {landmark.category}
          </span>
          <h2 className="mt-2 text-base font-semibold leading-snug tracking-tight text-[#F8FAFC]">
            {landmark.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close landmark details"
          className="rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
        {landmark.description}
      </p>

      <div className="mt-2 tabular-nums font-mono text-[10px] text-[#94A3B8]/70">
        {landmark.lat.toFixed(5)}° N, {landmark.lon.toFixed(5)}° E
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onFocus}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:bg-white/[0.08] cursor-pointer"
        >
          <Crosshair size={14} strokeWidth={1.75} className="text-[#94A3B8]" />
          <span>{viewMode === 'aerial' ? 'Focus' : 'Look At'}</span>
        </button>
        <button
          type="button"
          onClick={onJumpToStreet}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:bg-white/[0.08] cursor-pointer"
        >
          <Eye size={14} strokeWidth={1.75} className="text-[#94A3B8]" />
          <span>Street View</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onNavigateHere}
        className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0B0F17] transition-opacity hover:opacity-90 cursor-pointer"
      >
        <Navigation size={14} strokeWidth={1.75} />
        <span>Directions</span>
      </button>
    </div>
  );
}
