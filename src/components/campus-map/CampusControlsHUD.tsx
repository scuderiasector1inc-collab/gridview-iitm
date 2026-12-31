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
 * Restrained monochrome dark-mode HUD (`#0B0F17/90`, `1px solid rgba(255,255,255,0.08)`):
 * - Minimal top-left title box (`IIT Madras GridView`)
 * - Compact single-accent segmented bottom toolbar
 * - Subtle borderless helper caption underneath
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

  const activeBtn = 'bg-[#F8FAFC] text-[#0B0F17] shadow-sm';
  const idleBtn = 'text-[#94A3B8] hover:bg-white/5 hover:text-[#F8FAFC]';

  return (
    <>
      {/* Top-left minimal title box */}
      <div className="pointer-events-none fixed left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 sm:left-4 sm:top-4">
        <div className="rounded-lg border border-white/[0.08] bg-[#0B0F17]/90 px-3 py-2 backdrop-blur-md">
          <h1 className="whitespace-nowrap text-xs font-semibold tracking-tight text-[#F8FAFC] sm:text-sm">
            {title}
          </h1>
        </div>
      </div>

      {/* Bottom-center compact segmented toolbar */}
      <div className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex w-full max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-4 sm:w-auto">
        <div className="no-scrollbar pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0B0F17]/90 p-1 shadow-2xl shadow-black/40 backdrop-blur-md">
          {/* View Mode segment */}
          <button
            type="button"
            onClick={() => onChangeViewMode('aerial')}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              viewMode === 'aerial' ? activeBtn : idleBtn
            }`}
          >
            <Layers size={15} strokeWidth={1.75} className="shrink-0" />
            <span>Aerial</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeViewMode('street')}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              viewMode === 'street' ? activeBtn : idleBtn
            }`}
          >
            <Eye size={15} strokeWidth={1.75} className="shrink-0" />
            <span>Street</span>
          </button>

          <div className="mx-1 h-4 w-px shrink-0 bg-white/10" />

          {/* Labels toggle + subtle Major/All switcher */}
          <button
            type="button"
            onClick={() => onChangeLabelMode(namesOn ? 'off' : 'major')}
            title="Toggle building names"
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              namesOn ? 'bg-white/10 text-[#F8FAFC]' : idleBtn
            }`}
          >
            <Tag size={15} strokeWidth={1.75} className="shrink-0" />
            <span className="hidden sm:inline">Labels</span>
          </button>

          {namesOn && (
            <button
              type="button"
              onClick={() => onChangeLabelMode(labelMode === 'major' ? 'all' : 'major')}
              title="Switch between major landmarks and all building names"
              className="hidden shrink-0 items-center whitespace-nowrap rounded-md px-2 py-1.5 text-[11px] font-medium text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] sm:flex cursor-pointer"
            >
              {labelMode === 'major' ? 'Major' : 'All'}
            </button>
          )}

          {/* Stops toggle */}
          <button
            type="button"
            onClick={onToggleStops}
            title={stopsVisible ? 'Hide bus & E-cart stops' : 'Show bus & E-cart stops'}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              stopsVisible ? 'bg-white/10 text-[#F8FAFC]' : idleBtn
            }`}
          >
            <MapPin size={15} strokeWidth={1.75} className="shrink-0" />
            <span className="hidden sm:inline">Stops</span>
          </button>

          <div className="mx-1 h-4 w-px shrink-0 bg-white/10" />

          {/* Navigator trigger */}
          <button
            type="button"
            onClick={onToggleNavigator}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              navigatorOpen || hasActiveRoute ? activeBtn : idleBtn
            }`}
          >
            <Navigation size={15} strokeWidth={1.75} className="shrink-0" />
            <span>Navigate</span>
          </button>

          {/* Live Buses trigger */}
          <button
            type="button"
            onClick={onToggleTransit}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              transitOpen ? activeBtn : idleBtn
            }`}
          >
            <Bus size={15} strokeWidth={1.75} className="shrink-0" />
            <span>Buses</span>
            {transitCount > 0 && (
              <span
                className={`tabular-nums rounded px-1 py-0.5 text-[10px] font-medium leading-none ${
                  transitOpen ? 'bg-black/15 text-[#0B0F17]' : 'bg-white/10 text-[#F8FAFC]'
                }`}
              >
                {transitCount}
              </span>
            )}
          </button>

          <div className="mx-0.5 h-4 w-px shrink-0 bg-white/10" />

          <button
            type="button"
            onClick={onResetCamera}
            title="Reset view"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
          >
            <RotateCcw size={15} strokeWidth={1.75} />
          </button>
        </div>

        {/* Toned-down borderless helper caption */}
        <p className="hidden whitespace-nowrap text-[11px] text-white/40 md:block">
          {viewMode === 'aerial'
            ? 'Drag to orbit · Right-drag to pan · Scroll to zoom · Click any building or stop'
            : 'Click road to move · Drag to look · WASD or Arrow keys to walk along roads'}
        </p>
      </div>
    </>
  );
}
