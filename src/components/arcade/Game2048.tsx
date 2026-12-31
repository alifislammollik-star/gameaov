import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import { playArcadeSfx } from '../../utils/arcadeAudio';

interface Game2048Props {
  bestScore: number;
  onScore: (score: number) => void;
  resetSignal: number;
}

type Board = number[][];

function emptyBoard(): Board {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(board: Board): Board {
  const next = board.map((r) => [...r]);
  const empty: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (next[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return next;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function initGame(): Board {
  return addRandomTile(addRandomTile(emptyBoard()));
}

function slideRowLeft(row: number[]): { row: number[]; gained: number; changed: boolean } {
  const filtered = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < filtered.length; i++) {
    if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
      const merged = filtered[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(filtered[i]);
    }
  }
  while (out.length < 4) out.push(0);
  const changed = out.some((v, idx) => v !== row[idx]);
  return { row: out, gained, changed };
}

function rotateCW(b: Board): Board {
  const out = emptyBoard();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[c][3 - r] = b[r][c];
    }
  }
  return out;
}

function moveBoard(board: Board, dir: 'left' | 'right' | 'up' | 'down') {
  const turns = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
  let b = board.map((r) => [...r]);
  for (let i = 0; i < turns; i++) b = rotateCW(b);

  let gained = 0;
  let changed = false;
  const slid = b.map((row) => {
    const res = slideRowLeft(row);
    gained += res.gained;
    if (res.changed) changed = true;
    return res.row;
  });

  let out = slid;
  for (let i = 0; i < (4 - turns) % 4; i++) out = rotateCW(out);
  return { board: out, gained, changed };
}

function hasMoves(b: Board): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (b[r][c] === 0) return true;
      if (c < 3 && b[r][c] === b[r][c + 1]) return true;
      if (r < 3 && b[r][c] === b[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_STYLE: Record<number, string> = {
  0: 'bg-zinc-200/70 dark:bg-white/[0.05] text-transparent',
  2: 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100',
  4: 'bg-amber-100 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100',
  8: 'bg-orange-400 text-white shadow-[0_6px_16px_-6px_rgba(249,115,22,0.8)]',
  16: 'bg-orange-500 text-white shadow-[0_6px_18px_-6px_rgba(234,88,12,0.85)]',
  32: 'bg-rose-500 text-white shadow-[0_6px_18px_-6px_rgba(244,63,94,0.85)]',
  64: 'bg-red-600 text-white shadow-[0_8px_20px_-6px_rgba(220,38,38,0.9)]',
  128: 'bg-amber-400 text-zinc-950 shadow-[0_8px_22px_-6px_rgba(251,191,36,0.9)]',
  256: 'bg-yellow-400 text-zinc-950 shadow-[0_8px_24px_-6px_rgba(250,204,21,0.9)]',
  512: 'bg-emerald-500 text-white shadow-[0_8px_24px_-6px_rgba(16,185,129,0.9)]',
  1024: 'bg-sky-500 text-white shadow-[0_8px_26px_-6px_rgba(14,165,233,0.95)]',
  2048: 'bg-gradient-to-br from-fuchsia-500 via-orange-500 to-yellow-400 text-white shadow-[0_10px_30px_-6px_rgba(217,70,239,1)]',
};

export function Game2048({ bestScore, onScore, resetSignal }: Game2048Props) {
  const [board, setBoard] = useState<Board>(() => initGame());
  const [score, setScore] = useState(0);
  const [prev, setPrev] = useState<{ board: Board; score: number } | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const reset = useCallback(() => {
    setBoard(initGame());
    setScore(0);
    setPrev(null);
    setGameOver(false);
  }, []);

  useEffect(() => {
    if (resetSignal > 0) reset();
  }, [resetSignal, reset]);

  const doMove = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (gameOver) return;
      const res = moveBoard(board, dir);
      if (!res.changed) return;
      setPrev({ board, score });
      const nextBoard = addRandomTile(res.board);
      const nextScore = score + res.gained;
      setBoard(nextBoard);
      setScore(nextScore);
      onScore(nextScore);
      playArcadeSfx(res.gained > 0 ? 'merge' : 'click');
      if (!hasMoves(nextBoard)) {
        setGameOver(true);
        playArcadeSfx('gameover');
      }
    },
    [board, score, gameOver, onScore]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, 'left' | 'right' | 'up' | 'down'> = {
        ArrowLeft: 'left',
        a: 'left',
        A: 'left',
        ArrowRight: 'right',
        d: 'right',
        D: 'right',
        ArrowUp: 'up',
        w: 'up',
        W: 'up',
        ArrowDown: 'down',
        s: 'down',
        S: 'down',
      };
      const dir = map[e.key];
      if (!dir) return;
      e.preventDefault();
      doMove(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doMove]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[380px] items-center justify-between gap-2 text-xs font-bold tabular-nums">
        <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-amber-600 dark:text-amber-300">
          Score: {score}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!prev}
            onClick={() => {
              if (!prev) return;
              setBoard(prev.board);
              setScore(prev.score);
              setPrev(null);
              setGameOver(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100 px-2.5 py-1.5 text-zinc-700 hover:border-orange-500 disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100 px-2.5 py-1.5 text-zinc-700 hover:border-orange-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
        <span className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200">
          Best: {Math.max(bestScore, score)}
        </span>
      </div>

      <div
        className="relative w-full max-w-[380px] aspect-square rounded-2xl border border-zinc-300 bg-zinc-300/70 p-2.5 shadow-xl touch-none select-none dark:border-white/12 dark:bg-[#14141d]"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchRef.current.x;
          const dy = t.clientY - touchRef.current.y;
          touchRef.current = null;
          if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
          if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'right' : 'left');
          else doMove(dy > 0 ? 'down' : 'up');
        }}
      >
        <div className="grid h-full w-full grid-cols-4 grid-rows-4 gap-2.5">
          {board.flatMap((row, r) =>
            row.map((val, c) => (
              <div
                key={`${r}-${c}`}
                className={`flex items-center justify-center rounded-xl font-display font-extrabold tabular-nums transition-all duration-150 ${
                  val >= 1024 ? 'text-xl sm:text-2xl' : val >= 128 ? 'text-2xl' : 'text-2xl sm:text-3xl'
                } ${TILE_STYLE[val] ?? TILE_STYLE[2048]}`}
              >
                {val > 0 ? val : ''}
              </div>
            ))
          )}
        </div>

        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-black/72 backdrop-blur-[2px] p-5 text-center">
            <h4 className="font-display text-2xl font-extrabold text-white">No More Moves!</h4>
            <p className="mt-1 text-xs text-zinc-300">
              Final score: {score} · Best: {Math.max(bestScore, score)}
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Try Again</span>
            </button>
          </div>
        )}
      </div>

      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        Swipe on mobile or use Arrow Keys / WASD · Merge matching numbers to reach 2048!
      </p>
    </div>
  );
}
