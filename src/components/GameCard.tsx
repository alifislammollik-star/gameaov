import { useEffect, useState } from 'react';
import { Bookmark, ChevronRight, Download, Gamepad2, Lock, Star, Unlock } from 'lucide-react';
import type { Game } from '../types/game';
import type { GameStatsSummary } from '../lib/community';
import { formatPrice } from '../lib/payments';
import { getFallbackGradient, getSizeBadgeClass } from '../utils/catalog';

interface GameCardProps {
  game: Game;
  isSaved: boolean;
  isUnlocked?: boolean;
  stats?: GameStatsSummary;
  onSelect: (game: Game) => void;
  onToggleSave: (gameId: number) => void;
  highlightSize?: boolean;
  isRevealed?: boolean;
  serialBadge?: string;
}

export function GameCard({
  game,
  isSaved,
  isUnlocked = false,
  stats,
  onSelect,
  onToggleSave,
  isRevealed = true,
  serialBadge,
}: GameCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [game.imageUrl]);

  const ratingCount = stats?.ratingCount ?? 0;
  const ratingAvg = ratingCount > 0 && stats ? stats.ratingSum / ratingCount : 0;
  const downloadCount = stats?.downloads ?? 0;

  return (
    <article
      className={`group relative flex aspect-[3/4] flex-col overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-900 shadow-sm transition-all duration-200 ease-out hover:-translate-y-1 hover:border-orange-500/60 hover:shadow-[0_14px_34px_-10px_rgba(var(--gv-accent-rgb),0.42)] dark:border-white/[0.08] dark:bg-[#101015] dark:hover:border-orange-500/55 ${
        isRevealed
          ? 'card-reveal'
          : 'pointer-events-none opacity-0 translate-y-6'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(game)}
        className="relative h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
        aria-label={`View details for ${game.title}`}
      >
        {/* Hover Top Accent Hairline & Diagonal Sheen */}
        <span
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-transparent via-orange-500 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          aria-hidden="true"
        />
        <span
          className="sheen-sweep pointer-events-none absolute inset-y-0 left-0 z-10 w-1/2 bg-gradient-to-r from-transparent via-white/15 to-transparent"
          aria-hidden="true"
        />
        {/* Cover Image or Resilient Typographic Fallback */}
        {!imgFailed && game.imageUrl ? (
          <img
            src={game.imageUrl}
            alt={game.title}
            loading="eager"
            decoding="sync"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div
            className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${getFallbackGradient(game.id)} p-4 text-center`}
          >
            <div className="gaming-bg-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
            <div className="relative z-10 mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-orange-400">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <p className="font-display relative z-10 line-clamp-3 text-sm font-bold leading-snug text-zinc-100">
              {game.title}
            </p>
            <span className="relative z-10 mt-2 text-[11px] font-medium tabular-nums text-zinc-400">
              #{String(game.id).padStart(4, '0')}
            </span>
          </div>
        )}

        {/* Top-left optional series order badge, file size & premium lock/price badge */}
        <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
          {serialBadge && (
            <div className="flex items-center rounded-md border border-orange-300/60 bg-orange-500/95 px-2 py-0.5 text-[10px] font-extrabold leading-none tracking-wide text-white shadow-md backdrop-blur-sm tabular-nums">
              {serialBadge}
            </div>
          )}
          {game.isPremium && (
            <div
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-extrabold leading-none tabular-nums shadow-md backdrop-blur-sm ${
                isUnlocked
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'bg-yellow-400 text-zinc-950 ring-1 ring-yellow-200/80'
              }`}
            >
              {isUnlocked ? (
                <>
                  <Unlock className="h-3 w-3 shrink-0" />
                  <span>Unlocked</span>
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>{formatPrice(game.price, game.currency)}</span>
                </>
              )}
            </div>
          )}
          {game.size && (
            <div
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold leading-none tabular-nums shadow-sm backdrop-blur-sm ${getSizeBadgeClass(
                game.sizeMB,
                game.size
              )}`}
            >
              <Download className="h-3 w-3 shrink-0" />
              <span>{game.size}</span>
            </div>
          )}
        </div>

        {/* Measured Bottom Contrast Scrim + Rating, Downloads, Title & Arrow */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 pt-16 pb-3">
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-medium tabular-nums text-zinc-300">
                <span
                  className={`inline-flex items-center gap-0.5 font-bold ${
                    ratingCount > 0 ? 'text-yellow-300' : 'text-zinc-400'
                  }`}
                  title={ratingCount > 0 ? `Rated ${ratingAvg.toFixed(1)} out of 5 (${ratingCount})` : 'No ratings yet'}
                >
                  <Star className={`h-2.5 w-2.5 ${ratingCount > 0 ? 'fill-yellow-400 text-yellow-400' : 'text-zinc-400'}`} />
                  <span>{ratingCount > 0 ? ratingAvg.toFixed(1) : '—'}</span>
                  {ratingCount > 0 && <span className="font-normal text-zinc-400">({ratingCount})</span>}
                </span>
                {downloadCount > 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 font-semibold text-emerald-300"
                    title={`${downloadCount} downloads`}
                  >
                    <span>·</span>
                    <Download className="h-2.5 w-2.5" />
                    <span>{downloadCount}</span>
                  </span>
                )}
                {(game.build || game.links.length > 1) && (
                  <span className="truncate text-zinc-400">
                    {game.build ? `· v${game.build}` : ''}
                    {game.links.length > 1 ? ` · ${game.links.length}m` : ''}
                  </span>
                )}
              </div>
              <h3 className="font-display mt-0.5 line-clamp-2 text-[13px] font-bold leading-tight uppercase tracking-tight text-white">
                {game.title}
              </h3>
            </div>
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors duration-200 group-hover:border-orange-500 group-hover:bg-orange-500"
              aria-hidden="true"
            >
              <ChevronRight className="h-4 w-4" />
            </span>
          </div>
        </div>
      </button>

      {/* Top-right Bookmark button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSave(game.id);
        }}
        title={isSaved ? 'Remove bookmark' : 'Save game'}
        aria-label={isSaved ? `Remove ${game.title} from saved` : `Save ${game.title}`}
        className={`absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md border backdrop-blur-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
          isSaved
            ? 'border-orange-400 bg-orange-500 text-white opacity-100'
            : 'border-white/15 bg-black/65 text-zinc-200 opacity-85 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-orange-500 hover:border-orange-400 hover:text-white'
        }`}
      >
        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
      </button>
    </article>
  );
}
