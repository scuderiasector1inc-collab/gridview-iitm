import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Search, X } from 'lucide-react';
import { formatHeight, formatLevels } from './metadata';
import type { ResolvedBuilding } from './types';

interface SearchOverlayProps {
  buildings: ResolvedBuilding[];
  selectedBuildingId: string | null;
  resetSignal?: number;
  onSelectBuilding: (building: ResolvedBuilding) => void;
}

/**
 * Minimal dark-mode top-right search bar (`#0B0F17/90`, `border-white/[0.08]`)
 * with keyboard navigation (`/` to focus, arrows, Enter, Esc).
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

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (resetSignal > 0) {
      setQuery('');
      setIsOpen(false);
    }
  }, [resetSignal]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
      <div className="relative flex items-center rounded-lg border border-white/[0.08] bg-[#0B0F17]/90 backdrop-blur-md transition-colors focus-within:border-white/25">
        <Search size={15} strokeWidth={1.75} className="pointer-events-none ml-3 shrink-0 text-[#94A3B8]" />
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
          className="w-full bg-transparent px-2.5 py-2 text-xs font-medium text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none sm:py-2.5"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="mr-2 rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-[#F8FAFC] cursor-pointer"
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        ) : (
          <kbd className="mr-2.5 hidden rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8] sm:inline">
            /
          </kbd>
        )}
      </div>

      {isOpen && (
        <div className="campus-scroll mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0B0F17]/95 p-1 shadow-2xl shadow-black/50 backdrop-blur-md">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-1 py-6 text-center text-xs text-[#94A3B8]">
              <Building2 size={16} strokeWidth={1.75} className="text-white/30" />
              <span>
                {buildings.length === 0
                  ? 'No locations loaded'
                  : `No matches for "${query}"`}
              </span>
            </div>
          ) : (
            <>
              {!query.trim() && (
                <div className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]/70">
                  Major Locations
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
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isActive || isSelected
                        ? 'bg-white/10 text-[#F8FAFC]'
                        : 'text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium">{building.name}</div>
                      {(building.height !== null || building.levels !== null) && (
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums text-[#94A3B8]">
                          <span>{formatHeight(building.height)}</span>
                          {building.levels !== null && (
                            <>
                              <span className="text-white/20">·</span>
                              <span>{formatLevels(building.levels)}</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[#94A3B8]">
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
