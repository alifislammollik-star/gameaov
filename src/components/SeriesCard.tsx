import { useState } from 'react';
import { ChevronRight, Gamepad2, Layers } from 'lucide-react';
import type { CollectionGroup, Game } from '../types/game';
import { getFallbackGradient } from '../utils/catalog';

interface SeriesCardProps {
  collection: CollectionGroup;
  onSelect: (collection: CollectionGroup) => void;
}

export function SeriesCard({ collection, onSelect }: SeriesCardProps) {
  const previewGames = collection.games.slice(0, 4);
  const heroGame = previewGames.find((g) => g.imageUrl) ?? previewGames[0];
  const sideGames = previewGames.filter((g) => g.id !== heroGame?.id).slice(0, 3);

  return (
    <article className="group relative aspect-[3/4] flex flex-col">
      {/* Stacked back cards signaling multiple games inside */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 inset-x-3 h-4 rounded-t-xl border border-zinc-300/70 bg-zinc-200/80 transition-transform duration-200 group-hover:-translate-y-0.5 dark:border-white/[0.12] dark:bg-zinc-800/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-1 inset-x-1.5 h-4 rounded-t-xl border border-zinc-300/90 bg-zinc-100/90 transition-transform duration-200 group-hover:-translate-y-0.5 dark:border-white/[0.15] dark:bg-[#1a1a22]"
      />

      <button
        type="button"
        onClick={() => onSelect(collection)}
        aria-label={`Open ${collection.name} series (${collection.games.length} games)`}
        className="relative z-10 flex h-full w-full flex-col overflow-hidden rounded-xl border border-orange-500/35 bg-zinc-950 text-left shadow-sm transition-all duration-200 ease-out hover:-translate-y-1 hover:border-orange-500/80 hover:shadow-[0_14px_34px_-10px_rgba(var(--gv-accent-rgb),0.48)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500 dark:border-orange-500/30 dark:bg-[#101015]"
      >
        {/* Top Accent Line */}
        <span
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500 opacity-85"
          aria-hidden="true"
        />

        {/* Cover Collage: Hero cover + bottom mini strip of next installments */}
        <div className="relative h-full w-full overflow-hidden">
          {heroGame && <CoverTile game={heroGame} className="h-full w-full" />}

          {/* Mini Serial Preview Strip floating above bottom scrim */}
          {sideGames.length > 0 && (
            <div className="pointer-events-none absolute inset-x-2.5 bottom-[74px] z-10 flex items-center gap-1.5">
              {sideGames.map((g, idx) => (
                <div
                  key={g.id}
                  className="relative h-12 w-9 shrink-0 overflow-hidden rounded-md border border-white/35 bg-zinc-900 shadow-md ring-1 ring-black/40"
                >
                  <CoverTile game={g} className="h-full w-full" />
                  <span className="absolute bottom-0 inset-x-0 bg-black/75 py-0.5 text-center text-[8px] font-bold leading-none text-white tabular-nums">
                    #{idx + 2}
                  </span>
                </div>
              ))}
              {collection.games.length > 4 && (
                <span className="flex h-12 min-w-[28px] items-center justify-center rounded-md border border-white/25 bg-black/75 px-1.5 text-[10px] font-extrabold text-orange-300 backdrop-blur-sm tabular-nums">
                  +{collection.games.length - 4}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-left Series Count Badge */}
        <div className="absolute top-2.5 left-2.5 z-20 flex flex-col items-start gap-1">
          <div className="inline-flex items-center gap-1 rounded-md border border-orange-300/60 bg-gradient-to-r from-orange-600 to-amber-500 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide leading-none text-white shadow-md tabular-nums">
            <Layers className="h-3 w-3 shrink-0" />
            <span>Series · {collection.games.length}</span>
          </div>
        </div>

        {/* Bottom Scrim + Title & Total Size */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end bg-gradient-to-t from-black/95 via-black/82 to-transparent px-3 pt-20 pb-3">
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tabular-nums text-orange-300">
                <span>{collection.games.length} games</span>
                {collection.totalSizeGB > 0 && (
                  <>
                    <span className="text-zinc-500" aria-hidden="true">·</span>
                    <span className="text-zinc-300">{collection.totalSizeGB} GB</span>
                  </>
                )}
              </div>
              <h3 className="font-display mt-0.5 line-clamp-2 text-[13px] font-extrabold leading-tight uppercase tracking-tight text-white">
                {collection.name}
              </h3>
            </div>
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-orange-400/70 bg-orange-500 text-white transition-transform duration-200 group-hover:scale-105"
              aria-hidden="true"
            >
              <ChevronRight className="h-4 w-4" />
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}

function CoverTile({ game, className }: { game: Game; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!failed && game.imageUrl) {
    return (
      <img
        src={game.imageUrl}
        alt={game.title}
        loading="eager"
        decoding="sync"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className ?? ''} object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]`}
      />
    );
  }
  return (
    <div
      className={`flex items-center justify-center bg-gradient-to-br ${getFallbackGradient(game.id)} p-2 text-center ${className ?? ''}`}
    >
      <Gamepad2 className="h-5 w-5 text-orange-400/70" />
    </div>
  );
}
