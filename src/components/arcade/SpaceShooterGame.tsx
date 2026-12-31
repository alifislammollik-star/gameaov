import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Play, RotateCcw, Shield } from 'lucide-react';
import { playArcadeSfx } from '../../utils/arcadeAudio';

interface SpaceShooterProps {
  bestScore: number;
  onScore: (score: number) => void;
  resetSignal: number;
}

const W = 420;
const H = 520;

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Enemy {
  x: number;
  y: number;
  r: number;
  hp: number;
  vy: number;
  kind: 'scout' | 'meteor' | 'ace';
  vx: number;
}

interface Pickup {
  x: number;
  y: number;
  kind: 'triple' | 'shield';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Star {
  x: number;
  y: number;
  s: number;
  v: number;
}

export function SpaceShooterGame({ bestScore, onScore, resetSignal }: SpaceShooterProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [tripleTimer, setTripleTimer] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);

  const stateRef = useRef({
    phase: 'ready' as 'ready' | 'playing' | 'over',
    px: W / 2,
    py: H - 64,
    lives: 3,
    score: 0,
    shield: false,
    tripleMs: 0,
    invulnMs: 0,
    shake: 0,
    fireAccum: 0,
    spawnAccum: 0,
    bullets: [] as Bullet[],
    enemies: [] as Enemy[],
    pickups: [] as Pickup[],
    particles: [] as Particle[],
    stars: Array.from({ length: 55 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: Math.random() * 1.8 + 0.6,
      v: Math.random() * 1.8 + 0.5,
    })) as Star[],
    keys: new Set<string>(),
  });

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.phase = 'playing';
    s.px = W / 2;
    s.py = H - 64;
    s.lives = 3;
    s.score = 0;
    s.shield = false;
    s.tripleMs = 0;
    s.invulnMs = 0;
    s.shake = 0;
    s.fireAccum = 0;
    s.spawnAccum = 0;
    s.bullets = [];
    s.enemies = [];
    s.pickups = [];
    s.particles = [];
    setPhase('playing');
    setScore(0);
    setLives(3);
    setTripleTimer(0);
    setShieldActive(false);
  }, []);

  useEffect(() => {
    if (resetSignal > 0) startGame();
  }, [resetSignal, startGame]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        if (stateRef.current.phase === 'playing') e.preventDefault();
      }
      stateRef.current.keys.add(e.key.toLowerCase());
      if (e.key === ' ' && stateRef.current.phase !== 'playing') {
        e.preventDefault();
        startGame();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      stateRef.current.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [startGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const explode = (x: number, y: number, color: string, count = 14) => {
      const s = stateRef.current;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 1 + Math.random() * 4;
        s.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 1,
          color,
        });
      }
    };

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      const s = stateRef.current;

      // Update starfield
      for (const st of s.stars) {
        st.y += st.v * (s.phase === 'playing' ? 1.5 : 0.7);
        if (st.y > H) {
          st.y = -4;
          st.x = Math.random() * W;
        }
      }

      if (s.phase === 'playing') {
        // Keyboard steering
        const spd = 0.34 * dt;
        if (s.keys.has('arrowleft') || s.keys.has('a')) s.px -= spd;
        if (s.keys.has('arrowright') || s.keys.has('d')) s.px += spd;
        if (s.keys.has('arrowup') || s.keys.has('w')) s.py -= spd * 0.7;
        if (s.keys.has('arrowdown') || s.keys.has('s')) s.py += spd * 0.7;
        s.px = Math.max(24, Math.min(W - 24, s.px));
        s.py = Math.max(H * 0.45, Math.min(H - 36, s.py));

        if (s.invulnMs > 0) s.invulnMs = Math.max(0, s.invulnMs - dt);
        if (s.tripleMs > 0) {
          s.tripleMs = Math.max(0, s.tripleMs - dt);
          setTripleTimer(Math.ceil(s.tripleMs / 1000));
        } else if (tripleTimer !== 0) {
          setTripleTimer(0);
        }

        // Auto-fire smooth plasma bolts
        s.fireAccum += dt;
        if (s.fireAccum >= 175) {
          s.fireAccum = 0;
          if (s.tripleMs > 0) {
            s.bullets.push(
              { x: s.px, y: s.py - 20, vx: 0, vy: -9.5 },
              { x: s.px - 10, y: s.py - 14, vx: -1.4, vy: -9 },
              { x: s.px + 10, y: s.py - 14, vx: 1.4, vy: -9 }
            );
          } else {
            s.bullets.push({ x: s.px, y: s.py - 20, vx: 0, vy: -9.5 });
          }
          playArcadeSfx('shoot');
        }

        // Progressive wave spawner
        const spawnEvery = Math.max(420, 920 - Math.floor(s.score / 250) * 55);
        s.spawnAccum += dt;
        if (s.spawnAccum >= spawnEvery) {
          s.spawnAccum = 0;
          const roll = Math.random();
          if (roll < 0.28) {
            s.enemies.push({
              x: 30 + Math.random() * (W - 60),
              y: -30,
              r: 20,
              hp: 2,
              vy: 2 + Math.random() * 1.4,
              vx: (Math.random() - 0.5) * 0.8,
              kind: 'meteor',
            });
          } else if (roll < 0.55 && s.score >= 120) {
            s.enemies.push({
              x: 30 + Math.random() * (W - 60),
              y: -26,
              r: 18,
              hp: 2,
              vy: 2.3 + Math.random() * 1.1,
              vx: Math.random() > 0.5 ? 1.5 : -1.5,
              kind: 'ace',
            });
          } else {
            s.enemies.push({
              x: 28 + Math.random() * (W - 56),
              y: -24,
              r: 16,
              hp: 1,
              vy: 2.5 + Math.min(2.2, s.score / 900) + Math.random() * 1.1,
              vx: 0,
              kind: 'scout',
            });
          }
        }

        // Bullets
        for (let i = s.bullets.length - 1; i >= 0; i--) {
          const b = s.bullets[i];
          b.x += b.vx;
          b.y += b.vy;
          if (b.y < -20 || b.x < -20 || b.x > W + 20) s.bullets.splice(i, 1);
        }

        // Enemies + collisions
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          e.y += e.vy;
          e.x += e.vx;
          if (e.x < e.r || e.x > W - e.r) e.vx *= -1;

          // Bullet hits
          let dead = false;
          for (let j = s.bullets.length - 1; j >= 0; j--) {
            const b = s.bullets[j];
            if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 5) {
              s.bullets.splice(j, 1);
              e.hp -= 1;
              if (e.hp <= 0) {
                dead = true;
                const pts = e.kind === 'ace' ? 30 : e.kind === 'meteor' ? 20 : 10;
                s.score += pts;
                setScore(s.score);
                onScore(s.score);
                playArcadeSfx('boom');
                explode(e.x, e.y, e.kind === 'meteor' ? '#fb923c' : e.kind === 'ace' ? '#c084fc' : '#f43f5e');
                if (Math.random() < 0.14) {
                  s.pickups.push({
                    x: e.x,
                    y: e.y,
                    kind: Math.random() < 0.55 ? 'triple' : 'shield',
                  });
                }
                break;
              }
            }
          }
          if (dead) {
            s.enemies.splice(i, 1);
            continue;
          }

          // Player hit
          if (s.invulnMs <= 0 && Math.hypot(e.x - s.px, e.y - s.py) < e.r + 15) {
            s.enemies.splice(i, 1);
            s.shake = 10;
            explode(e.x, e.y, '#ef4444', 18);
            if (s.shield) {
              s.shield = false;
              setShieldActive(false);
              s.invulnMs = 900;
              playArcadeSfx('powerup');
            } else {
              s.lives -= 1;
              setLives(s.lives);
              s.invulnMs = 1200;
              if (s.lives <= 0) {
                s.phase = 'over';
                setPhase('over');
                playArcadeSfx('gameover');
                onScore(s.score);
              } else {
                playArcadeSfx('boom');
              }
            }
            continue;
          }

          if (e.y > H + 40) s.enemies.splice(i, 1);
        }

        // Pickups
        for (let i = s.pickups.length - 1; i >= 0; i--) {
          const p = s.pickups[i];
          p.y += 2.2;
          if (Math.hypot(p.x - s.px, p.y - s.py) < 28) {
            s.pickups.splice(i, 1);
            playArcadeSfx('powerup');
            if (p.kind === 'triple') {
              s.tripleMs = 7000;
              setTripleTimer(7);
            } else {
              s.shield = true;
              setShieldActive(true);
            }
            continue;
          }
          if (p.y > H + 30) s.pickups.splice(i, 1);
        }
      }

      if (s.shake > 0) s.shake = Math.max(0, s.shake - 0.6);

      // Render frame
      ctx.save();
      if (s.shake > 0) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#070815');
      bg.addColorStop(1, '#120b24');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Stars
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const st of s.stars) {
        ctx.globalAlpha = 0.3 + st.s * 0.35;
        ctx.fillRect(st.x, st.y, st.s, st.s);
      }
      ctx.globalAlpha = 1;

      // Pickups
      for (const p of s.pickups) {
        ctx.save();
        ctx.shadowColor = p.kind === 'triple' ? '#facc15' : '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fillStyle = p.kind === 'triple' ? '#facc15' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.kind === 'triple' ? '3X' : 'S', p.x, p.y + 0.5);
        ctx.restore();
      }

      // Enemies
      for (const e of s.enemies) {
        ctx.save();
        ctx.translate(e.x, e.y);
        if (e.kind === 'meteor') {
          ctx.fillStyle = '#78350f';
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, e.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.shadowColor = e.kind === 'ace' ? '#c084fc' : '#f43f5e';
          ctx.shadowBlur = 12;
          ctx.fillStyle = e.kind === 'ace' ? '#a855f7' : '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(0, e.r);
          ctx.lineTo(-e.r, -e.r * 0.7);
          ctx.lineTo(0, -e.r * 0.25);
          ctx.lineTo(e.r, -e.r * 0.7);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Bullets
      ctx.save();
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#7dd3fc';
      for (const b of s.bullets) {
        ctx.beginPath();
        ctx.roundRect(b.x - 2.5, b.y - 10, 5, 16, 3);
        ctx.fill();
      }
      ctx.restore();

      // Player starship
      if (s.invulnMs <= 0 || Math.floor(now / 80) % 2 === 0) {
        ctx.save();
        ctx.translate(s.px, s.py);

        // Thruster flame
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(-6, 14);
        ctx.lineTo(0, 26 + Math.random() * 8);
        ctx.lineTo(6, 14);
        ctx.closePath();
        ctx.fill();

        // Ship hull
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(18, 16);
        ctx.lineTo(6, 11);
        ctx.lineTo(0, 15);
        ctx.lineTo(-6, 11);
        ctx.lineTo(-18, 16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.ellipse(0, -2, 5, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        if (s.shield) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(0, 0, 27, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Explosion particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.04;
        if (p.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [onScore, tripleTimer]);

  const movePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || stateRef.current.phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    stateRef.current.px = Math.max(24, Math.min(W - 24, x));
    stateRef.current.py = Math.max(H * 0.45, Math.min(H - 36, y));
  };

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="flex w-full max-w-[420px] items-center justify-between gap-2 text-xs font-bold tabular-nums">
        <span className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-sky-600 dark:text-sky-300">
          Score: {score}
        </span>
        <div className="flex items-center gap-1.5">
          {shieldActive && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2 py-1 text-[10px] text-sky-400">
              <Shield className="h-3 w-3" /> Shield
            </span>
          )}
          {tripleTimer > 0 && (
            <span className="rounded-md bg-yellow-400/20 px-2 py-1 text-[10px] text-yellow-400">
              3X · {tripleTimer}s
            </span>
          )}
          <span className="inline-flex items-center gap-0.5">
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                className={`h-4 w-4 ${i < lives ? 'fill-rose-500 text-rose-500' : 'text-zinc-600'}`}
              />
            ))}
          </span>
        </div>
        <span className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200">
          Best: {Math.max(bestScore, score)}
        </span>
      </div>

      <div
        className="relative w-full max-w-[420px] aspect-[420/520] overflow-hidden rounded-2xl border border-indigo-500/40 shadow-[0_18px_50px_-20px_rgba(99,102,241,0.55)] touch-none select-none"
        onMouseMove={(e) => {
          if (e.buttons === 1) movePointer(e.clientX, e.clientY);
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          movePointer(t.clientX, t.clientY);
        }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          movePointer(t.clientX, t.clientY);
        }}
      >
        <canvas ref={canvasRef} width={W} height={H} className="block h-full w-full" />

        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/68 backdrop-blur-[2px] p-5 text-center">
            <h4 className="font-display text-2xl font-extrabold text-white">
              {phase === 'over' ? 'Mission Failed!' : 'Space Blaster'}
            </h4>
            <p className="mt-1.5 text-xs text-zinc-300">
              {phase === 'over'
                ? `Score: ${score} · Best: ${Math.max(bestScore, score)}`
                : 'Auto-fire plasma · Collect 3X & Shield orbs!'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg hover:brightness-110 active:scale-95"
            >
              {phase === 'over' ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              <span>{phase === 'over' ? 'Launch Again' : 'Start Mission'}</span>
            </button>
          </div>
        )}
      </div>

      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        Drag with finger/mouse or use Arrow Keys / WASD · Auto-fire enabled
      </p>
    </div>
  );
}
