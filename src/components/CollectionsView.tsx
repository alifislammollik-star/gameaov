import { useMemo, useState } from 'react';
import { ArrowRight, Gamepad2, Layers, Search, X } from 'lucide-react';
import type { CollectionGroup, Game } from '../types/game';
import { getFallbackGradient } from '../utils/catalog';

interface CollectionsViewProps {
  collections: CollectionGroup[];
  onSelectCollection: (collection: CollectionGroup) => void;
}

export function CollectionsView({ collections, onSelectCollection }: CollectionsViewProps) {
  const [filterText, setFilterText] = useState('');

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return collections;
    return collections.filter(
      (col) =>
        col.name.toLowerCase().includes(q) ||
        col.games.some((g) => g.title.toLowerCase().includes(q))
    );
  }, [collections, filterText]);

  return (
    <section className="w-full px-3.5 py-6 sm:px-5 sm:py-10 lg:px-7 xl:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
            Franchise Collections
          </h2>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            {collections.length} series automatically grouped &amp; ordered chronologically. Click any collection to view every installment in serial order.
          </p>
        </div>

        <div className="relative w-full sm:w-72 shrink-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter series (e.g. GTA, Call of Duty)..."
            className="h-10 w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-8 text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#131318] dark:text-white"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              aria-label="Clear filter"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-orange-500"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/40 px-6 py-16 text-center dark:border-white/10 dark:bg-[#0F0F14]/50">
          <p className="font-display text-base font-bold text-zinc-800 dark:text-zinc-200">
            No matching series found
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Try searching for another franchise or clear the filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 min-[1800px]:grid-cols-6">
          {filtered.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => onSelectCollection(col)}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-left transition-all duration-200 hover:-translate-y-1 hover:border-orange-500/60 hover:shadow-[0_12px_28px_-10px_rgba(var(--gv-accent-rgb),0.32)] dark:border-white/[0.08] dark:bg-[#131318] dark:hover:border-orange-500/55"
            >
              <span
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-transparent via-orange-500 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                aria-hidden="true"
              />
              {/* Serial-ordered Preview Trio Strip */}
              <div className="relative grid h-40 grid-cols-3 gap-0.5 bg-zinc-950 overflow-hidden">
                {col.games.slice(0, 3).map((game, idx) => (
                  <div key={game.id} className="relative h-full w-full overflow-hidden">
                    <CollectionCover game={game} />
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white backdrop-blur-sm tabular-nums">
                      #{idx + 1}
                    </span>
                  </div>
                ))}
                <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md border border-orange-300/50 bg-orange-500/95 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white shadow tabular-nums">
                  <Layers className="h-2.5 w-2.5" />
                  {col.games.length}
                </span>
              </div>

              {/* Info Body */}
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                    {col.name}
                  </h3>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-500 mt-0.5" />
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {col.description}
                </p>
                <div className="mt-auto pt-3 flex items-center gap-2 text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
                  <span className="font-semibold text-orange-600 dark:text-orange-400">
                    {col.games.length} titles
                  </span>
                  {col.totalSizeGB > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{col.totalSizeGB} GB total</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function CollectionCover({ game }: { game: Game }) {
  const [failed, setFailed] = useState(false);
  if (!failed && game.imageUrl) {
    return (
      <img
        src={game.imageUrl}
        alt={game.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
    );
  }
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getFallbackGradient(game.id)} p-2 text-center`}
    >
      <Gamepad2 className="h-5 w-5 text-orange-400/70" />
    </div>
  );
}
