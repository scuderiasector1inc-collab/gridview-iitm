import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bus,
  Clock,
  MapPin,
  RefreshCw,
  X,
  Zap,
} from 'lucide-react';
import {
  computeStopArrivals,
  type BusStop,
  type LiveVehicle,
  type TransitFilter,
} from './transit';

interface TransitPanelProps {
  isOpen: boolean;
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
  vehicles: LiveVehicle[];
  stops: BusStop[];
  filter: TransitFilter;
  showStops: boolean;
  selectedVehicleNo: string | null;
  onChangeFilter: (filter: TransitFilter) => void;
  onToggleShowStops: () => void;
  onRefresh: () => void;
  onSelectVehicle: (vehicle: LiveVehicle) => void;
  onSelectStop: (stop: BusStop) => void;
  onClose: () => void;
}

/**
 * Dark-themed toggleable "Public Transport" panel showing real-time IIT Madras
 * buses & e-carts (sourced via `/api/buses` from mm.themint.space backend),
 * active route assignments, bus stops, and live ETAs.
 */
export function TransitPanel({
  isOpen,
  loading,
  error,
  lastUpdated,
  vehicles,
  stops,
  filter,
  showStops,
  selectedVehicleNo,
  onChangeFilter,
  onToggleShowStops,
  onRefresh,
  onSelectVehicle,
  onSelectStop,
  onClose,
}: TransitPanelProps) {
  const [tab, setTab] = useState<'vehicles' | 'stops'>('vehicles');

  const busCount = useMemo(() => vehicles.filter((v) => v.kind === 'BUS').length, [vehicles]);
  const evCount = useMemo(() => vehicles.filter((v) => v.kind === 'EV').length, [vehicles]);

  const filteredVehicles = useMemo(() => {
    const list = filter === 'all' ? vehicles : vehicles.filter((v) => v.kind === filter);
    return [...list].sort((a, b) => {
      const aMoving = a.motionStatus === 'MOVING' ? 1 : 0;
      const bMoving = b.motionStatus === 'MOVING' ? 1 : 0;
      if (aMoving !== bMoving) return bMoving - aMoving;
      if (a.kind !== b.kind) return a.kind === 'BUS' ? -1 : 1;
      return a.vehicleNo.localeCompare(b.vehicleNo);
    });
  }, [vehicles, filter]);

  const groupedByRoute = useMemo(() => {
    const groups = new Map<string, LiveVehicle[]>();
    for (const v of filteredVehicles) {
      const key = v.routeLabel;
      const arr = groups.get(key);
      if (arr) arr.push(v);
      else groups.set(key, [v]);
    }
    // Keep assigned routes above unassigned "Campus Loop"
    return Array.from(groups.entries()).sort(([a], [b]) => {
      if (a === 'Campus Loop') return 1;
      if (b === 'Campus Loop') return -1;
      return a.localeCompare(b);
    });
  }, [filteredVehicles]);

  const stopArrivals = useMemo(
    () => computeStopArrivals(stops, vehicles, filter),
    [stops, vehicles, filter]
  );

  if (!isOpen) return null;

  const updatedLabel = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  return (
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-30 flex max-h-[56dvh] flex-col rounded-2xl border border-slate-700/70 bg-slate-900/94 p-3.5 shadow-2xl shadow-slate-950/80 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[4.25rem] sm:max-h-[calc(100dvh-9.5rem)] sm:w-80 sm:p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/35">
            <Bus className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-100">
                Public Transport
              </h2>
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400" />
            </div>
            <p className="text-[10px] text-slate-400">
              {error
                ? 'Live feed unavailable'
                : `${busCount} Buses · ${evCount} E-Carts${updatedLabel ? ` · ${updatedLabel}` : ''}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh live bus positions"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-amber-300 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close public transport panel"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Filter pills + Show Stops toggle */}
      <div className="mt-3 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/75 p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'BUS', label: `Buses (${busCount})` },
              { id: 'EV', label: `EV (${evCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeFilter(item.id)}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                filter === item.id
                  ? item.id === 'EV'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleShowStops}
          className={`flex items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
            showStops
              ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
              : 'border-slate-700 bg-slate-800/70 text-slate-400 hover:text-slate-200'
          }`}
        >
          <MapPin className="h-3 w-3" />
          <span>Stops</span>
        </button>
      </div>

      {/* Tabs: Active Vehicles vs Stops & ETA */}
      <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-0.5">
        <button
          type="button"
          onClick={() => setTab('vehicles')}
          className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            tab === 'vehicles'
              ? 'bg-slate-800 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Live Routes ({filteredVehicles.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('stops')}
          className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            tab === 'stops'
              ? 'bg-slate-800 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Stops & ETA ({stops.length})
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-950/50 p-2.5 text-[11px] text-rose-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span className="leading-snug">{error}</span>
        </div>
      )}

      {/* Scrollable content */}
      <div className="campus-scroll mt-2.5 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {tab === 'vehicles' ? (
          groupedByRoute.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              {loading ? 'Connecting to live bus feed...' : 'No active vehicles found.'}
            </div>
          ) : (
            groupedByRoute.map(([routeLabel, items]) => (
              <div key={routeLabel}>
                <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>{routeLabel}</span>
                  <span className="tabular-nums text-slate-500">{items.length}</span>
                </div>
                <div className="space-y-1">
                  {items.map((v) => {
                    const isBus = v.kind === 'BUS';
                    const isMoving = v.motionStatus === 'MOVING' || v.speed >= 3;
                    const isSelected = v.vehicleNo === selectedVehicleNo;
                    return (
                      <button
                        key={v.vehicleNo}
                        type="button"
                        onClick={() => onSelectVehicle(v)}
                        className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-400/60 bg-amber-500/15'
                            : 'border-slate-800/80 bg-slate-950/55 hover:border-slate-700 hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                              isBus
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-cyan-500/15 text-cyan-400'
                            }`}
                          >
                            {isBus ? <Bus className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-100">
                              {v.vehicleNo}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {isMoving ? `Moving · ${Math.round(v.speed)} km/h` : 'Stopped'} ·{' '}
                              {v.positionAgeSeconds}s ago
                            </div>
                          </div>
                        </div>

                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            isMoving ? 'bg-emerald-400' : 'bg-slate-500'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )
        ) : stopArrivals.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            {loading ? 'Loading IIT Madras bus stops...' : 'No bus stops available.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            {stopArrivals.map(({ stop, nearestVehicle, distanceMeters, etaLabel }) => (
              <button
                key={stop.id}
                type="button"
                onClick={() => onSelectStop(stop)}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/55 px-2.5 py-2 text-left transition-colors hover:border-amber-400/40 hover:bg-slate-800/70 cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-100">
                    {stop.shortName}
                  </div>
                  <div className="mt-0.5 truncate text-[10px] text-slate-400">
                    {stop.directionHint ? `${stop.directionHint} · ` : ''}
                    {nearestVehicle
                      ? `${nearestVehicle.vehicleNo}${distanceMeters !== null ? ` (${distanceMeters} m)` : ''}`
                      : 'No approaching vehicle'}
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  <Clock className="h-2.5 w-2.5" />
                  <span>{etaLabel}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Attribution */}
      <div className="mt-2.5 border-t border-slate-800 pt-2 text-[10px] text-slate-500">
        Live feed via <span className="text-slate-400">mm.themint.space</span> · Auto-refreshes every 5s
      </div>
    </div>
  );
}
