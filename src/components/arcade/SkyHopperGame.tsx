import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Play, RotateCcw } from 'lucide-react';
import { playArcadeSfx } from '../../utils/arcadeAudio';

interface SkyHopperProps {
  bestScore: number;
  onScore: (score: number) => void;
  resetSignal: number;
}

const W = 400;
const H = 500;
const GRAVITY = 0.42;
const FLAP = -7.6;
const PIPE_W = 58;
const PIPE_GAP = 148;
const PIPE_SPEED = 2.65;

interface Pipe {
  x: number;
  topH: number;
  passed: boolean;
}

export function SkyHopperGame({ bestScore, onScore, resetSignal }: SkyHopperProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');
  const [score, setScore] = useState(0);

  const sRef = useRef({
    phase: 'ready' as 'ready' | 'playing' | 'over',
    y: H * 0.44,
    vy: 0,
    score: 0,
    pipes: [] as Pipe[],
    spawnTimer: 0,
    bgX: 0,
  });

  const start = useCallback(() => {
    const s = sRef.current;
    s.phase = 'playing';
    s.y = H * 0.44;
    s.vy = FLAP * 0.85;
    s.score = 0;
    s.pipes = [];
    s.spawnTimer = 60;
    setScore(0);
    setPhase('playing');
    playArcadeSfx('flap');
  }, []);

  useEffect(() => {
    if (resetSignal > 0) start();
  }, [resetSignal, start]);

  const flap = useCallback(() => {
    const s = sRef.current;
    if (s.phase === 'ready' || s.phase === 'over') {
      start();
      return;
    }
    s.vy = FLAP;
    playArcadeSfx('flap');
  }, [start]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flap]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const birdX = 104;
    const birdR = 15;

    const loop = (now: number) => {
      const s = sRef.current;
      s.bgX -= s.phase === 'playing' ? 1.1 : 0.45;
      if (s.bgX <= -40) s.bgX = 0;

      if (s.phase === 'playing') {
        s.vy += GRAVITY;
        s.y += s.vy;

        s.spawnTimer -= 1;
        if (s.spawnTimer <= 0) {
          s.spawnTimer = 92;
          const topH = 66 + Math.random() * (H - PIPE_GAP - 160);
          s.pipes.push({ x: W + 20, topH, passed: false });
        }

        for (let i = s.pipes.length - 1; i >= 0; i--) {
          const p = s.pipes[i];
          p.x -= PIPE_SPEED + Math.min(1.4, s.score * 0.04);

          if (!p.passed && p.x + PIPE_W < birdX) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
            onScore(s.score);
            playArcadeSfx('eat');
          }

          // Collision check
          const withinX = birdX + birdR - 3 > p.x && birdX - birdR + 3 < p.x + PIPE_W;
          const hitTop = s.y - birdR + 3 < p.topH;
          const hitBot = s.y + birdR - 3 > p.topH + PIPE_GAP;
          if (withinX && (hitTop || hitBot)) {
            s.phase = 'over';
            setPhase('over');
            playArcadeSfx('gameover');
            onScore(s.score);
          }

          if (p.x + PIPE_W < -30) s.pipes.splice(i, 1);
        }

        if (s.y + birdR >= H - 24 || s.y - birdR <= 0) {
          s.phase = 'over';
          setPhase('over');
          playArcadeSfx('gameover');
          onScore(s.score);
        }
      } else if (s.phase === 'ready') {
        s.y = H * 0.44 + Math.sin(now / 260) * 10;
      }

      // Draw sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.65, '#1e1b4b');
      sky.addColorStop(1, '#312e81');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Subtle parallax city silhouettes
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      for (let x = s.bgX; x < W + 40; x += 40) {
        const bh = 40 + ((Math.abs(Math.round(x)) * 13) % 55);
        ctx.fillRect(x, H - 24 - bh, 34, bh);
      }

      // Energy gates (pipes)
      for (const p of s.pipes) {
        const grad = ctx.createLinearGradient(p.x, 0, p.x + PIPE_W, 0);
        grad.addColorStop(0, '#f97316');
        grad.addColorStop(0.5, '#fbbf24');
        grad.addColorStop(1, '#ea580c');
        ctx.save();
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 10;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(p.x, -4, PIPE_W, p.topH + 4, [0, 0, 10, 10]);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(p.x, p.topH + PIPE_GAP, PIPE_W, H - (p.topH + PIPE_GAP), [10, 10, 0, 0]);
        ctx.fill();
        ctx.restore();
      }

      // Ground runway
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, H - 24, W, 24);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(0, H - 24, W, 3);

      // Player neon glider
      ctx.save();
      ctx.translate(birdX, s.y);
      ctx.rotate(Math.max(-0.55, Math.min(0.85, s.vy * 0.065)));
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-14, -12);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-14, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Big live score watermark
      if (s.phase === 'playing') {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '800 38px sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 12;
        ctx.fillText(String(s.score), W / 2, 62);
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [onScore]);

  const medal =
    score >= 30 ? 'Diamond' : score >= 18 ? 'Gold' : score >= 10 ? 'Silver' : score >= 4 ? 'Bronze' : null;

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="flex w-full max-w-[400px] items-center justify-between text-xs font-bold tabular-nums">
        <span className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-sky-600 dark:text-sky-300">
          Gates: {score}
        </span>
        <span className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200">
          Best: {Math.max(bestScore, score)}
        </span>
      </div>

      <div
        className="relative w-full max-w-[400px] aspect-[4/5] overflow-hidden rounded-2xl border border-sky-500/40 shadow-[0_18px_50px_-20px_rgba(14,165,233,0.55)] cursor-pointer select-none touch-manipulation"
        onMouseDown={flap}
        onTouchStart={(e) => {
          e.preventDefault();
          flap();
        }}
      >
        <canvas ref={canvasRef} width={W} height={H} className="block h-full w-full" />

        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/62 backdrop-blur-[2px] p-5 text-center">
            <h4 className="font-display text-2xl font-extrabold text-white">
              {phase === 'over' ? 'Crashed!' : 'Sky Hopper'}
            </h4>
            {phase === 'over' && medal && (
              <span className="mt-2 inline-flex items-center gap-1 rounded-md border border-yellow-300/60 bg-yellow-400/20 px-2.5 py-1 text-[11px] font-extrabold text-yellow-300">
                <Award className="h-3.5 w-3.5" /> {medal} Medal
              </span>
            )}
            <p className="mt-1.5 text-xs text-zinc-300">
              {phase === 'over'
                ? `Cleared ${score} gates · Best: ${Math.max(bestScore, score)}`
                : 'Tap, click, or press Space to fly through glowing gates!'}
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                start();
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg hover:brightness-110 active:scale-95"
            >
              {phase === 'over' ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              <span>{phase === 'over' ? 'Fly Again' : 'Take Off'}</span>
            </button>
          </div>
        )}
      </div>

      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        Tap anywhere on the arena or press Space / Up Arrow to boost upward
      </p>
    </div>
  );
}
