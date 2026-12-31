import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bike,
  Compass,
  Crosshair,
  Eye,
  Flag,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import type { RouteResult } from './navigation';
import type { ResolvedBuilding, TravelMode } from './types';

interface NavigationPanelProps {
  isOpen: boolean;
  buildings: ResolvedBuilding[];
  travelMode: TravelMode;
  walkRoute: RouteResult | null;
  cycleRoute: RouteResult | null;
  startBuilding: ResolvedBuilding | null;
  startCustomPoint: { label: string } | null;
  destinationBuilding: ResolvedBuilding | null;
  gpsLoading: boolean;
  gpsMessage: string | null;
  gpsTone: 'neutral' | 'success' | 'warning';
  isPickingStartOnMap: boolean;
  onChangeTravelMode: (mode: TravelMode) => void;
  onClose: () => void;
  onUseGPS: () => void;
  onTogglePickStartOnMap: () => void;
  onSelectStartBuilding: (building: ResolvedBuilding | null) => void;
  onSelectDestination: (building: ResolvedBuilding | null) => void;
  onSwap: () => void;
  onClearRoute: () => void;
  onWalkRouteInStreetView: () => void;
}

/**
 * Compact dark-mode Google Maps-style Campus Navigation panel supporting:
 * - **Walk** (takes narrow footpath shortcuts) vs **Cycle** (prefers wide main roads/avenues)
 * - Side-by-side live ETA badges for both modes
 * - Browser Geolocation API ("Use My GPS") with graceful off-campus fallback
 * - Manual start building picker or "Pick on Map" placement
 */
export function NavigationPanel({
  isOpen,
  buildings,
  travelMode,
  walkRoute,
  cycleRoute,
  startBuilding,
  startCustomPoint,
  destinationBuilding,
  gpsLoading,
  gpsMessage,
  gpsTone,
  isPickingStartOnMap,
  onChangeTravelMode,
  onClose,
  onUseGPS,
  onTogglePickStartOnMap,
  onSelectStartBuilding,
  onSelectDestination,
  onSwap,
  onClearRoute,
  onWalkRouteInStreetView,
}: NavigationPanelProps) {
  const [startQuery, setStartQuery] = useState('');
  const [destQuery, setDestQuery] = useState('');
  const [openDropdown, setOpenDropdown] = useState<'start' | 'dest' | null>(null);

  const activeRoute = travelMode === 'cycle' ? cycleRoute : walkRoute;

  const startMatches = useMemo(() => {
    const q = startQuery.trim().toLowerCase();
    const list = q
      ? buildings.filter((b) => `${b.name} ${b.category}`.toLowerCase().includes(q))
      : [...buildings].sort((a, b) => b.labelPriority - a.labelPriority);
    return list.slice(0, 8);
  }, [buildings, startQuery]);

  const destMatches = useMemo(() => {
    const q = destQuery.trim().toLowerCase();
    const list = q
      ? buildings.filter((b) => `${b.name} ${b.category}`.toLowerCase().includes(q))
      : [...buildings].sort((a, b) => b.labelPriority - a.labelPriority);
    return list.slice(0, 8);
  }, [buildings, destQuery]);

  if (!isOpen) return null;

  const startDisplay = startCustomPoint
    ? startCustomPoint.label
    : startBuilding?.name ?? '';

  const gpsToneClass =
    gpsTone === 'success'
      ? 'border-emerald-500/35 bg-emerald-950/50 text-emerald-300'
      : gpsTone === 'warning'
        ? 'border-amber-500/35 bg-amber-950/50 text-amber-200'
        : 'border-slate-700/60 bg-slate-950/50 text-slate-300';

  const isCycle = travelMode === 'cycle';

  return (
    <div className="campus-scroll fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-30 max-h-[56dvh] overflow-y-auto rounded-2xl border border-slate-700/70 bg-slate-900/94 p-3.5 shadow-2xl shadow-slate-950/80 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[4.25rem] sm:max-h-[calc(100dvh-9rem)] sm:w-80 sm:p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${
              isCycle
                ? 'bg-sky-500/15 text-sky-400 ring-sky-400/30'
                : 'bg-emerald-500/15 text-emerald-400 ring-emerald-400/30'
            }`}
          >
            <Navigation className="h-3.5 w-3.5" />
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-100">
              Campus Navigator
            </h2>
            <p className="text-[10px] text-slate-400">
              {isCycle ? 'Wide campus roads · Avoids narrow paths' : 'All paths & pedestrian shortcuts'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigator"
          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Google Maps-style Travel Mode tabs (Walk vs Cycle with live ETAs) */}
      <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-1">
        <button
          type="button"
          onClick={() => onChangeTravelMode('walk')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-all cursor-pointer ${
            !isCycle
              ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-400/30'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
        >
          <Footprints className="h-3.5 w-3.5 shrink-0" />
          <span>Walk</span>
          {walkRoute && (
            <span
              className={`ml-0.5 rounded px-1 py-0.5 text-[10px] font-bold tabular-nums ${
                !isCycle ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {walkRoute.etaMinutes}m
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onChangeTravelMode('cycle')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-all cursor-pointer ${
            isCycle
              ? 'bg-sky-500 text-slate-950 shadow-sm shadow-sky-400/30'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
        >
          <Bike className="h-3.5 w-3.5 shrink-0" />
          <span>Cycle</span>
          {cycleRoute && (
            <span
              className={`ml-0.5 rounded px-1 py-0.5 text-[10px] font-bold tabular-nums ${
                isCycle ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {cycleRoute.etaMinutes}m
            </span>
          )}
        </button>
      </div>

      {/* GPS + Map-Pick quick actions */}
      <div className="mt-2.5 flex gap-1.5">
        <button
          type="button"
          onClick={onUseGPS}
          disabled={gpsLoading}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 transition-colors hover:border-sky-400/50 hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          {gpsLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LocateFixed className="h-3.5 w-3.5" />
          )}
          <span>{gpsLoading ? 'Locating...' : 'Use My GPS'}</span>
        </button>

        <button
          type="button"
          onClick={onTogglePickStartOnMap}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            isPickingStartOnMap
              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
              : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{isPickingStartOnMap ? 'Click Ground...' : 'Pick on Map'}</span>
        </button>
      </div>

      {/* GPS status notice */}
      {gpsMessage && (
        <div className={`mt-2 rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug ${gpsToneClass}`}>
          {gpsMessage}
        </div>
      )}

      {/* From / To inputs */}
      <div className="relative mt-2.5 space-y-2">
        <div className="relative">
          <div className="flex items-center rounded-xl border border-slate-700/70 bg-slate-950/70 px-2.5 py-2 focus-within:border-sky-400/70">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <input
              type="text"
              value={openDropdown === 'start' ? startQuery : startDisplay}
              onFocus={() => {
                setStartQuery('');
                setOpenDropdown('start');
              }}
              onChange={(e) => {
                setStartQuery(e.target.value);
                setOpenDropdown('start');
              }}
              placeholder="Starting point..."
              className="w-full bg-transparent px-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            {(startBuilding || startCustomPoint) && (
              <button
                type="button"
                onClick={() => {
                  onSelectStartBuilding(null);
                  setStartQuery('');
                }}
                className="text-slate-500 hover:text-slate-200 cursor-pointer"
                aria-label="Clear start"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {openDropdown === 'start' && (
            <div className="campus-scroll absolute left-0 right-0 top-full z-40 mt-1 max-h-44 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-xl">
              {startMatches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onSelectStartBuilding(b);
                    setStartQuery('');
                    setOpenDropdown(null);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <span className="truncate font-medium">{b.name}</span>
                  <span className="ml-2 shrink-0 text-[10px] text-slate-400">{b.category}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <div className="flex items-center rounded-xl border border-slate-700/70 bg-slate-950/70 px-2.5 py-2 focus-within:border-emerald-400/70">
            <Flag className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <input
              type="text"
              value={openDropdown === 'dest' ? destQuery : destinationBuilding?.name ?? ''}
              onFocus={() => {
                setDestQuery('');
                setOpenDropdown('dest');
              }}
              onChange={(e) => {
                setDestQuery(e.target.value);
                setOpenDropdown('dest');
              }}
              placeholder="Destination building..."
              className="w-full bg-transparent px-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            {destinationBuilding && (
              <button
                type="button"
                onClick={() => {
                  onSelectDestination(null);
                  setDestQuery('');
                }}
                className="text-slate-500 hover:text-slate-200 cursor-pointer"
                aria-label="Clear destination"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {openDropdown === 'dest' && (
            <div className="campus-scroll absolute left-0 right-0 top-full z-40 mt-1 max-h-44 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-xl">
              {destMatches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onSelectDestination(b);
                    setDestQuery('');
                    setOpenDropdown(null);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <span className="truncate font-medium">{b.name}</span>
                  <span className="ml-2 shrink-0 text-[10px] text-slate-400">{b.category}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSwap}
          title="Swap start and destination"
          className="absolute -right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-slate-300 shadow hover:border-sky-400/50 hover:text-white cursor-pointer"
        >
          <ArrowUpDown className="h-3 w-3" />
        </button>
      </div>

      {/* Route Summary */}
      {activeRoute && (
        <div
          className={`mt-3 rounded-xl border p-3 ${
            isCycle
              ? 'border-sky-500/35 bg-sky-950/35'
              : 'border-emerald-500/35 bg-emerald-950/35'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div
                className={`text-lg font-bold leading-none ${
                  isCycle ? 'text-sky-300' : 'text-emerald-300'
                }`}
              >
                {activeRoute.etaMinutes} min {isCycle ? 'cycle' : 'walk'}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <span>{activeRoute.distanceMeters} m</span>
                <span className="text-slate-600">·</span>
                <Compass className="h-3 w-3 text-sky-400" />
                <span>Head {activeRoute.bearingLabel}</span>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                isCycle
                  ? 'bg-sky-500/15 text-sky-300'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {!activeRoute.usedRoadNetwork
                ? 'Direct'
                : isCycle
                  ? activeRoute.mainRoadRatio >= 0.65
                    ? 'Main Roads'
                    : 'Bike Route'
                  : activeRoute.usesShortcuts
                    ? 'Uses Shortcuts'
                    : 'Via Roads'}
            </span>
          </div>

          <div className="mt-3 flex gap-1.5">
            <button
              type="button"
              onClick={onWalkRouteInStreetView}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-950 transition-colors cursor-pointer ${
                isCycle
                  ? 'bg-sky-500 hover:bg-sky-400'
                  : 'bg-emerald-500 hover:bg-emerald-400'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{isCycle ? 'Preview Ride' : 'Walk Route'}</span>
            </button>
            <button
              type="button"
              onClick={onClearRoute}
              className="rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
