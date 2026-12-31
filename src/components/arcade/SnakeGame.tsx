import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Play, RotateCcw } from 'lucide-react';
import { playArcadeSfx } from '../../utils/arcadeAudio';

interface Point {
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface SnakeGameProps {
  bestScore: number;
  onScore: (score: number) => void;
  resetSignal: number;
}

const GRID = 20;
const CANVAS_SIZE = 440;
const CELL = CANVAS_SIZE / GRID;

export function SnakeGame({ bestScore, onScore, resetSignal }: SnakeGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [bonusActive, setBonusActive] = useState(false);

  const snakeRef = useRef<Point[]>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const dirRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirRef = useRef<Point>({ x: 1, y: 0 });
  const foodRef = useRef<Point>({ x: 15, y: 10 });
  const bonusRef = useRef<{ x: number; y: number; ttl: number } | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const scoreRef = useRef(0);
  const phaseRef = useRef<'ready' | 'playing' | 'over'>('ready');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const spawnFreeCell = (excludeExtra?: Point | null): Point => {
    const occupied = new Set(snakeRef.current.map((p) => `${p.x},${p.y}`));
    if (excludeExtra) occupied.add(`${excludeExtra.x},${excludeExtra.y}`);
    for (let i = 0; i < 400; i++) {
      const p = {
        x: Math.floor(Math.random() * GRID),
        y: Math.floor(Math.random() * GRID),
      };
      if (!occupied.has(`${p.x},${p.y}`)) return p;
    }
    return { x: 0, y: 0 };
  };

  const burst = (gx: number, gy: number, color: string) => {
    const cx = gx * CELL + CELL / 2;
    const cy = gy * CELL + CELL / 2;
    for (let i = 0; i < 14; i++) {
      const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.4;
      const spd = 1.6 + Math.random() * 2.8;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 1,
        color,
      });
    }
  };

  const resetGame = useCallback((startImmediately: boolean) => {
    snakeRef.current = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    foodRef.current = spawnFreeCell(null);
    bonusRef.current = null;
    particlesRef.current = [];
    scoreRef.current = 0;
    setScore(0);
    setBonusActive(false);
    const nextPhase = startImmediately ? 'playing' : 'ready';
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, []);

  useEffect(() => {
    if (resetSignal > 0) resetGame(true);
  }, [resetSignal, resetGame]);

  const changeDir = useCallback((dx: number, dy: number) => {
    if (phaseRef.current === 'ready') {
      phaseRef.current = 'playing';
      setPhase('playing');
    }
    if (phaseRef.current !== 'playing') return;
    const cur = dirRef.current;
    if (cur.x + dx === 0 && cur.y + dy === 0) return;
    nextDirRef.current = { x: dx, y: dy };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        changeDir(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        changeDir(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        changeDir(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        changeDir(1, 0);
      } else if (e.key === ' ' && phaseRef.current !== 'playing') {
        e.preventDefault();
        resetGame(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [changeDir, resetGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTick = performance.now();
    let tickAccum = 0;

    const draw = (time: number) => {
      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      // Deep cyberpunk arena background
      const bg = ctx.createRadialGradient(
        CANVAS_SIZE / 2,
        CANVAS_SIZE / 2,
        30,
        CANVAS_SIZE / 2,
        CANVAS_SIZE / 2,
        CANVAS_SIZE * 0.72
      );
      bg.addColorStop(0, '#131522');
      bg.addColorStop(1, '#09090f');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      // Subtle arena grid
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = 1;
      for (let i = 1; i < GRID; i++) {
        const pos = i * CELL;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, CANVAS_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(CANVAS_SIZE, pos);
        ctx.stroke();
      }

      // Draw regular pulsing food
      const food = foodRef.current;
      const pulse = 1 + Math.sin(time / 180) * 0.14;
      ctx.save();
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.32 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(food.x * CELL + CELL * 0.42, food.y * CELL + CELL * 0.4, CELL * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Draw golden bonus food
      const bonus = bonusRef.current;
      if (bonus) {
        const bp = 1 + Math.sin(time / 95) * 0.2;
        ctx.save();
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(bonus.x * CELL + CELL / 2, bonus.y * CELL + CELL / 2, CELL * 0.36 * bp, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254,240,138,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(
          bonus.x * CELL + CELL / 2,
          bonus.y * CELL + CELL / 2,
          CELL * 0.46,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * (bonus.ttl / 60)
        );
        ctx.stroke();
        ctx.restore();
      }

      // Draw snake segments with gradient glow
      const snake = snakeRef.current;
      for (let i = snake.length - 1; i >= 0; i--) {
        const seg = snake[i];
        const isHead = i === 0;
        const pad = isHead ? 1.5 : 2.5;
        const ratio = 1 - i / Math.max(snake.length, 1);
        ctx.save();
        if (isHead) {
          ctx.shadowColor = '#22c55e';
          ctx.shadowBlur = 16;
          ctx.fillStyle = '#4ade80';
        } else {
          ctx.fillStyle = `rgba(${Math.round(16 + ratio * 42)}, ${Math.round(140 + ratio * 92)}, ${Math.round(78 + ratio * 40)}, 0.96)`;
        }
        ctx.beginPath();
        ctx.roundRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, isHead ? 7 : 5);
        ctx.fill();

        if (isHead) {
          const d = dirRef.current;
          const cx = seg.x * CELL + CELL / 2;
          const cy = seg.y * CELL + CELL / 2;
          const ex1 = cx + d.x * 4 - d.y * 4;
          const ey1 = cy + d.y * 4 + d.x * 4;
          const ex2 = cx + d.x * 4 + d.y * 4;
          const ey2 = cy + d.y * 4 - d.x * 4;
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#052e16';
          ctx.beginPath();
          ctx.arc(ex1, ey1, 2.2, 0, Math.PI * 2);
          ctx.arc(ex2, ey2, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.04;
        if (p.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6 * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const stepGame = () => {
      dirRef.current = nextDirRef.current;
      const snake = snakeRef.current;
      const head = {
        x: (snake[0].x + dirRef.current.x + GRID) % GRID,
        y: (snake[0].y + dirRef.current.y + GRID) % GRID,
      };

      // Self collision check
      if (snake.some((p) => p.x === head.x && p.y === head.y)) {
        phaseRef.current = 'over';
        setPhase('over');
        playArcadeSfx('gameover');
        onScore(scoreRef.current);
        return;
      }

      snake.unshift(head);

      const food = foodRef.current;
      let ate = false;
      if (head.x === food.x && head.y === food.y) {
        ate = true;
        scoreRef.current += 10;
        setScore(scoreRef.current);
        onScore(scoreRef.current);
        playArcadeSfx('eat');
        burst(food.x, food.y, '#fb923c');
        foodRef.current = spawnFreeCell(bonusRef.current);
        // 30% chance to spawn golden bonus Orb after scoring
        if (!bonusRef.current && Math.random() < 0.3) {
          const bp = spawnFreeCell(foodRef.current);
          bonusRef.current = { ...bp, ttl: 60 };
          setBonusActive(true);
        }
      } else if (bonusRef.current && head.x === bonusRef.current.x && head.y === bonusRef.current.y) {
        ate = true;
        scoreRef.current += 35;
        setScore(scoreRef.current);
        onScore(scoreRef.current);
        playArcadeSfx('bonus');
        burst(bonusRef.current.x, bonusRef.current.y, '#facc15');
        bonusRef.current = null;
        setBonusActive(false);
      }

      if (!ate) {
        snake.pop();
      }

      if (bonusRef.current) {
        bonusRef.current.ttl -= 1;
        if (bonusRef.current.ttl <= 0) {
          bonusRef.current = null;
          setBonusActive(false);
        }
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(now - lastTick, 100);
      lastTick = now;

      if (phaseRef.current === 'playing') {
        const speedMs = Math.max(72, 138 - Math.floor(scoreRef.current / 30) * 6);
        tickAccum += dt;
        while (tickAccum >= speedMs) {
          tickAccum -= speedMs;
          stepGame();
          if (phaseRef.current !== 'playing') break;
        }
      }

      draw(now);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [onScore]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[440px] items-center justify-between text-xs font-bold tabular-nums">
        <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-emerald-600 dark:text-emerald-300">
          Score: {score}
        </span>
        {bonusActive && (
          <span className="animate-pulse rounded-lg border border-yellow-400/50 bg-yellow-400/15 px-2.5 py-1 text-yellow-600 dark:text-yellow-300">
            ★ Gold +35!
          </span>
        )}
        <span className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200">
          Best: {Math.max(bestScore, score)}
        </span>
      </div>

      <div
        className="relative w-full max-w-[440px] aspect-square overflow-hidden rounded-2xl border border-emerald-500/35 shadow-[0_18px_50px_-20px_rgba(34,197,94,0.45)] touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
          if (Math.abs(dx) > Math.abs(dy)) changeDir(dx > 0 ? 1 : -1, 0);
          else changeDir(0, dy > 0 ? 1 : -1);
        }}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="block h-full w-full"
        />

        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 backdrop-blur-[2px] p-5 text-center">
            <h4 className="font-display text-2xl font-extrabold text-white">
              {phase === 'over' ? 'Game Over!' : 'Neon Snake'}
            </h4>
            <p className="mt-1.5 text-xs text-zinc-300">
              {phase === 'over'
                ? `Final score: ${score} · Best: ${Math.max(bestScore, score)}`
                : 'Wrap walls · Grab golden orbs for +35 bonus!'}
            </p>
            <button
              type="button"
              onClick={() => resetGame(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-zinc-950 shadow-lg hover:brightness-110 active:scale-95"
            >
              {phase === 'over' ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              <span>{phase === 'over' ? 'Play Again' : 'Start Game'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Tactile Mobile / Click D-Pad */}
      <div className="grid grid-cols-3 gap-2 md:hidden" aria-label="Snake controls">
        <div />
        <button
          type="button"
          onClick={() => changeDir(0, -1)}
          aria-label="Move up"
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 text-zinc-800 active:scale-95 active:bg-emerald-500 active:text-white dark:border-white/15 dark:bg-white/[0.08] dark:text-white"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
        <div />
        <button
          type="button"
          onClick={() => changeDir(-1, 0)}
          aria-label="Move left"
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 text-zinc-800 active:scale-95 active:bg-emerald-500 active:text-white dark:border-white/15 dark:bg-white/[0.08] dark:text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => changeDir(0, 1)}
          aria-label="Move down"
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 text-zinc-800 active:scale-95 active:bg-emerald-500 active:text-white dark:border-white/15 dark:bg-white/[0.08] dark:text-white"
        >
          <ArrowDown className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => changeDir(1, 0)}
          aria-label="Move right"
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 text-zinc-800 active:scale-95 active:bg-emerald-500 active:text-white dark:border-white/15 dark:bg-white/[0.08] dark:text-white"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
      <p className="hidden text-[11px] font-medium text-zinc-500 dark:text-zinc-400 md:block">
        Use Arrow Keys or WASD to steer · Space to restart
      </p>
    </div>
  );
}
