import { useCallback, useEffect, useState } from 'react';
import {
  Crosshair,
  Crown,
  Flame,
  Gamepad2,
  Gem,
  Rocket,
  RotateCcw,
  Shield,
  Zap,
} from 'lucide-react';
import { playArcadeSfx } from '../../utils/arcadeAudio';

interface MemoryGameProps {
  bestScore: number;
  onScore: (score: number) => void;
  resetSignal: number;
}

const ICONS = [
  { id: 'flame', icon: Flame, color: 'text-orange-400' },
  { id: 'zap', icon: Zap, color: 'text-yellow-400' },
  { id: 'rocket', icon: Rocket, color: 'text-sky-400' },
  { id: 'crown', icon: Crown, color: 'text-amber-300' },
  { id: 'gem', icon: Gem, color: 'text-fuchsia-400' },
  { id: 'shield', icon: Shield, color: 'text-emerald-400' },
  { id: 'target', icon: Crosshair, color: 'text-rose-400' },
  { id: 'pad', icon: Gamepad2, color: 'text-indigo-400' },
];

interface CardItem {
  uid: number;
  pairId: string;
  flipped: boolean;
  matched: boolean;
}

function createDeck(pairs: number): CardItem[] {
  const chosen = ICONS.slice(0, pairs);
  const deck = [...chosen, ...chosen].map((c, idx) => ({
    uid: idx + Math.random(),
    pairId: c.id,
    flipped: false,
    matched: false,
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function MemoryGame({ bestScore, onScore, resetSignal }: MemoryGameProps) {
  const [pairs, setPairs] = useState<6 | 8>(8);
  const [cards, setCards] = useState<CardItem[]>(() => createDeck(8));
  const [picked, setPicked] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [combo, setCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [locked, setLocked] = useState(false);

  const allMatched = cards.length > 0 && cards.every((c) => c.matched);

  const restart = useCallback((nextPairs: 6 | 8) => {
    setPairs(nextPairs);
    setCards(createDeck(nextPairs));
    setPicked([]);
    setMoves(0);
    setCombo(0);
    setScore(0);
    setSeconds(0);
    setLocked(false);
  }, []);

  useEffect(() => {
    if (resetSignal > 0) restart(pairs);
  }, [resetSignal, pairs, restart]);

  useEffect(() => {
    if (allMatched || moves === 0) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [allMatched, moves]);

  const handleFlip = (index: number) => {
    if (locked || allMatched) return;
    const target = cards[index];
    if (!target || target.flipped || target.matched) return;

    playArcadeSfx('flip');
    const nextCards = cards.map((c, i) => (i === index ? { ...c, flipped: true } : c));
    const nextPicked = [...picked, index];
    setCards(nextCards);
    setPicked(nextPicked);

    if (nextPicked.length === 2) {
      setMoves((m) => m + 1);
      const [i1, i2] = nextPicked;
      const c1 = nextCards[i1];
      const c2 = nextCards[i2];
      if (c1.pairId === c2.pairId) {
        const nextCombo = combo + 1;
        const gained = 100 * nextCombo;
        const nextScore = score + gained;
        setCombo(nextCombo);
        setScore(nextScore);
        playArcadeSfx('bonus');
        const matchedDeck = nextCards.map((c, i) =>
          i === i1 || i === i2 ? { ...c, matched: true } : c
        );
        setCards(matchedDeck);
        setPicked([]);
        if (matchedDeck.every((c) => c.matched)) {
          const finalScore = nextScore + Math.max(0, 300 - seconds * 3);
          setScore(finalScore);
          onScore(finalScore);
          playArcadeSfx('win');
        } else {
          onScore(nextScore);
        }
      } else {
        setCombo(0);
        setLocked(true);
        window.setTimeout(() => {
          setCards((curr) =>
            curr.map((c, i) => (i === i1 || i === i2 ? { ...c, flipped: false } : c))
          );
          setPicked([]);
          setLocked(false);
        }, 620);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[420px] flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => restart(6)}
            className={`rounded-lg border px-2.5 py-1 transition-colors ${
              pairs === 6
                ? 'border-fuchsia-500 bg-fuchsia-500 text-white'
                : 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300'
            }`}
          >
            4×3 Easy
          </button>
          <button
            type="button"
            onClick={() => restart(8)}
            className={`rounded-lg border px-2.5 py-1 transition-colors ${
              pairs === 8
                ? 'border-fuchsia-500 bg-fuchsia-500 text-white'
                : 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300'
            }`}
          >
            4×4 Pro
          </button>
        </div>
        <span className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 py-1 text-fuchsia-600 dark:text-fuchsia-300">
          Score: {score}
        </span>
        <span className="text-zinc-500 dark:text-zinc-400">
          {moves} moves · {seconds}s · Best {Math.max(bestScore, score)}
        </span>
      </div>

      <div className="grid w-full max-w-[420px] grid-cols-4 gap-2.5">
        {cards.map((card, idx) => {
          const meta = ICONS.find((i) => i.id === card.pairId) ?? ICONS[0];
          const Icon = meta.icon;
          const open = card.flipped || card.matched;
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleFlip(idx)}
              aria-label={open ? card.pairId : 'Hidden card'}
              className={`group flex aspect-square items-center justify-center rounded-2xl border transition-all duration-200 active:scale-95 ${
                card.matched
                  ? 'border-emerald-500/60 bg-emerald-500/15 shadow-[0_0_18px_-6px_rgba(16,185,129,0.7)]'
                  : open
                  ? 'border-fuchsia-500/65 bg-zinc-900 shadow-lg'
                  : 'border-zinc-300 bg-gradient-to-br from-zinc-100 to-zinc-200 hover:border-orange-500/60 dark:border-white/12 dark:from-[#171722] dark:to-[#0f0f17]'
              }`}
            >
              {open ? (
                <Icon className={`h-8 w-8 ${meta.color}`} />
              ) : (
                <span className="font-display text-lg font-extrabold text-zinc-400 group-hover:text-orange-500 dark:text-zinc-600">
                  ?
                </span>
              )}
            </button>
          );
        })}
      </div>

      {allMatched ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-6 py-4 text-center">
          <h4 className="font-display text-lg font-extrabold text-emerald-500">
            Cleared in {moves} moves &amp; {seconds}s!
          </h4>
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            Final score: <strong>{score}</strong> · Best: <strong>{Math.max(bestScore, score)}</strong>
          </p>
          <button
            type="button"
            onClick={() => restart(pairs)}
            className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:brightness-110"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Play Again
          </button>
        </div>
      ) : (
        <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          {combo > 1 ? `${combo}× Streak Combo active! Keep matching!` : 'Flip two matching icons in a row to build a combo multiplier.'}
        </p>
      )}
    </div>
  );
}
