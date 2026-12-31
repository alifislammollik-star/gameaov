import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CornerDownLeft,
  Download,
  Gamepad2,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { Game } from '../types/game';
import type { GameStatsSummary } from '../lib/community';
import { formatNumber, getFallbackGradient, getSizeBadgeClass, smartSearchGames } from '../utils/catalog';
import type { TranslationStrings } from '../utils/i18n';
import { lockBodyScroll } from '../utils/scrollLock';

interface SearchModalProps {
  query: string;
  onQueryChange: (val: string) => void;
  allGames: Game[];
  topGames: Game[];
  savedSet: Set<number>;
  statsMap?: Record<number, GameStatsSummary>;
  t: TranslationStrings;
  onSelectGame: (game: Game) => void;
  onShowAllInGrid: (query: string) => void;
  onClose: () => void;
}

const QUICK_SEARCHES = [
  'GTA',
  'Need for Speed',
  'Call of Duty',
  'Red Dead',
  'Resident Evil',
  'Forza Horizon',
  'God of War',
  'FIFA',
];

export function SearchModal({
  query,
  onQueryChange,
  allGames,
  topGames,
  savedSet,
  statsMap,
  t,
  onSelectGame,
  onShowAllInGrid,
  onClose,
}: SearchModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isClosing, setIsClosing] = useState(false);

  const requestClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 180);
  };

  useEffect(() => {
    const unlock = lockBodyScroll();
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => {
      window.clearTimeout(focusTimer);
      unlock();
    };
  }, []);

  const resultsInfo = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        isSearch: false,
        total: topGames.length,
        items: topGames.slice(0, 8),
      };
    }
    const matched = smartSearchGames(allGames, trimmed);
    return {
      isSearch: true,
      total: matched.length,
      items: matched.slice(0, 14),
    };
  }, [query, allGames, topGames]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          resultsInfo.items.length > 0 ? (prev + 1) % resultsInfo.items.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          resultsInfo.items.length > 0
            ? (prev - 1 + resultsInfo.items.length) % resultsInfo.items.length
            : 0
        );
      } else if (e.key === 'Enter' && resultsInfo.items.length > 0) {
        const picked = resultsInfo.items[activeIndex];
        if (picked) {
          e.preventDefault();
          onSelectGame(picked);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resultsInfo.items, activeIndex, isClosing, onSelectGame]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-start justify-center bg-black/72 px-3 pt-[7vh] pb-6 backdrop-blur-md sm:px-6 sm:pt-[11vh] ${
        isClosing ? 'modal-backdrop-out' : 'modal-backdrop-in'
      }`}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search games"
    >
      <div
        className={`relative flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white/95 shadow-[0_32px_90px_-14px_rgba(0,0,0,0.85)] backdrop-blur-2xl dark:border-white/[0.12] dark:bg-[#0D0D14]/96 ${
          isClosing ? 'modal-panel-out' : 'modal-panel-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Ambient Accent Line */}
        <div
          className="pointer-events-none h-px w-full bg-gradient-to-r from-transparent via-orange-500/70 to-transparent"
          aria-hidden="true"
        />

        {/* Instant Search Input Header */}
        <div className="flex items-center gap-3 border-b border-zinc-200/80 px-4 py-3.5 dark:border-white/[0.08] sm:px-5 sm:py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/12 text-orange-500">
            <Search className="h-4 w-4" />
          </div>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="h-10 min-w-0 flex-1 bg-transparent text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-white dark:placeholder:text-zinc-500 sm:text-lg"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close search"
            className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-zinc-200/90 bg-zinc-100 px-2.5 text-[11px] font-semibold text-zinc-600 transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:border-orange-400/60 dark:hover:text-white"
          >
            <span className="hidden sm:inline">Esc</span>
            <X className="h-3.5 w-3.5 sm:hidden" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="max-h-[62vh] overflow-y-auto px-3 py-3 sm:px-4">
          {!resultsInfo.isSearch ? (
            <div className="space-y-4">
              {/* Quick Search Shortcuts */}
              <div className="px-1">
                <p className="mb-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  Quick Searches
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_SEARCHES.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        onQueryChange(term);
                        inputRef.current?.focus();
                      }}
                      className="rounded-lg border border-zinc-200/90 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:border-orange-500 hover:bg-orange-500 hover:text-white dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-orange-500 dark:hover:bg-orange-500 dark:hover:text-white"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>

              {/* Popular Instant Picks */}
              {resultsInfo.items.length > 0 && (
                <div>
                  <p className="mb-2 px-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Popular Right Now
                  </p>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {resultsInfo.items.map((game, idx) => (
                      <SearchResultRow
                        key={game.id}
                        game={game}
                        active={idx === activeIndex}
                        isSaved={savedSet.has(game.id)}
                        stats={statsMap?.[game.id]}
                        onHover={() => setActiveIndex(idx)}
                        onClick={() => onSelectGame(game)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : resultsInfo.items.length > 0 ? (
            <div>
              <p className="mb-2 px-2 text-[11px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
                {formatNumber(resultsInfo.total)} matching{' '}
                {resultsInfo.total === 1 ? 'game' : 'games'}
              </p>
              <ul className="space-y-1">
                {resultsInfo.items.map((game, idx) => (
                  <li key={game.id}>
                    <SearchResultRow
                      game={game}
                      active={idx === activeIndex}
                      isSaved={savedSet.has(game.id)}
                      stats={statsMap?.[game.id]}
                      onHover={() => setActiveIndex(idx)}
                      onClick={() => onSelectGame(game)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/10 text-orange-500">
                <Search className="h-5 w-5" />
              </div>
              <p className="font-display text-base font-bold text-zinc-900 dark:text-white">
                No games found
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Try a shorter keyword or shortcut like &ldquo;gta&rdquo;, &ldquo;nfs&rdquo;, or &ldquo;cod&rdquo;.
              </p>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 bg-zinc-50/85 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-white/[0.07] dark:bg-white/[0.025] dark:text-zinc-400">
          <div className="hidden items-center gap-3 sm:flex">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:bg-white/10 dark:text-zinc-300">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:bg-white/10 dark:text-zinc-300">
                <CornerDownLeft className="inline h-2.5 w-2.5" />
              </kbd>
              Open
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:bg-white/10 dark:text-zinc-300">
                Esc
              </kbd>
              Back
            </span>
          </div>

          {resultsInfo.isSearch && resultsInfo.total > 0 ? (
            <button
              type="button"
              onClick={() => onShowAllInGrid(query.trim())}
              className="ml-auto inline-flex items-center gap-1.5 font-semibold text-orange-600 transition-colors hover:text-orange-500 dark:text-orange-400"
            >
              <span>Show all {formatNumber(resultsInfo.total)} in grid</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="ml-auto text-[11px] text-zinc-400 dark:text-zinc-500">
              Back returns to your exact position
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function SearchResultRow({
  game,
  active,
  isSaved,
  stats,
  onHover,
  onClick,
}: {
  game: Game;
  active: boolean;
  isSaved: boolean;
  stats?: GameStatsSummary;
  onHover: () => void;
  onClick: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const rc = stats?.ratingCount ?? 0;
  const avg = rc > 0 && stats ? stats.ratingSum / rc : 0;

  return (
    <button
      type="button"
      onMouseEnter={onHover}
      onClick={onClick}
      className={`group flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-all ${
        active
          ? 'bg-orange-500/[0.12] ring-1 ring-orange-500/40 dark:bg-orange-500/[0.16]'
          : 'hover:bg-zinc-100/90 dark:hover:bg-white/[0.05]'
      }`}
    >
      <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-zinc-900 shadow-sm">
        {!imgFailed && game.imageUrl ? (
          <img
            src={game.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getFallbackGradient(game.id)}`}
          >
            <Gamepad2 className="h-4 w-4 text-orange-400" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate font-display text-sm font-bold text-zinc-900 dark:text-white">
            {game.title}
          </p>
          {isSaved && <Bookmark className="h-3 w-3 shrink-0 fill-orange-500 text-orange-500" />}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
          {game.size && (
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold leading-none ${getSizeBadgeClass(
                game.sizeMB,
                game.size
              )}`}
            >
              <Download className="h-2.5 w-2.5 shrink-0" />
              {game.size}
            </span>
          )}
          <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${rc > 0 ? 'text-yellow-500 dark:text-yellow-300' : 'text-zinc-400'}`}>
            <Star className={`h-3 w-3 ${rc > 0 ? 'fill-yellow-400 text-yellow-400' : 'text-zinc-400'}`} />
            {rc > 0 ? `${avg.toFixed(1)} (${rc})` : '—'}
          </span>
          {game.build && (
            <>
              <span aria-hidden="true">·</span>
              <span>Build {game.build}</span>
            </>
          )}
          {game.links.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {game.links.length} {game.links.length === 1 ? 'mirror' : 'mirrors'}
              </span>
            </>
          )}
        </div>
      </div>

      <ArrowRight
        className={`h-4 w-4 shrink-0 transition-transform ${
          active
            ? 'translate-x-0.5 text-orange-500'
            : 'text-zinc-300 group-hover:translate-x-0.5 group-hover:text-orange-500 dark:text-zinc-600'
        }`}
      />
    </button>
  );
}
