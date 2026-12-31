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
 * Restrained monochrome dark-mode Public Transport panel (`#0B0F17/90`, `border-white/[0.08]`).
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
    ? new Date(lastUpdated).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <div className="fixed inset-x-3 bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+4.25rem))] z-30 flex max-h-[58dvh] flex-col rounded-xl border border-white/[0.08] bg-[#0B0F17]/90 p-3.5 shadow-2xl shadow-black/50 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[4.25rem] sm:max-h-[calc(100dvh-8.5rem)] sm:w-80 sm:p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F8FAFC]">
              Public Transport
            </h2>
            {!error && <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />}
          </div>
          <p className="mt-0.5 tabular-nums text-[11px] text-[#94A3B8]">
            {error
              ? 'Feed unavailable'
              : `${busCount} buses · ${evCount} E-carts${updatedLabel ? ` · ${updatedLabel}` : ''}`}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh live positions"
            className="rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
          >
            <RefreshCw size={15} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close public transport panel"
            className="rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Filters + Stops toggle */}
      <div className="mt-3 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'BUS', label: `Bus (${busCount})` },
              { id: 'EV', label: `EV (${evCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeFilter(item.id)}
              className={`tabular-nums rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                filter === item.id
                  ? 'bg-[#F8FAFC] text-[#0B0F17]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleShowStops}
          className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            showStops
              ? 'border-white/15 bg-white/10 text-[#F8FAFC]'
              : 'border-white/[0.08] bg-white/[0.03] text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          <MapPin size={13} strokeWidth={1.75} />
          <span>Stops</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
        <button
          type="button"
          onClick={() => setTab('vehicles')}
          className={`tabular-nums rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
            tab === 'vehicles'
              ? 'bg-white/10 text-[#F8FAFC]'
              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          Vehicles ({filteredVehicles.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('stops')}
          className={`tabular-nums rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
            tab === 'stops'
              ? 'bg-white/10 text-[#F8FAFC]'
              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          Stops & ETA ({stops.length})
        </button>
      </div>

      {error && (
        <div className="mt-2.5 flex items-start gap-2 rounded-md border border-white/10 bg-white/[0.04] p-2.5 text-[11px] text-[#94A3B8]">
          <AlertCircle size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[#F8FAFC]" />
          <span className="leading-snug">{error}</span>
        </div>
      )}

      {/* List */}
      <div className="campus-scroll mt-2.5 flex-1 space-y-3 overflow-y-auto pr-0.5">
        {tab === 'vehicles' ? (
          groupedByRoute.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#94A3B8]">
              {loading ? 'Loading live vehicles...' : 'No active vehicles found.'}
            </div>
          ) : (
            groupedByRoute.map(([routeLabel, items]) => (
              <div key={routeLabel}>
                <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]/80">
                  <span>{routeLabel}</span>
                  <span className="tabular-nums">{items.length}</span>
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
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-white/25 bg-white/10'
                            : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/5 text-[#94A3B8]">
                            {isBus ? <Bus size={14} strokeWidth={1.75} /> : <Zap size={14} strokeWidth={1.75} />}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-mono text-xs font-medium text-[#F8FAFC]">
                              {v.vehicleNo}
                            </div>
                            <div className="tabular-nums text-[11px] text-[#94A3B8]">
                              {isMoving ? `Moving · ${Math.round(v.speed)} km/h` : 'Stopped'} ·{' '}
                              {v.positionAgeSeconds}s ago
                            </div>
                          </div>
                        </div>

                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            isMoving ? 'bg-blue-400' : 'bg-white/20'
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
          <div className="py-6 text-center text-xs text-[#94A3B8]">
            {loading ? 'Loading stops...' : 'No stops available.'}
          </div>
        ) : (
          <div className="space-y-1">
            {stopArrivals.map(({ stop, nearestVehicle, distanceMeters, etaLabel }) => (
              <button
                key={stop.id}
                type="button"
                onClick={() => onSelectStop(stop)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-left transition-colors hover:border-white/15 hover:bg-white/[0.05] cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-[#F8FAFC]">
                    {stop.shortName}
                  </div>
                  <div className="mt-0.5 truncate tabular-nums text-[11px] text-[#94A3B8]">
                    {nearestVehicle ? (
                      <>
                        <span className="font-mono text-[#F8FAFC]/80">
                          {nearestVehicle.vehicleNo}
                        </span>
                        {distanceMeters !== null ? ` · ${distanceMeters} m` : ''}
                      </>
                    ) : (
                      'No live vehicle'
                    )}
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-1 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 tabular-nums text-[10px] font-medium text-[#F8FAFC]">
                  <Clock size={11} strokeWidth={1.75} className="text-[#94A3B8]" />
                  <span>{etaLabel}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-2.5 border-t border-white/[0.06] pt-2 text-[10px] text-[#94A3B8]/70">
        Live data from mm.themint.space · 5s refresh
      </div>
    </div>
  );
}
