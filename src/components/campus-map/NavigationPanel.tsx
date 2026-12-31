import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bike,
  Bus,
  Crosshair,
  Eye,
  Flag,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  X,
} from 'lucide-react';
import type { RouteResult } from './navigation';
import type { TransitItinerary } from './transitPlanner';
import type { ResolvedBuilding, TravelMode } from './types';

interface NavigationPanelProps {
  isOpen: boolean;
  buildings: ResolvedBuilding[];
  travelMode: TravelMode;
  walkRoute: RouteResult | null;
  cycleRoute: RouteResult | null;
  transitItinerary: TransitItinerary | null;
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
 * Restrained monochrome dark-mode Campus Navigator (`#0B0F17/90`, `border-white/[0.08]`)
 * with Google Maps-style `Walk | Cycle | Transit` segmented tabs and a compact
 * 3-step vertical timeline for Walk -> Bus `[PLATE]` -> Walk routes.
 */
export function NavigationPanel({
  isOpen,
  buildings,
  travelMode,
  walkRoute,
  cycleRoute,
  transitItinerary,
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

  const modeTabs: Array<{
    id: TravelMode;
    label: string;
    icon: typeof Footprints;
    eta: number | null;
  }> = [
    { id: 'walk', label: 'Walk', icon: Footprints, eta: walkRoute?.etaMinutes ?? null },
    { id: 'cycle', label: 'Cycle', icon: Bike, eta: cycleRoute?.etaMinutes ?? null },
    { id: 'transit', label: 'Transit', icon: Bus, eta: transitItinerary?.totalMinutes ?? null },
  ];

  return (
    <div className="campus-scroll fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-30 max-h-[58dvh] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0B0F17]/90 p-3.5 shadow-2xl shadow-black/50 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[4.25rem] sm:max-h-[calc(100dvh-8.5rem)] sm:w-80 sm:p-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F8FAFC]">
          Directions
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close directions"
          className="rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      {/* 3-Tab Segmented Switcher: Walk | Cycle | Transit */}
      <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1">
        {modeTabs.map(({ id, label, icon: Icon, eta }) => {
          const active = travelMode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTravelMode(id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#F8FAFC] text-[#0B0F17] shadow-sm'
                  : 'text-[#94A3B8] hover:bg-white/5 hover:text-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center gap-1">
                <Icon size={14} strokeWidth={1.75} />
                <span>{label}</span>
              </div>
              {eta !== null && (
                <span
                  className={`tabular-nums text-[10px] ${
                    active ? 'text-[#0B0F17]/75' : 'text-[#94A3B8]/80'
                  }`}
                >
                  {eta} min
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* GPS + Map-Pick buttons */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onUseGPS}
          disabled={gpsLoading}
          className="flex items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
        >
          {gpsLoading ? (
            <Loader2 size={14} strokeWidth={1.75} className="animate-spin" />
          ) : (
            <LocateFixed size={14} strokeWidth={1.75} className="text-[#94A3B8]" />
          )}
          <span>{gpsLoading ? 'Locating...' : 'Use GPS'}</span>
        </button>

        <button
          type="button"
          onClick={onTogglePickStartOnMap}
          className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            isPickingStartOnMap
              ? 'border-[#F8FAFC]/40 bg-[#F8FAFC] text-[#0B0F17]'
              : 'border-white/[0.08] bg-white/[0.04] text-[#F8FAFC] hover:bg-white/[0.08]'
          }`}
        >
          <Crosshair size={14} strokeWidth={1.75} className={isPickingStartOnMap ? '' : 'text-[#94A3B8]'} />
          <span>{isPickingStartOnMap ? 'Tap Map...' : 'Pick Start'}</span>
        </button>
      </div>

      {/* Status notice */}
      {gpsMessage && (
        <div
          className={`mt-2 rounded-md border px-2.5 py-1.5 text-[11px] leading-snug ${
            gpsTone === 'success'
              ? 'border-white/15 bg-white/[0.06] text-[#F8FAFC]'
              : 'border-white/[0.08] bg-white/[0.03] text-[#94A3B8]'
          }`}
        >
          {gpsMessage}
        </div>
      )}

      {/* From / To Inputs */}
      <div className="relative mt-2.5 space-y-1.5">
        <div className="relative">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-2 focus-within:border-white/25">
            <MapPin size={15} strokeWidth={1.75} className="shrink-0 text-[#94A3B8]" />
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
              className="w-full bg-transparent px-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none"
            />
            {(startBuilding || startCustomPoint) && (
              <button
                type="button"
                onClick={() => {
                  onSelectStartBuilding(null);
                  setStartQuery('');
                }}
                className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                aria-label="Clear start"
              >
                <X size={13} strokeWidth={1.75} />
              </button>
            )}
          </div>

          {openDropdown === 'start' && (
            <div className="campus-scroll absolute left-0 right-0 top-full z-40 mt-1 max-h-44 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#0B0F17]/95 p-1 shadow-xl backdrop-blur-md">
              {startMatches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onSelectStartBuilding(b);
                    setStartQuery('');
                    setOpenDropdown(null);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-[#F8FAFC] hover:bg-white/10 cursor-pointer"
                >
                  <span className="truncate">{b.name}</span>
                  <span className="ml-2 shrink-0 text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    {b.category}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-2 focus-within:border-white/25">
            <Flag size={15} strokeWidth={1.75} className="shrink-0 text-[#F8FAFC]" />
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
              placeholder="Destination..."
              className="w-full bg-transparent px-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none"
            />
            {destinationBuilding && (
              <button
                type="button"
                onClick={() => {
                  onSelectDestination(null);
                  setDestQuery('');
                }}
                className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                aria-label="Clear destination"
              >
                <X size={13} strokeWidth={1.75} />
              </button>
            )}
          </div>

          {openDropdown === 'dest' && (
            <div className="campus-scroll absolute left-0 right-0 top-full z-40 mt-1 max-h-44 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#0B0F17]/95 p-1 shadow-xl backdrop-blur-md">
              {destMatches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onSelectDestination(b);
                    setDestQuery('');
                    setOpenDropdown(null);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-[#F8FAFC] hover:bg-white/10 cursor-pointer"
                >
                  <span className="truncate">{b.name}</span>
                  <span className="ml-2 shrink-0 text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    {b.category}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSwap}
          title="Swap start and destination"
          className="absolute -right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md border border-white/10 bg-[#0B0F17] text-[#94A3B8] transition-colors hover:bg-white/10 hover:text-[#F8FAFC] cursor-pointer"
        >
          <ArrowUpDown size={13} strokeWidth={1.75} />
        </button>
      </div>

      {/* TRANSIT MODE: 3-Step Vertical Timeline */}
      {travelMode === 'transit' && transitItinerary && (
        <div className="mt-3 rounded-lg border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="flex items-baseline justify-between gap-2">
            <div className="tabular-nums text-lg font-semibold tracking-tight text-[#F8FAFC]">
              {transitItinerary.totalMinutes} min
            </div>
            <span className="tabular-nums text-[11px] text-[#94A3B8]">
              {transitItinerary.totalMeters} m total
            </span>
          </div>

          {transitItinerary.isWalkingFaster && (
            <div className="mt-2 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#94A3B8]">
              Walking directly is faster (
              <span className="tabular-nums text-[#F8FAFC]">
                {transitItinerary.walkDirectMinutes} min
              </span>
              ).
            </div>
          )}

          {/* Compact 3-Step Vertical Timeline */}
          <div className="mt-3 space-y-0">
            {/* Step 1: Walk to boarding stop */}
            <div className="relative flex gap-2.5 pb-3">
              <div className="flex flex-col items-center">
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#94A3B8]">
                  <Footprints size={11} strokeWidth={1.75} />
                </div>
                <div className="mt-1 w-px flex-1 border-l border-dashed border-white/20" />
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="text-xs font-medium text-[#F8FAFC]">
                  Walk to {transitItinerary.boardingStop.shortName}
                </div>
                <div className="mt-0.5 tabular-nums text-[11px] text-[#94A3B8]">
                  {transitItinerary.walkToStop.distanceMeters} m ·{' '}
                  {transitItinerary.walkToStop.etaMinutes} min
                </div>
              </div>
            </div>

            {/* Step 2: Board Bus / E-Cart with real monospace plate badge */}
            <div className="relative flex gap-2.5 pb-3">
              <div className="flex flex-col items-center">
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-blue-400/40 bg-blue-500/15 text-blue-300">
                  <Bus size={11} strokeWidth={1.75} />
                </div>
                <div className="mt-1 w-px flex-1 bg-blue-400/40" />
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[#F8FAFC]">
                    Board {transitItinerary.vehicleKind === 'BUS' ? 'bus' : 'E-cart'}
                  </span>
                  {transitItinerary.liveVehicle?.vehicleNo ? (
                    <span className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-[#F8FAFC]">
                      {transitItinerary.liveVehicle.vehicleNo}
                    </span>
                  ) : (
                    <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
                      No live plate
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                  {transitItinerary.routeLabel} ·{' '}
                  <span className="tabular-nums">
                    {transitItinerary.waitMinutes === 0
                      ? 'Arriving now'
                      : `ETA ~${transitItinerary.waitMinutes} min`}
                  </span>
                </div>
                <div className="mt-0.5 tabular-nums text-[11px] text-[#94A3B8]">
                  Ride {transitItinerary.stopsCount}{' '}
                  {transitItinerary.stopsCount === 1 ? 'stop' : 'stops'} to{' '}
                  <span className="text-[#F8FAFC]">
                    {transitItinerary.alightingStop.shortName}
                  </span>{' '}
                  ({transitItinerary.busRide.etaMinutes} min)
                </div>
              </div>
            </div>

            {/* Step 3: Walk to destination */}
            <div className="relative flex gap-2.5">
              <div className="flex flex-col items-center">
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#94A3B8]">
                  <Flag size={11} strokeWidth={1.75} />
                </div>
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="truncate text-xs font-medium text-[#F8FAFC]">
                  Walk to {destinationBuilding?.name ?? 'destination'}
                </div>
                <div className="mt-0.5 tabular-nums text-[11px] text-[#94A3B8]">
                  {transitItinerary.walkFromStop.distanceMeters} m ·{' '}
                  {transitItinerary.walkFromStop.etaMinutes} min
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex gap-1.5">
            <button
              type="button"
              onClick={onWalkRouteInStreetView}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0B0F17] transition-opacity hover:opacity-90 cursor-pointer"
            >
              <Eye size={14} strokeWidth={1.75} />
              <span>Preview Street View</span>
            </button>
            <button
              type="button"
              onClick={onClearRoute}
              className="rounded-md border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-[#F8FAFC] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* TRANSIT MODE fallback when no pair selected or stops unavailable */}
      {travelMode === 'transit' && !transitItinerary && destinationBuilding && (
        <div className="mt-3 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-[11px] text-[#94A3B8]">
          Select both a starting point and destination to find the best bus/E-cart route.
        </div>
      )}

      {/* WALK / CYCLE Summary */}
      {travelMode !== 'transit' && activeRoute && (
        <div className="mt-3 rounded-lg border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="tabular-nums text-lg font-semibold leading-none tracking-tight text-[#F8FAFC]">
                {activeRoute.etaMinutes} min{' '}
                <span className="text-xs font-normal text-[#94A3B8]">
                  {travelMode === 'cycle' ? 'cycle' : 'walk'}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 tabular-nums text-[11px] text-[#94A3B8]">
                <span>{activeRoute.distanceMeters} m</span>
                <span className="text-white/20">·</span>
                <span>Head {activeRoute.bearingLabel}</span>
              </div>
            </div>
            <span className="shrink-0 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[#94A3B8]">
              {!activeRoute.usedRoadNetwork
                ? 'Direct'
                : travelMode === 'cycle'
                  ? activeRoute.mainRoadRatio >= 0.65
                    ? 'Main Roads'
                    : 'Bike Route'
                  : activeRoute.usesShortcuts
                    ? 'Shortcuts'
                    : 'Via Roads'}
            </span>
          </div>

          <div className="mt-3 flex gap-1.5">
            <button
              type="button"
              onClick={onWalkRouteInStreetView}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0B0F17] transition-opacity hover:opacity-90 cursor-pointer"
            >
              <Eye size={14} strokeWidth={1.75} />
              <span>{travelMode === 'cycle' ? 'Preview Ride' : 'Walk Route'}</span>
            </button>
            <button
              type="button"
              onClick={onClearRoute}
              className="rounded-md border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-[#F8FAFC] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
