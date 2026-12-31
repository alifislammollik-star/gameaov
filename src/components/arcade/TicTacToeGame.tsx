import { useCallback, useEffect, useState } from 'react';
import { Bot, RotateCcw, Users } from 'lucide-react';
import { playArcadeSfx } from '../../utils/arcadeAudio';

interface TicTacToeProps {
  bestScore: number;
  onScore: (score: number) => void;
  resetSignal: number;
}

type Cell = 'X' | 'O' | null;
type Mode = 'smart' | 'easy' | 'pvp';

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Cell[]): { winner: 'X' | 'O' | 'draw' | null; line: number[] } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) return { winner: 'draw', line: [] };
  return { winner: null, line: [] };
}

function minimax(board: Cell[], isMax: boolean): number {
  const { winner } = checkWinner(board);
  if (winner === 'O') return 10;
  if (winner === 'X') return -10;
  if (winner === 'draw') return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'O';
        best = Math.max(best, minimax(board, false));
        board[i] = null;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'X';
        best = Math.min(best, minimax(board, true));
        board[i] = null;
      }
    }
    return best;
  }
}

function pickAiMove(board: Cell[], mode: Mode): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;
  if (mode === 'easy') {
    return empty[Math.floor(Math.random() * empty.length)];
  }
  let bestScore = -Infinity;
  let move = empty[0];
  for (const idx of empty) {
    board[idx] = 'O';
    const sc = minimax(board, false);
    board[idx] = null;
    if (sc > bestScore) {
      bestScore = sc;
      move = idx;
    }
  }
  return move;
}

export function TicTacToeGame({ bestScore, onScore, resetSignal }: TicTacToeProps) {
  const [mode, setMode] = useState<Mode>('smart');
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [scores, setScores] = useState({ X: 0, O: 0, draw: 0 });
  const [result, setResult] = useState<{ winner: 'X' | 'O' | 'draw' | null; line: number[] }>({
    winner: null,
    line: [],
  });

  const resetBoard = useCallback(() => {
    setBoard(Array(9).fill(null));
    setTurn('X');
    setResult({ winner: null, line: [] });
  }, []);

  useEffect(() => {
    if (resetSignal > 0) resetBoard();
  }, [resetSignal, resetBoard]);

  const finishRound = useCallback(
    (res: { winner: 'X' | 'O' | 'draw' | null; line: number[] }) => {
      setResult(res);
      if (res.winner === 'X') {
        playArcadeSfx('win');
        setScores((prev) => {
          const next = { ...prev, X: prev.X + 1 };
          onScore(next.X);
          return next;
        });
      } else if (res.winner === 'O') {
        playArcadeSfx(mode === 'pvp' ? 'win' : 'gameover');
        setScores((prev) => ({ ...prev, O: prev.O + 1 }));
      } else if (res.winner === 'draw') {
        playArcadeSfx('click');
        setScores((prev) => ({ ...prev, draw: prev.draw + 1 }));
      }
    },
    [mode, onScore]
  );

  const handlePlay = (idx: number) => {
    if (result.winner || board[idx]) return;
    if (mode !== 'pvp' && turn === 'O') return;

    playArcadeSfx('click');
    const next = [...board];
    next[idx] = turn;
    setBoard(next);

    const check = checkWinner(next);
    if (check.winner) {
      finishRound(check);
      return;
    }

    if (mode === 'pvp') {
      setTurn(turn === 'X' ? 'O' : 'X');
    } else {
      setTurn('O');
      window.setTimeout(() => {
        const aiBoard = [...next];
        const aiIdx = pickAiMove(aiBoard, mode);
        if (aiIdx !== -1) {
          aiBoard[aiIdx] = 'O';
          setBoard(aiBoard);
          const aiCheck = checkWinner(aiBoard);
          if (aiCheck.winner) {
            finishRound(aiCheck);
          } else {
            setTurn('X');
            playArcadeSfx('flip');
          }
        }
      }, 280);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold">
        {([
          { id: 'smart', label: 'Smart AI', icon: Bot },
          { id: 'easy', label: 'Easy AI', icon: Bot },
          { id: 'pvp', label: '2 Player', icon: Users },
        ] as const).map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setMode(opt.id);
                resetBoard();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 transition-colors ${
                active
                  ? 'border-orange-500 bg-orange-500 text-white'
                  : 'border-zinc-200 bg-zinc-100 text-zinc-700 hover:border-orange-500/50 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid w-full max-w-[330px] grid-cols-3 gap-2 text-center text-xs font-bold tabular-nums">
        <div className="rounded-xl border border-orange-500/35 bg-orange-500/10 py-2 text-orange-500">
          X Wins: {scores.X}
        </div>
        <div className="rounded-xl border border-zinc-200 bg-zinc-100 py-2 text-zinc-600 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-300">
          Draw: {scores.draw}
        </div>
        <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 py-2 text-sky-500">
          O Wins: {scores.O}
        </div>
      </div>

      <div className="grid w-full max-w-[330px] grid-cols-3 gap-2.5 rounded-2xl border border-zinc-300 bg-zinc-200/70 p-2.5 shadow-xl dark:border-white/12 dark:bg-[#12121a]">
        {board.map((cell, idx) => {
          const isWinCell = result.line.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handlePlay(idx)}
              aria-label={`Cell ${idx + 1}`}
              className={`flex aspect-square items-center justify-center rounded-xl border text-4xl font-black transition-all duration-150 active:scale-95 ${
                isWinCell
                  ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_24px_-4px_rgba(16,185,129,0.85)]'
                  : 'border-zinc-300/80 bg-white hover:border-orange-500/50 dark:border-white/[0.08] dark:bg-[#191924]'
              } ${
                cell === 'X'
                  ? 'text-orange-500 drop-shadow-[0_0_12px_rgba(249,115,22,0.75)]'
                  : 'text-sky-400 drop-shadow-[0_0_12px_rgba(56,189,248,0.75)]'
              }`}
            >
              {cell ?? ''}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3 text-xs font-bold">
        {result.winner ? (
          <>
            <span className="text-emerald-500">
              {result.winner === 'draw' ? 'Match Draw!' : `${result.winner} Wins!`}
            </span>
            <button
              type="button"
              onClick={resetBoard}
              className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-white hover:bg-orange-400"
            >
              <RotateCcw className="h-3.5 w-3.5" /> New Round
            </button>
          </>
        ) : (
          <span className="text-zinc-500 dark:text-zinc-400">
            Turn: <strong className={turn === 'X' ? 'text-orange-500' : 'text-sky-400'}>{turn}</strong>
            {' · '}Best X Wins: {Math.max(bestScore, scores.X)}
          </span>
        )}
      </div>
    </div>
  );
}
