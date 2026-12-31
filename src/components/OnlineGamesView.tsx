import { useCallback, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Grid2x2,
  Hash,
  Play,
  Rocket,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  isArcadeMuted,
  readBestScores,
  saveBestScore,
  setArcadeMuted,
} from '../utils/arcadeAudio';
import { SnakeGame } from './arcade/SnakeGame';
import { SpaceShooterGame } from './arcade/SpaceShooterGame';
import { Game2048 } from './arcade/Game2048';
import { SkyHopperGame } from './arcade/SkyHopperGame';
import { MemoryGame } from './arcade/MemoryGame';
import { TicTacToeGame } from './arcade/TicTacToeGame';

type ArcadeGameId = 'snake' | 'space' | 'sky' | 'g2048' | 'memory' | 'tictactoe';
type ArcadeCategory = 'all' | 'action' | 'arcade' | 'puzzle';

interface ArcadeGameMeta {
  id: ArcadeGameId;
  title: string;
  category: Exclude<ArcadeCategory, 'all'>;
  description: string;
  controls: string;
  gradient: string;
  accent: string;
  badge: string;
  icon: typeof Zap;
  scoreLabel: string;
}

const ARCADE_GAMES: ArcadeGameMeta[] = [
  {
    id: 'space',
    title: 'Space Blaster',
    category: 'action',
    description: 'Blast enemy waves & meteors with auto-fire plasma, 3X shots, and shield orbs.',
    controls: 'Drag / Arrows / WASD',
    gradient: 'from-indigo-950 via-purple-950 to-zinc-950',
    accent: 'text-sky-300 border-sky-400/40 bg-sky-500/20',
    badge: 'Action Shooter',
    icon: Rocket,
    scoreLabel: 'Best',
  },
  {
    id: 'snake',
    title: 'Neon Snake',
    category: 'arcade',
    description: 'Smooth wall-wrapping cyberpunk snake with golden bonus orbs & particle bursts.',
    controls: 'Swipe / D-Pad / Arrows',
    gradient: 'from-emerald-950 via-teal-950 to-zinc-950',
    accent: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/20',
    badge: 'Classic Arcade',
    icon: Zap,
    scoreLabel: 'Best',
  },
  {
    id: 'sky',
    title: 'Sky Hopper',
    category: 'arcade',
    description: 'Fly a neon glider through glowing energy gates and earn Bronze to Diamond medals.',
    controls: 'Tap / Click / Space',
    gradient: 'from-sky-950 via-indigo-950 to-zinc-950',
    accent: 'text-amber-300 border-amber-400/40 bg-amber-500/20',
    badge: 'One-Tap Reflex',
    icon: Wind,
    scoreLabel: 'Gates',
  },
  {
    id: 'g2048',
    title: '2048 Neon',
    category: 'puzzle',
    description: 'Slide and merge matching glowing tiles with Undo support to hit the 2048 crown.',
    controls: 'Swipe / Arrows / WASD',
    gradient: 'from-orange-950 via-amber-950 to-zinc-950',
    accent: 'text-orange-300 border-orange-400/40 bg-orange-500/20',
    badge: 'Number Puzzle',
    icon: Hash,
    scoreLabel: 'Best',
  },
  {
    id: 'memory',
    title: 'Memory Blitz',
    category: 'puzzle',
    description: 'Match gaming icons fast with streak combos across 4×3 Easy and 4×4 Pro boards.',
    controls: 'Tap / Click',
    gradient: 'from-fuchsia-950 via-purple-950 to-zinc-950',
    accent: 'text-fuchsia-300 border-fuchsia-400/40 bg-fuchsia-500/20',
    badge: 'Brain Match',
    icon: Brain,
    scoreLabel: 'Best',
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe Arena',
    category: 'puzzle',
    description: 'Challenge an unbeatable Smart AI, Easy AI, or play 2-Player right on one screen.',
    controls: 'Tap / Click · 1P or 2P',
    gradient: 'from-rose-950 via-slate-950 to-zinc-950',
    accent: 'text-rose-300 border-rose-400/40 bg-rose-500/20',
    badge: 'AI & 2-Player',
    icon: Grid2x2,
    scoreLabel: 'X Wins',
  },
];

const CATEGORIES: { id: ArcadeCategory; label: string }[] = [
  { id: 'all', label: 'All (6)' },
  { id: 'action', label: 'Action' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'puzzle', label: 'Puzzle & AI' },
];

export function OnlineGamesView() {
  const [selectedId, setSelectedId] = useState<ArcadeGameId | null>(null);
  const [category, setCategory] = useState<ArcadeCategory>('all');
  const [bestScores, setBestScores] = useState<Record<string, number>>(() => readBestScores());
  const [muted, setMuted] = useState<boolean>(() => isArcadeMuted());
  const [resetSignal, setResetSignal] = useState(0);

  const selectedMeta = useMemo(
    () => ARCADE_GAMES.find((g) => g.id === selectedId) ?? null,
    [selectedId]
  );

  const visibleGames = useMemo(
    () =>
      category === 'all'
        ? ARCADE_GAMES
        : ARCADE_GAMES.filter((g) => g.category === category),
    [category]
  );

  const handleScore = useCallback((gameId: ArcadeGameId, score: number) => {
    const nextBest = saveBestScore(gameId, score);
    setBestScores((prev) =>
      (prev[gameId] ?? 0) >= nextBest ? prev : { ...prev, [gameId]: nextBest }
    );
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setArcadeMuted(next);
  };

  if (selectedMeta) {
    const currentBest = bestScores[selectedMeta.id] ?? 0;
    const Icon = selectedMeta.icon;

    return (
      <section className="w-full px-3.5 py-5 sm:px-5 sm:py-8 lg:px-7 xl:px-8">
        <div className="mx-auto max-w-4xl">
          {/* Play Stage Header */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#111118]/90">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-bold text-zinc-700 transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Games</span>
              </button>
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-500">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display truncate text-base font-extrabold text-zinc-900 dark:text-white sm:text-lg">
                    {selectedMeta.title}
                  </h2>
                  <p className="truncate text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Free Browser Play · {selectedMeta.controls}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                title={muted ? 'Sound Off' : 'Sound On'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200"
              >
                {muted ? <VolumeX className="h-4 w-4 text-rose-500" /> : <Volume2 className="h-4 w-4 text-emerald-500" />}
              </button>
              <button
                type="button"
                onClick={() => setResetSignal((n) => n + 1)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-500 px-3 text-xs font-extrabold text-white transition-colors hover:bg-orange-400 active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>

          {/* Interactive Play Canvas Container */}
          <div className="rounded-3xl border border-zinc-200/80 bg-white/85 p-4 shadow-xl backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0E0E15]/92 sm:p-6">
            {selectedMeta.id === 'snake' && (
              <SnakeGame
                bestScore={currentBest}
                onScore={(sc) => handleScore('snake', sc)}
                resetSignal={resetSignal}
              />
            )}
            {selectedMeta.id === 'space' && (
              <SpaceShooterGame
                bestScore={currentBest}
                onScore={(sc) => handleScore('space', sc)}
                resetSignal={resetSignal}
              />
            )}
            {selectedMeta.id === 'sky' && (
              <SkyHopperGame
                bestScore={currentBest}
                onScore={(sc) => handleScore('sky', sc)}
                resetSignal={resetSignal}
              />
            )}
            {selectedMeta.id === 'g2048' && (
              <Game2048
                bestScore={currentBest}
                onScore={(sc) => handleScore('g2048', sc)}
                resetSignal={resetSignal}
              />
            )}
            {selectedMeta.id === 'memory' && (
              <MemoryGame
                bestScore={currentBest}
                onScore={(sc) => handleScore('memory', sc)}
                resetSignal={resetSignal}
              />
            )}
            {selectedMeta.id === 'tictactoe' && (
              <TicTacToeGame
                bestScore={currentBest}
                onScore={(sc) => handleScore('tictactoe', sc)}
                resetSignal={resetSignal}
              />
            )}
          </div>

          {/* Quick Switch Strip to Jump Directly Between Online Games */}
          <div className="mt-6">
            <h3 className="font-display mb-3 text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Switch Online Game
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
              {ARCADE_GAMES.map((g) => {
                const GIcon = g.icon;
                const active = g.id === selectedMeta.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(g.id);
                      setResetSignal(0);
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-all ${
                      active
                        ? 'border-orange-500 bg-orange-500/15 text-orange-600 dark:text-orange-300'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-orange-500/50 dark:border-white/[0.08] dark:bg-[#13131b] dark:text-zinc-200'
                    }`}
                  >
                    <GIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{g.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full px-3.5 py-6 sm:px-5 sm:py-10 lg:px-7 xl:px-8">
      {/* Arcade Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-orange-500/30 bg-gradient-to-br from-[#16101c] via-[#101018] to-[#0a0a10] p-6 text-white shadow-2xl sm:p-8">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-orange-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/45 bg-orange-500/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-orange-300">
              <Sparkles className="h-3.5 w-3.5" />
              Instant Free Play · No Download
            </span>
            <h2 className="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Online Arcade
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-zinc-300">
              Fun, fast browser games powered directly by your device — zero waiting, smooth on both mobile touch and PC keyboard, with automatic high-score saves.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 text-xs font-bold text-white backdrop-blur-sm transition-colors hover:border-orange-400 hover:bg-white/[0.14]"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            <span>{muted ? 'SFX Off' : 'SFX On'}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`h-9 shrink-0 rounded-lg px-3.5 text-xs font-bold transition-all whitespace-nowrap ${
                category === cat.id
                  ? 'bg-orange-500 text-white shadow-[0_6px_16px_-6px_rgba(var(--gv-accent-rgb),0.8)]'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:border-orange-500/45 dark:border-white/[0.08] dark:bg-[#14141d] dark:text-zinc-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          100% Free · Instant HTML5 Games
        </span>
      </div>

      {/* Game Cards Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleGames.map((game) => {
          const Icon = game.icon;
          const best = bestScores[game.id] ?? 0;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => {
                setSelectedId(game.id);
                setResetSignal(0);
              }}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-orange-500/65 hover:shadow-[0_18px_36px_-14px_rgba(var(--gv-accent-rgb),0.4)] dark:border-white/[0.08] dark:bg-[#13131b]"
            >
              {/* Vibrant Vector Art Header */}
              <div className={`relative flex h-44 items-center justify-center overflow-hidden bg-gradient-to-br ${game.gradient}`}>
                <div className="gaming-bg-grid pointer-events-none absolute inset-0 opacity-35" aria-hidden="true" />
                <div
                  className="pointer-events-none absolute h-28 w-28 rounded-full bg-white/10 blur-2xl transition-transform duration-300 group-hover:scale-125"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white shadow-2xl backdrop-blur-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                  <Icon className="h-10 w-10" />
                </div>

                <span className={`absolute top-3 left-3 rounded-md border px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide backdrop-blur-sm ${game.accent}`}>
                  {game.badge}
                </span>
                {best > 0 && (
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md border border-yellow-300/50 bg-black/70 px-2 py-1 text-[10px] font-extrabold text-yellow-300 backdrop-blur-sm tabular-nums">
                    <Trophy className="h-3 w-3" />
                    {game.scoreLabel}: {best}
                  </span>
                )}
              </div>

              {/* Card Body */}
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-display text-lg font-extrabold text-zinc-900 transition-colors group-hover:text-orange-600 dark:text-white dark:group-hover:text-orange-400">
                  {game.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {game.description}
                </p>

                <div className="mt-4 flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-white/[0.06]">
                  <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    {game.controls}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-sm transition-transform group-hover:scale-105">
                    <Play className="h-3 w-3 fill-current" />
                    Play
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
