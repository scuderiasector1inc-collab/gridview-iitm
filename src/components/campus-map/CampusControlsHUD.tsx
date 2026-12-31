import { Bus, Eye, Layers, MapPin, Navigation, RotateCcw, Tag } from 'lucide-react';
import type { LabelMode, ViewMode } from './types';

interface CampusControlsHUDProps {
  title: string;
  viewMode: ViewMode;
  labelMode: LabelMode;
  labeledCount: number;
  navigatorOpen: boolean;
  hasActiveRoute: boolean;
  transitOpen: boolean;
  transitCount: number;
  stopsVisible: boolean;
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeLabelMode: (mode: LabelMode) => void;
  onToggleNavigator: () => void;
  onToggleTransit: () => void;
  onToggleStops: () => void;
  onResetCamera: () => void;
}

/**
 * Sleek dark-themed floating HUD containing the campus badge,
 * bottom-center Aerial / Street View toggle, explicit Names ON/OFF toggle
 * (with Major / All detail switcher), Navigate button, Public Transport toggle, Stops filter, and Reset action.
 */
export function CampusControlsHUD({
  title,
  viewMode,
  labelMode,
  navigatorOpen,
  hasActiveRoute,
  transitOpen,
  transitCount,
  stopsVisible,
  onChangeViewMode,
  onChangeLabelMode,
  onToggleNavigator,
  onToggleTransit,
  onToggleStops,
  onResetCamera,
}: CampusControlsHUDProps) {
  const namesOn = labelMode !== 'off';

  return (
    <>
      {/* Top-left minimal title box */}
      <div className="pointer-events-none fixed left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 sm:left-4 sm:top-4">
        <div className="rounded-xl border border-slate-700/60 bg-slate-900/85 px-2.5 py-2 shadow-lg shadow-slate-950/50 backdrop-blur-md sm:px-3.5">
          <h1 className="whitespace-nowrap text-xs font-bold tracking-wide text-slate-100 sm:text-sm">
            {title}
          </h1>
        </div>
      </div>

      {/* Bottom-center floating View Mode + Names Toggle + Navigate + Buses + Stops pill */}
      <div className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex w-full max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col items-center gap-2 sm:bottom-4 sm:w-auto">
        <div className="no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-slate-700/60 bg-slate-900/90 p-1.5 shadow-2xl shadow-slate-950/60 backdrop-blur-md">
          <button
            type="button"
            onClick={() => onChangeViewMode('aerial')}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold tracking-wide transition-all cursor-pointer ${
              viewMode === 'aerial'
                ? 'bg-sky-500 text-slate-950 shadow-sm shadow-sky-400/30'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>Aerial</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode('street')}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold tracking-wide transition-all cursor-pointer ${
              viewMode === 'street'
                ? 'bg-sky-500 text-slate-950 shadow-sm shadow-sky-400/30'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5 shrink-0" />
            <span>Street</span>
          </button>

          <div className="mx-0.5 h-5 w-px bg-slate-700/70" />

          {/* Clear, unmistakable Building Names ON / OFF toggle */}
          <button
            type="button"
            onClick={() => onChangeLabelMode(namesOn ? 'off' : 'major')}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold tracking-wide transition-all sm:px-3 cursor-pointer ${
              namesOn
                ? 'bg-slate-800 text-sky-300 ring-1 ring-sky-400/40 hover:bg-slate-700'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <Tag className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{namesOn ? 'ON' : 'OFF'}</span>
            <span className="hidden sm:inline">Names: {namesOn ? 'ON' : 'OFF'}</span>
          </button>

          {/* Optional Major / All switch when labels are ON */}
          {namesOn && (
            <button
              type="button"
              onClick={() => onChangeLabelMode(labelMode === 'major' ? 'all' : 'major')}
              title="Switch between curated major landmarks and all building names"
              className="hidden shrink-0 items-center whitespace-nowrap rounded-xl border border-slate-700/70 bg-slate-950/60 px-2.5 py-2 text-[11px] font-semibold text-slate-300 transition-colors hover:border-sky-400/40 hover:text-white sm:flex cursor-pointer"
            >
              {labelMode === 'major' ? 'Major' : 'All'}
            </button>
          )}

          <div className="mx-0.5 h-5 w-px bg-slate-700/70" />

          {/* Campus Navigator trigger */}
          <button
            type="button"
            onClick={onToggleNavigator}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold tracking-wide transition-all cursor-pointer ${
              navigatorOpen || hasActiveRoute
                ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-400/30'
                : 'text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200'
            }`}
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" />
            <span>Navigate</span>
          </button>

          {/* Live Public Transport (buses & e-carts) trigger */}
          <button
            type="button"
            onClick={onToggleTransit}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold tracking-wide transition-all cursor-pointer ${
              transitOpen
                ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-400/30'
                : 'text-amber-300 hover:bg-amber-500/15 hover:text-amber-200'
            }`}
          >
            <Bus className="h-3.5 w-3.5 shrink-0" />
            <span>Buses</span>
            {transitCount > 0 && (
              <span
                className={`rounded px-1 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                  transitOpen ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {transitCount}
              </span>
            )}
          </button>

          {/* Toggle official Bus & E-Cart stop pins */}
          <button
            type="button"
            onClick={onToggleStops}
            title={stopsVisible ? 'Hide official bus & E-cart stops' : 'Show official bus & E-cart stops'}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-all cursor-pointer ${
              stopsVisible
                ? 'bg-slate-800 text-amber-300 ring-1 ring-amber-400/35 hover:bg-slate-700'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Stops</span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            title="Reset camera overview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-all hover:bg-slate-800/80 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Minimal contextual control hint */}
        <div className="hidden whitespace-nowrap rounded-full border border-slate-800/80 bg-slate-950/65 px-3.5 py-1 text-[10px] font-medium tracking-wide text-slate-400 backdrop-blur-sm md:block">
          {viewMode === 'aerial'
            ? 'Drag to orbit · Right-drag to pan · Scroll to zoom · Click building to inspect or navigate'
            : 'Click ground/road to glide · Drag to look · WASD / Arrows to walk · Shift to sprint'}
        </div>
      </div>
    </>
  );
}
