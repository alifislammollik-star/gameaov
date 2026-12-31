import { useEffect, useRef } from 'react';
import {
  getAccentThemeMeta,
  type AccentThemeId,
  type BgAnimationId,
  type SkyLayerPrefs,
} from '../utils/theme';

interface AnimatedBackgroundProps {
  isDark: boolean;
  accentTheme: AccentThemeId;
  animationStyle: BgAnimationId;
  skyPrefs: SkyLayerPrefs;
  dayProgress: number;
  nightProgress: number;
  paused?: boolean;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 229;
  const g = parseInt(clean.slice(2, 4), 16) || 9;
  const b = parseInt(clean.slice(4, 6), 16) || 20;
  return [r, g, b];
}

/** Maps 0..1 East-to-West progress into a smooth overhead parabolic sky arc */
function getCelestialArcPosition(progress: number): { leftPct: number; topPct: number } {
  const p = Math.max(0.04, Math.min(0.96, progress));
  const leftPct = 6 + p * 84; // Rises on left (East), sets on right (West)
  const norm = (p - 0.5) * 2; // -1..+1
  const topPct = 6 + 18 * norm * norm; // 24% near horizons, 6% at zenith
  return { leftPct, topPct };
}

export function AnimatedBackground({
  isDark,
  accentTheme,
  animationStyle,
  skyPrefs,
  dayProgress,
  nightProgress,
  paused = false,
}: AnimatedBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = getAccentThemeMeta(accentTheme);

  const effectiveStyle: Exclude<BgAnimationId, 'auto-sky'> =
    animationStyle === 'auto-sky' ? (isDark ? 'moonlight' : 'sunlight') : animationStyle;

  const allowMotion = skyPrefs.enableMotion;

  const isCanvasMode =
    (effectiveStyle === 'moonlight' && skyPrefs.showStars) ||
    (effectiveStyle === 'sunlight' && allowMotion) ||
    (effectiveStyle === 'starfield' && skyPrefs.showStars) ||
    effectiveStyle === 'fireflies' ||
    effectiveStyle === 'particles' ||
    effectiveStyle === 'snowfall' ||
    effectiveStyle === 'matrix';

  useEffect(() => {
    if (!isCanvasMode || paused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const staticOnly = !allowMotion || systemReduce;

    const [r1, g1, b1] = hexToRgbTuple(theme.primary);
    const [r2, g2, b2] = hexToRgbTuple(theme.secondary);

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // 1. Twinkling Stars + Shooting Meteors (only rendered when showStars is true)
    if (effectiveStyle === 'moonlight') {
      const count = width < 768 ? 65 : 115;
      const stars = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.88,
        r: 0.7 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        speed: 0.014 + Math.random() * 0.028,
        tinted: i % 5 === 0,
      }));

      let meteor: { x: number; y: number; vx: number; vy: number; life: number; maxLife: number } | null = null;
      let nextMeteorTimer = 110;

      const drawMoonlight = () => {
        ctx.clearRect(0, 0, width, height);

        for (const s of stars) {
          if (!staticOnly) s.phase += s.speed;
          const alpha = 0.25 + ((Math.sin(s.phase) + 1) / 2) * (isDark ? 0.74 : 0.36);
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          if (s.tinted) {
            ctx.fillStyle = `rgba(${r1}, ${g1}, ${b1}, ${alpha.toFixed(2)})`;
          } else {
            ctx.fillStyle = isDark
              ? `rgba(248, 250, 252, ${alpha.toFixed(2)})`
              : `rgba(71, 85, 105, ${(alpha * 0.5).toFixed(2)})`;
          }
          ctx.fill();
        }

        if (!staticOnly) {
          if (!meteor) {
            nextMeteorTimer--;
            if (nextMeteorTimer <= 0) {
              meteor = {
                x: Math.random() * width * 0.7 + width * 0.1,
                y: Math.random() * height * 0.28 + 20,
                vx: 6.5 + Math.random() * 3.5,
                vy: 2.6 + Math.random() * 1.8,
                life: 0,
                maxLife: 48,
              };
              nextMeteorTimer = 180 + Math.floor(Math.random() * 180);
            }
          } else {
            meteor.x += meteor.vx;
            meteor.y += meteor.vy;
            meteor.life++;
            const fade = Math.sin((meteor.life / meteor.maxLife) * Math.PI);
            const tailX = meteor.x - meteor.vx * 8;
            const tailY = meteor.y - meteor.vy * 8;
            const grad = ctx.createLinearGradient(tailX, tailY, meteor.x, meteor.y);
            grad.addColorStop(0, 'rgba(255,255,255,0)');
            grad.addColorStop(0.6, `rgba(${r1}, ${g1}, ${b1}, ${(fade * 0.55).toFixed(2)})`);
            grad.addColorStop(1, `rgba(255,255,255, ${(fade * 0.95).toFixed(2)})`);
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(meteor.x, meteor.y);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.stroke();
            if (meteor.life >= meteor.maxLife) meteor = null;
          }
          rafId = window.requestAnimationFrame(drawMoonlight);
        }
      };

      drawMoonlight();
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    // 2. Radiant Sun Floating Warm Motes
    if (effectiveStyle === 'sunlight') {
      const count = width < 768 ? 32 : 56;
      const motes = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vy: -(0.18 + Math.random() * 0.42),
        vx: (Math.random() - 0.5) * 0.25,
        r: 1.4 + Math.random() * 3.2,
        phase: Math.random() * Math.PI * 2,
        warm: i % 2 === 0,
      }));

      const drawSunlight = () => {
        ctx.clearRect(0, 0, width, height);
        for (const m of motes) {
          if (!staticOnly) {
            m.y += m.vy;
            m.x += m.vx + Math.sin(m.phase) * 0.14;
            m.phase += 0.02;
            if (m.y < -12) {
              m.y = height + 12;
              m.x = Math.random() * width;
            }
          }
          const alpha = (0.2 + ((Math.sin(m.phase) + 1) / 2) * 0.32) * (isDark ? 0.95 : 0.65);
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fillStyle = m.warm
            ? `rgba(251, 191, 36, ${alpha.toFixed(2)})`
            : `rgba(${r1}, ${g1}, ${b1}, ${(alpha * 0.8).toFixed(2)})`;
          ctx.fill();
        }
        if (!staticOnly) rafId = window.requestAnimationFrame(drawSunlight);
      };

      drawSunlight();
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    // 3. Fireflies & Rising Embers
    if (effectiveStyle === 'fireflies') {
      const count = width < 768 ? 42 : 78;
      const sparks = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vy: -(0.35 + Math.random() * 0.85),
        drift: (Math.random() - 0.5) * 0.5,
        r: 1.3 + Math.random() * 2.6,
        phase: Math.random() * Math.PI * 2,
        alt: i % 3 === 0,
      }));

      const drawFireflies = () => {
        ctx.clearRect(0, 0, width, height);
        for (const p of sparks) {
          if (!staticOnly) {
            p.y += p.vy;
            p.x += p.drift + Math.sin(p.phase) * 0.45;
            p.phase += 0.035;
            if (p.y < -10) {
              p.y = height + 10;
              p.x = Math.random() * width;
            }
            if (p.x < -10) p.x = width + 10;
            if (p.x > width + 10) p.x = -10;
          }
          const pulse = 0.3 + ((Math.sin(p.phase) + 1) / 2) * 0.65;
          const [cr, cg, cb] = p.alt ? [r2, g2, b2] : [r1, g1, b1];
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.5);
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${(pulse * 0.95).toFixed(2)})`);
          grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 3.5, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }
        if (!staticOnly) rafId = window.requestAnimationFrame(drawFireflies);
      };

      drawFireflies();
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    // 4. Snowfall
    if (effectiveStyle === 'snowfall') {
      const count = width < 768 ? 55 : 100;
      const flakes = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vy: 0.55 + Math.random() * 1.15,
        r: 1.1 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
        tinted: i % 6 === 0,
      }));

      const drawSnow = () => {
        ctx.clearRect(0, 0, width, height);
        for (const f of flakes) {
          if (!staticOnly) {
            f.y += f.vy;
            f.x += Math.sin(f.phase) * 0.45;
            f.phase += 0.02;
            if (f.y > height + 8) {
              f.y = -8;
              f.x = Math.random() * width;
            }
          }
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = f.tinted
            ? `rgba(${r1}, ${g1}, ${b1}, ${isDark ? 0.45 : 0.35})`
            : isDark
            ? 'rgba(241, 245, 249, 0.55)'
            : 'rgba(100, 116, 139, 0.35)';
          ctx.fill();
        }
        if (!staticOnly) rafId = window.requestAnimationFrame(drawSnow);
      };

      drawSnow();
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    // 5. Matrix / Neon Rain Streaks
    if (effectiveStyle === 'matrix') {
      const count = width < 768 ? 32 : 62;
      const drops = Array.from({ length: count }, (_, i) => ({
        x: (i / count) * width + Math.random() * 14,
        y: Math.random() * height,
        len: 42 + Math.random() * 88,
        speed: 3.2 + Math.random() * 4.2,
        alt: i % 3 === 0,
      }));

      const drawMatrix = () => {
        ctx.clearRect(0, 0, width, height);
        for (const d of drops) {
          if (!staticOnly) {
            d.y += d.speed;
            if (d.y - d.len > height) {
              d.y = -d.len;
              d.x = Math.random() * width;
            }
          }
          const [cr, cg, cb] = d.alt ? [r2, g2, b2] : [r1, g1, b1];
          const grad = ctx.createLinearGradient(d.x, d.y - d.len, d.x, d.y);
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0)`);
          grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, ${isDark ? 0.52 : 0.34})`);
          ctx.beginPath();
          ctx.moveTo(d.x, d.y - d.len);
          ctx.lineTo(d.x, d.y);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        if (!staticOnly) rafId = window.requestAnimationFrame(drawMatrix);
      };

      drawMatrix();
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    // 6. Cyber Mesh Particles
    if (effectiveStyle === 'particles') {
      const count = width < 768 ? 34 : 58;
      const nodes = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.48,
        vy: (Math.random() - 0.5) * 0.48,
        size: 1.4 + Math.random() * 2.2,
        alt: i % 3 === 0,
      }));

      const drawParticles = () => {
        ctx.clearRect(0, 0, width, height);
        const maxDist = width < 768 ? 105 : 140;

        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (!staticOnly) {
            n.x += n.vx;
            n.y += n.vy;
            if (n.x < 0 || n.x > width) n.vx *= -1;
            if (n.y < 0 || n.y > height) n.vy *= -1;
          }

          const [cr, cg, cb] = n.alt ? [r2, g2, b2] : [r1, g1, b1];
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.size, 0, Math.PI * 2);
          ctx.fillStyle = isDark
            ? `rgba(${cr}, ${cg}, ${cb}, 0.72)`
            : `rgba(${cr}, ${cg}, ${cb}, 0.48)`;
          ctx.fill();

          for (let j = i + 1; j < nodes.length; j++) {
            const m = nodes[j];
            const dist = Math.hypot(n.x - m.x, n.y - m.y);
            if (dist < maxDist) {
              const alpha = (1 - dist / maxDist) * (isDark ? 0.24 : 0.16);
              ctx.beginPath();
              ctx.moveTo(n.x, n.y);
              ctx.lineTo(m.x, m.y);
              ctx.strokeStyle = `rgba(${r1}, ${g1}, ${b1}, ${alpha.toFixed(3)})`;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }
        }

        if (!staticOnly) rafId = window.requestAnimationFrame(drawParticles);
      };

      drawParticles();
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    // 7. Warp Starfield
    const starCount = width < 768 ? 75 : 130;
    const stars = Array.from({ length: starCount }, (_, i) => ({
      x: (Math.random() - 0.5) * width * 1.4,
      y: (Math.random() - 0.5) * height * 1.4,
      z: Math.random() * 900 + 80,
      tint: i % 4 === 0 ? 1 : i % 7 === 0 ? 2 : 0,
    }));

    const drawStars = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height * 0.42;

      for (const s of stars) {
        if (!staticOnly) {
          s.z -= 2.4;
          if (s.z <= 12) {
            s.x = (Math.random() - 0.5) * width * 1.4;
            s.y = (Math.random() - 0.5) * height * 1.4;
            s.z = 980;
          }
        }
        const k = 280 / s.z;
        const px = cx + s.x * k;
        const py = cy + s.y * k;
        if (px < -10 || px > width + 10 || py < -10 || py > height + 10) continue;

        const prevK = 280 / (s.z + 18);
        const ppx = cx + s.x * prevK;
        const ppy = cy + s.y * prevK;
        const brightness = Math.min(1, (980 - s.z) / 700);
        const size = Math.max(0.8, (1 - s.z / 980) * 2.5);

        let strokeColor: string;
        if (s.tint === 1) {
          strokeColor = `rgba(${r1}, ${g1}, ${b1}, ${(brightness * (isDark ? 0.85 : 0.55)).toFixed(2)})`;
        } else if (s.tint === 2) {
          strokeColor = `rgba(${r2}, ${g2}, ${b2}, ${(brightness * (isDark ? 0.8 : 0.5)).toFixed(2)})`;
        } else {
          strokeColor = isDark
            ? `rgba(244, 244, 248, ${(brightness * 0.65).toFixed(2)})`
            : `rgba(82, 82, 91, ${(brightness * 0.35).toFixed(2)})`;
        }

        ctx.beginPath();
        ctx.moveTo(ppx, ppy);
        ctx.lineTo(px, py);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = size;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      if (!staticOnly) rafId = window.requestAnimationFrame(drawStars);
    };

    drawStars();
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isCanvasMode, effectiveStyle, isDark, theme.primary, theme.secondary, allowMotion, paused]);

  const moonArc = getCelestialArcPosition(nightProgress);
  const sunArc = getCelestialArcPosition(dayProgress);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-500"
      style={{ backgroundColor: isDark ? theme.darkSurface : '#FFFFFF' }}
      aria-hidden="true"
    >
      {/* Top Hero Atmospheric Wash */}
      <div
        className="absolute inset-x-0 top-0 h-[620px] transition-opacity duration-500"
        style={{
          background: isDark
            ? `radial-gradient(ellipse 82% 62% at 50% -10%, rgba(${theme.glowRgb}, 0.24), transparent 72%)`
            : `radial-gradient(ellipse 82% 58% at 50% -10%, rgba(${theme.glowRgb}, 0.08), transparent 72%)`,
        }}
      />

      {/* Celestial Moon Arcing East -> West */}
      {effectiveStyle === 'moonlight' && skyPrefs.showMoon && (
        <div
          className="absolute -translate-x-1/2 transition-[left,top] duration-1000 ease-out"
          style={{
            left: `${moonArc.leftPct.toFixed(2)}%`,
            top: `${moonArc.topPct.toFixed(2)}%`,
          }}
        >
          <div className={allowMotion ? 'celestial-float relative' : 'relative'}>
            <div
              className="absolute -inset-16 rounded-full blur-3xl opacity-60"
              style={{
                background: `radial-gradient(circle, rgba(${theme.glowRgb}, ${
                  isDark ? '0.32' : '0.16'
                }) 0%, rgba(226, 232, 240, 0.14) 45%, transparent 72%)`,
              }}
            />
            <div
              className="relative h-20 w-20 rounded-full sm:h-28 sm:w-28"
              style={{
                background: isDark
                  ? 'radial-gradient(circle at 32% 32%, #ffffff 0%, #e2e8f0 48%, #94a3b8 100%)'
                  : 'radial-gradient(circle at 32% 32%, #f8fafc 0%, #e2e8f0 52%, #cbd5e1 100%)',
                boxShadow: isDark
                  ? `0 0 55px 8px rgba(226, 232, 240, 0.28), 0 0 90px 18px rgba(${theme.glowRgb}, 0.22)`
                  : `0 0 40px 6px rgba(148, 163, 184, 0.28)`,
                opacity: isDark ? 0.88 : 0.65,
              }}
            >
              <span className="absolute top-4 left-5 h-3.5 w-3.5 rounded-full bg-slate-400/25 sm:h-4.5 sm:w-4.5" />
              <span className="absolute bottom-5 right-6 h-5 w-5 rounded-full bg-slate-500/20 sm:h-6 sm:w-6" />
              <span className="absolute top-11 right-4 h-2.5 w-2.5 rounded-full bg-slate-400/25" />
            </div>
          </div>
        </div>
      )}

      {/* Radiant Sun Arcing East -> West */}
      {effectiveStyle === 'sunlight' && skyPrefs.showSun && (
        <div
          className="absolute -translate-x-1/2 transition-[left,top] duration-1000 ease-out"
          style={{
            left: `${sunArc.leftPct.toFixed(2)}%`,
            top: `${sunArc.topPct.toFixed(2)}%`,
          }}
        >
          <div className={allowMotion ? 'celestial-float relative' : 'relative'}>
            <div
              className={`${allowMotion ? 'sun-rays-spin ' : ''}absolute -inset-24 rounded-full opacity-55 sm:-inset-32`}
              style={{
                background: `conic-gradient(from 0deg, transparent 0deg 18deg, rgba(251, 191, 36, ${
                  isDark ? '0.24' : '0.32'
                }) 24deg, transparent 32deg 58deg, rgba(${theme.glowRgb}, ${
                  isDark ? '0.26' : '0.2'
                }) 64deg, transparent 72deg 108deg, rgba(251, 191, 36, ${
                  isDark ? '0.24' : '0.32'
                }) 116deg, transparent 126deg 168deg, rgba(${theme.glowRgb}, ${
                  isDark ? '0.26' : '0.2'
                }) 176deg, transparent 186deg 228deg, rgba(251, 191, 36, ${
                  isDark ? '0.24' : '0.32'
                }) 236deg, transparent 246deg 288deg, rgba(${theme.glowRgb}, ${
                  isDark ? '0.26' : '0.2'
                }) 296deg, transparent 306deg 360deg)`,
                maskImage: 'radial-gradient(circle, black 15%, transparent 70%)',
                WebkitMaskImage: 'radial-gradient(circle, black 15%, transparent 70%)',
              }}
            />
            <div
              className="relative h-20 w-20 rounded-full sm:h-28 sm:w-28"
              style={{
                background: `radial-gradient(circle at 35% 35%, #fef08a 0%, #f59e0b 54%, ${theme.primary} 100%)`,
                boxShadow: `0 0 65px 14px rgba(251, 191, 36, ${
                  isDark ? '0.36' : '0.42'
                }), 0 0 110px 26px rgba(${theme.glowRgb}, 0.22)`,
                opacity: isDark ? 0.88 : 0.82,
              }}
            />
          </div>
        </div>
      )}

      {/* Aurora Mode: Dual Orbiting Plasma Orbs + Horizon Grid */}
      {effectiveStyle === 'aurora' && (
        <>
          <div
            className={`${allowMotion ? 'gaming-ambient-glow ' : ''}absolute -left-36 top-16 h-[540px] w-[540px] rounded-full blur-3xl`}
            style={{
              background: `radial-gradient(circle at center, rgba(${theme.glowRgb}, ${
                isDark ? '0.28' : '0.12'
              }), transparent 70%)`,
            }}
          />
          <div
            className={`${allowMotion ? 'gaming-ambient-glow-reverse ' : ''}absolute -right-32 top-1/3 h-[580px] w-[580px] rounded-full blur-3xl`}
            style={{
              background: `radial-gradient(circle at center, ${theme.secondary}${
                isDark ? '38' : '18'
              }, rgba(${theme.glowRgb}, 0.06) 48%, transparent 72%)`,
            }}
          />
          <div className="gaming-bg-grid absolute inset-0 opacity-60" />
        </>
      )}

      {/* Synth Grid Waves Mode */}
      {effectiveStyle === 'waves' && (
        <>
          <div
            className={`${allowMotion ? 'gaming-ambient-glow-reverse ' : ''}absolute inset-x-0 top-1/4 mx-auto h-[380px] w-[75%] rounded-full blur-3xl`}
            style={{
              background: `radial-gradient(ellipse at center, rgba(${theme.glowRgb}, ${
                isDark ? '0.22' : '0.1'
              }), transparent 70%)`,
            }}
          />
          <div
            className={`${allowMotion ? 'synth-grid-scroll ' : ''}absolute inset-0 opacity-75`}
            style={{
              backgroundImage: `linear-gradient(to right, rgba(${theme.glowRgb}, ${
                isDark ? '0.13' : '0.07'
              }) 1px, transparent 1px), linear-gradient(to bottom, rgba(${theme.glowRgb}, ${
                isDark ? '0.13' : '0.07'
              }) 1px, transparent 1px)`,
              backgroundSize: '56px 56px',
            }}
          />
          {allowMotion && (
            <div
              className="synth-scanline absolute inset-x-0 h-44 opacity-50"
              style={{
                background: `linear-gradient(to bottom, transparent, rgba(${theme.glowRgb}, ${
                  isDark ? '0.16' : '0.08'
                }), transparent)`,
              }}
            />
          )}
        </>
      )}

      {/* Static Calm Mode Grid */}
      {effectiveStyle === 'static' && (
        <div className="gaming-bg-grid absolute inset-0 opacity-40" />
      )}

      {/* Canvas Layer for Star/Sun/Particle/Firefly/Snow/Rain Animations */}
      {isCanvasMode && (
        <>
          <div className="gaming-bg-grid absolute inset-0 opacity-20" />
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        </>
      )}

      {/* Soft Edge Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 95% 88% at 50% 45%, transparent 56%, rgba(0, 0, 0, 0.36) 100%)'
            : 'radial-gradient(ellipse 95% 88% at 50% 45%, transparent 66%, rgba(15, 23, 42, 0.03) 100%)',
        }}
      />
    </div>
  );
}
