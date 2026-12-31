import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Search, X } from 'lucide-react';
import { formatHeight, formatLevels, getCategoryBadgeClass } from './metadata';
import type { ResolvedBuilding } from './types';

interface SearchOverlayProps {
  buildings: ResolvedBuilding[];
  selectedBuildingId: string | null;
  resetSignal?: number;
  onSelectBuilding: (building: ResolvedBuilding) => void;
}

/**
 * Compact top-right search bar overlay to jump directly to any named building
 * (e.g., Mandakini, NAC-1, Himalaya Mess).
 */
export function SearchOverlay({
  buildings,
  selectedBuildingId,
  resetSignal = 0,
  onSelectBuilding,
}: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      // Show top major landmarks/hostels/academic blocks when focused with empty query
      return [...buildings]
        .sort((a, b) => b.labelPriority - a.labelPriority)
        .slice(0, 8);
    }

    return buildings
      .filter((b) => {
        const hay = `${b.name} ${b.category} ${b.rawCategory} ${b.id}`.toLowerCase();
        return hay.includes(trimmed);
      })
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(trimmed) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(trimmed) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        return b.labelPriority - a.labelPriority;
      })
      .slice(0, 12);
  }, [buildings, query]);

  // Reset highlighted dropdown row when query changes
  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Clear input when user hits Reset camera
  useEffect(() => {
    if (resetSignal > 0) {
      setQuery('');
      setIsOpen(false);
    }
  }, [resetSignal]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Global "/" shortcut to focus building search quickly
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName.toLowerCase() !== 'input' &&
        document.activeElement?.tagName.toLowerCase() !== 'textarea'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleSelect = (building: ResolvedBuilding) => {
    setQuery(building.name);
    setIsOpen(false);
    inputRef.current?.blur();
    onSelectBuilding(building);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30 w-[calc(100vw-11.75rem)] max-w-[14rem] sm:right-4 sm:top-4 sm:w-72 sm:max-w-none"
    >
      <div className="relative flex items-center rounded-xl border border-slate-700/60 bg-slate-900/85 shadow-lg shadow-slate-950/50 backdrop-blur-md transition-colors focus-within:border-sky-400/70 focus-within:ring-2 focus-within:ring-sky-500/20">
        <Search className="pointer-events-none ml-2.5 h-3.5 w-3.5 shrink-0 text-slate-400 sm:ml-3 sm:h-4 sm:w-4" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search campus..."
          aria-label="Search campus buildings"
          className="w-full bg-transparent px-2 py-2 text-xs font-medium text-slate-100 placeholder-slate-400 focus:outline-none sm:px-2.5 sm:py-2.5"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="mr-2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="mr-2.5 hidden rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline">
            /
          </kbd>
        )}
      </div>

      {/* Dropdown results */}
      {isOpen && (
        <div className="campus-scroll mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-700/60 bg-slate-900/92 p-1.5 shadow-2xl shadow-slate-950/70 backdrop-blur-md">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-1 py-6 text-center text-xs text-slate-400">
              <Building2 className="h-4 w-4 text-slate-500" />
              <span>
                {buildings.length === 0
                  ? 'No named buildings loaded yet'
                  : `No matches for "${query}"`}
              </span>
            </div>
          ) : (
            <>
              {!query.trim() && (
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Major Campus Locations
                </div>
              )}
              {results.map((building, index) => {
                const isActive = index === activeIndex;
                const isSelected = building.id === selectedBuildingId;
                return (
                  <button
                    key={building.id}
                    type="button"
                    onClick={() => handleSelect(building)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-800/90 text-white'
                        : isSelected
                          ? 'bg-sky-500/15 text-sky-200'
                          : 'text-slate-200 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">
                        {building.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                        <span>{formatHeight(building.height)}</span>
                        {building.levels !== null && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span>{formatLevels(building.levels)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${getCategoryBadgeClass(
                        building.category
                      )}`}
                    >
                      {building.category}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
