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
 * Compact dark-mode info card opened when clicking any official Moving Mountains
 * Bus / E-Cart stop pin on the 3D map.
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

  const badge =
    stop.stopType === 'cart'
      ? { label: 'E-Cart Stand', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40', icon: Zap }
      : stop.stopType === 'both'
        ? { label: 'Bus & E-Cart Stop', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40', icon: Bus }
        : { label: 'Bus Stop', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40', icon: Bus };

  const Icon = badge.icon;

  return (
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-20 rounded-2xl border border-slate-700/70 bg-slate-900/94 p-3.5 shadow-2xl shadow-slate-950/75 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:left-4 sm:top-20 sm:w-72 sm:p-4 lg:bottom-5 lg:top-auto">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badge.cls}`}>
            <Icon className="h-3 w-3" />
            {badge.label}
          </span>
          <h2 className="mt-2 text-sm font-bold leading-snug text-slate-50">
            {stop.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close stop details"
          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Live nearest arrival */}
      <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Clock className="h-3 w-3 text-amber-400" />
            <span>Nearest Arrival</span>
          </div>
          <span className="text-xs font-bold text-amber-300">{etaLabel}</span>
        </div>
        {nearestVehicle && (
          <div className="mt-1 text-[11px] text-slate-300">
            {nearestVehicle.vehicleNo} ({nearestVehicle.kind})
            {nearestDistanceMeters !== null ? ` · ${nearestDistanceMeters} m away` : ''}
          </div>
        )}
      </div>

      {/* Served official routes */}
      {stop.routes.length > 0 && (
        <div className="mt-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Official Routes
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {stop.routes.map((r) => (
              <span
                key={r}
                className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-200"
              >
                {r}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onFocus}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-400/50 hover:bg-slate-800 cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5 text-amber-400" />
          <span>{viewMode === 'aerial' ? 'Zoom Here' : 'Look At'}</span>
        </button>

        <button
          type="button"
          onClick={onJumpToStreet}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-2.5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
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
 * Compact dark-mode info card for curated missing IIT Madras landmarks.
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
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-20 rounded-2xl border border-slate-700/70 bg-slate-900/94 p-3.5 shadow-2xl shadow-slate-950/75 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:left-4 sm:top-20 sm:w-72 sm:p-4 lg:bottom-5 lg:top-auto">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
            <MapPin className="h-3 w-3" />
            {landmark.category}
          </span>
          <h2 className="mt-2 text-base font-bold leading-snug text-slate-50">
            {landmark.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close landmark details"
          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-300">
        {landmark.description}
      </p>

      <div className="mt-2 text-[10px] font-medium text-slate-500">
        {landmark.lat.toFixed(5)}° N, {landmark.lon.toFixed(5)}° E · {landmark.source}
      </div>

      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onFocus}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-400/50 hover:bg-slate-800 cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5 text-sky-400" />
          <span>{viewMode === 'aerial' ? 'Focus' : 'Look At'}</span>
        </button>
        <button
          type="button"
          onClick={onJumpToStreet}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-2.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Street View</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onNavigateHere}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
      >
        <Navigation className="h-3.5 w-3.5" />
        <span>Navigate Here</span>
      </button>
    </div>
  );
}
