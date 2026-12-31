import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Dices,
  Download,
  Shuffle,
  Star,
} from 'lucide-react';
import type { Game } from '../types/game';
import type { GameStatsSummary } from '../lib/community';
import type { TranslationStrings } from '../utils/i18n';
import { getFallbackGradient, getSizeBadgeClass } from '../utils/catalog';

interface FeaturedHeroProps {
  games: Game[];
  savedSet: Set<number>;
  statsMap?: Record<number, GameStatsSummary>;
  creatorPhotos?: string[];
  adminPhotos?: string[];
  adminName?: string;
  t?: TranslationStrings;
  onSelect: (game: Game) => void;
  onToggleSave: (gameId: number) => void;
  onRandom: () => void;
}

const DRAG_THRESHOLD = 72;
const CLICK_THRESHOLD = 8;
const HERO_AUTO_MS = 3800;
const CREATOR_AUTO_MS = 3800;

function getCircularOffset(index: number, activeIndex: number, total: number): number {
  let diff = index - activeIndex;
  const half = Math.floor(total / 2);
  if (diff > half) diff -= total;
  if (diff < -half) diff += total;
  return diff;
}

export function FeaturedHero({
  games,
  savedSet,
  statsMap,
  creatorPhotos = [],
  adminPhotos = [],
  adminName = '',
  t,
  onSelect,
  onToggleSave,
  onRandom,
}: FeaturedHeroProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [imgFailedMap, setImgFailedMap] = useState<Record<number, boolean>>({});

  // Interactive 2D grab & throw physics
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [fling, setFling] = useState<{ x: number; y: number; rot: number } | null>(null);
  const [isShuffling, setIsShuffling] = useState(false);

  // Live 3D holographic tilt & glare on hovered front card
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  // Left-side Creator rotating card deck with interactive mobile-friendly FX
  const [creatorIdx, setCreatorIdx] = useState(0);
  const [creatorPaused, setCreatorPaused] = useState(false);
  const [creatorImgFailed, setCreatorImgFailed] = useState<Record<number, boolean>>({});
  const [adminIdx, setAdminIdx] = useState(0);
  const [adminPaused, setAdminPaused] = useState(false);
  const [adminImgFailed, setAdminImgFailed] = useState<Record<number, boolean>>({});
  const [creatorTilt, setCreatorTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const [creatorFx, setCreatorFx] = useState<{ cls: string; key: number } | null>(null);
  const [creatorSparks, setCreatorSparks] = useState<
    { id: number; x: number; y: number; dx: number; dy: number; color: string; size: number }[]
  >([]);
  const [creatorRing, setCreatorRing] = useState<{ id: number; x: number; y: number } | null>(null);
  const [creatorDragX, setCreatorDragX] = useState(0);
  const creatorFxStepRef = useRef(0);
  const creatorFxTimerRef = useRef<number | null>(null);
  const creatorPointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const creatorSwipedRef = useRef(false);

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const velocityRef = useRef({ vx: 0, vy: 0 });
  const activePointerIdRef = useRef<number | null>(null);
  const dragDistanceRef = useRef(0);
  const flingTimerRef = useRef<number | null>(null);
  const shuffleTimerRef = useRef<number | null>(null);

  const count = games.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const activeGame = games[safeIndex];

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const handleShuffleDeck = useCallback(() => {
    if (count <= 1 || isShuffling) return;
    setIsShuffling(true);
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    if (shuffleTimerRef.current) window.clearTimeout(shuffleTimerRef.current);
    shuffleTimerRef.current = window.setTimeout(() => {
      setActiveIndex((prev) => {
        if (count <= 2) return (prev + 1) % count;
        const jump = 1 + Math.floor(Math.random() * (count - 1));
        return (prev + jump) % count;
      });
      setIsShuffling(false);
    }, 340);
  }, [count, isShuffling]);

  useEffect(() => {
    return () => {
      if (flingTimerRef.current) window.clearTimeout(flingTimerRef.current);
      if (shuffleTimerRef.current) window.clearTimeout(shuffleTimerRef.current);
      if (creatorFxTimerRef.current) window.clearTimeout(creatorFxTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (count <= 1 || paused || isDragging || isShuffling) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, HERO_AUTO_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, isDragging, isShuffling]);

  const cleanCreatorPhotos = creatorPhotos.filter(
    (p) => typeof p === 'string' && p.trim().length > 0
  );
  const creatorCount = cleanCreatorPhotos.length;
  const safeCreatorIdx = creatorCount > 0 ? creatorIdx % creatorCount : 0;

  const cleanAdminPhotos = adminPhotos.filter(
    (p) => typeof p === 'string' && p.trim().length > 0
  );
  const adminCount = cleanAdminPhotos.length;
  const safeAdminIdx = adminCount > 0 ? adminIdx % adminCount : 0;
  const displayAdminName = adminName.trim() || 'Admin';
  const hasAnyPortrait = creatorCount > 0 || adminCount > 0;

  useEffect(() => {
    if (creatorPaused || creatorCount <= 1) return;
    const timer = window.setInterval(() => {
      setCreatorIdx((prev) => (prev + 1) % creatorCount);
    }, CREATOR_AUTO_MS);
    return () => window.clearInterval(timer);
  }, [creatorPaused, creatorCount]);

  useEffect(() => {
    if (adminPaused || adminCount <= 1) return;
    const timer = window.setInterval(() => {
      setAdminIdx((prev) => (prev + 1) % adminCount);
    }, CREATOR_AUTO_MS);
    return () => window.clearInterval(timer);
  }, [adminPaused, adminCount]);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (count <= 1 || fling || isShuffling) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const now = performance.now();
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    lastMoveRef.current = { x: e.clientX, y: e.clientY, t: now };
    velocityRef.current = { vx: 0, vy: 0 };
    activePointerIdRef.current = e.pointerId;
    dragDistanceRef.current = 0;
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    setIsDragging(true);
    setDrag({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (!isDragging) return;

    const rubber = (val: number, max: number) =>
      Math.abs(val) <= max ? val : Math.sign(val) * (max + (Math.abs(val) - max) * 0.28);

    const onMove = (e: PointerEvent) => {
      if (!pointerStartRef.current) return;
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;

      const dx = e.clientX - pointerStartRef.current.x;
      const dy = e.clientY - pointerStartRef.current.y;
      dragDistanceRef.current = Math.max(dragDistanceRef.current, Math.hypot(dx, dy));

      const now = performance.now();
      if (lastMoveRef.current) {
        const dt = Math.max(8, now - lastMoveRef.current.t);
        velocityRef.current = {
          vx: (e.clientX - lastMoveRef.current.x) / dt,
          vy: (e.clientY - lastMoveRef.current.y) / dt,
        };
      }
      lastMoveRef.current = { x: e.clientX, y: e.clientY, t: now };

      setDrag({ x: rubber(dx, 260), y: rubber(dy, 110) });
    };

    const onEnd = (e: PointerEvent) => {
      if (!pointerStartRef.current) return;
      const dx = e.clientX - pointerStartRef.current.x;
      const dy = e.clientY - pointerStartRef.current.y;
      const { vx, vy } = velocityRef.current;
      const speed = Math.hypot(vx, vy);

      pointerStartRef.current = null;
      lastMoveRef.current = null;
      activePointerIdRef.current = null;
      setIsDragging(false);

      const shouldThrow =
        Math.abs(dx) >= DRAG_THRESHOLD ||
        Math.abs(dy) >= 95 ||
        (Math.hypot(dx, dy) >= 30 && speed >= 0.42);

      if (shouldThrow) {
        const goNext = Math.abs(dx) >= 12 ? dx < 0 : vx <= 0;
        const launchX = (dx >= 0 ? 1 : -1) * Math.max(360, Math.abs(dx) + 240);
        const launchY = Math.max(-220, Math.min(220, dy * 1.4 + vy * 120));
        const launchRot = (dx >= 0 ? 1 : -1) * 26;

        setFling({ x: launchX, y: launchY, rot: launchRot });
        if (flingTimerRef.current) window.clearTimeout(flingTimerRef.current);
        flingTimerRef.current = window.setTimeout(() => {
          if (goNext) {
            handleNext();
          } else {
            handlePrev();
          }
          setFling(null);
          setDrag({ x: 0, y: 0 });
        }, 210);
      } else {
        setDrag({ x: 0, y: 0 });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [isDragging, handleNext, handlePrev]);

  const handleFrontCardMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isDragging || fling || isShuffling) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setTilt({
      rx: (0.5 - py) * 18,
      ry: (px - 0.5) * 20,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const handleCreatorMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setCreatorTilt({
      rx: (0.5 - py) * 18,
      ry: (px - 0.5) * 20,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const resetCreatorTilt = () => {
    setCreatorTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const triggerCreatorFunFx = (clientX?: number, clientY?: number, rect?: DOMRect) => {
    const fxList = [
      'creator-fx-spin',
      'creator-fx-jelly',
      'creator-fx-toss',
      'creator-fx-pulse',
      'creator-fx-shake',
    ];
    const cls = fxList[creatorFxStepRef.current % fxList.length];
    creatorFxStepRef.current += 1;
    const fxKey = Date.now() + Math.floor(Math.random() * 1000);
    setCreatorFx({ cls, key: fxKey });
    if (creatorFxTimerRef.current) window.clearTimeout(creatorFxTimerRef.current);
    creatorFxTimerRef.current = window.setTimeout(() => setCreatorFx(null), 700);

    const originX = rect && typeof clientX === 'number' ? Math.max(10, Math.min(rect.width - 10, clientX - rect.left)) : 90;
    const originY = rect && typeof clientY === 'number' ? Math.max(10, Math.min(rect.height - 10, clientY - rect.top)) : 120;
    setCreatorRing({ id: fxKey, x: originX, y: originY });

    const colors = [
      'var(--color-orange-400)',
      'var(--color-orange-300)',
      '#ffffff',
      'var(--color-orange-500)',
      'var(--color-amber-400)',
    ];
    const newSparks = Array.from({ length: 12 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
      const dist = 42 + Math.random() * 58;
      return {
        id: fxKey + i,
        x: originX,
        y: originY,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        color: colors[i % colors.length],
        size: 5 + Math.random() * 4,
      };
    });
    setCreatorSparks(newSparks);
    window.setTimeout(() => {
      setCreatorSparks((curr) => (curr.length && curr[0].id >= fxKey ? [] : curr));
      setCreatorRing((curr) => (curr?.id === fxKey ? null : curr));
    }, 760);
  };

  const handleCreatorPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    creatorPointerStartRef.current = { x: e.clientX, y: e.clientY };
    creatorSwipedRef.current = false;
    setCreatorPaused(true);
  };

  const handleCreatorPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!creatorPointerStartRef.current) return;
    const dx = e.clientX - creatorPointerStartRef.current.x;
    if (Math.abs(dx) > 8) {
      creatorSwipedRef.current = true;
      setCreatorDragX(Math.max(-68, Math.min(68, dx * 0.72)));
    }
  };

  const handleCreatorPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!creatorPointerStartRef.current) return;
    const dx = e.clientX - creatorPointerStartRef.current.x;
    const rect = e.currentTarget.getBoundingClientRect();
    creatorPointerStartRef.current = null;
    setCreatorDragX(0);
    setCreatorPaused(false);

    if (creatorCount > 1 && Math.abs(dx) >= 34) {
      setCreatorIdx((prev) =>
        dx < 0 ? (prev + 1) % creatorCount : (prev - 1 + creatorCount) % creatorCount
      );
      triggerCreatorFunFx(e.clientX, e.clientY, rect);
    }
  };

  if (!activeGame) return null;

  const isSaved = savedSet.has(activeGame.id);
  const hasPoster = !imgFailedMap[activeGame.id] && Boolean(activeGame.imageUrl);
  const dragDist = Math.hypot(drag.x, drag.y);
  const dragProgress = fling ? 1 : Math.min(1, dragDist / 160);
  const dragDir = drag.x < -10 ? 1 : drag.x > 10 ? -1 : 0;

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-zinc-200/80 bg-[#090A0F] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)] dark:border-white/[0.09]"
      aria-label="Featured game spotlight"
    >
      {/* Full-Hero Adaptive Color Backdrop — tints the entire box using the active game's cover colors */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {hasPoster ? (
          <img
            key={`bg-${activeGame.id}`}
            src={activeGame.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() =>
              setImgFailedMap((prev) => ({ ...prev, [activeGame.id]: true }))
            }
            className="cover-glow-drift h-full w-full scale-150 object-cover object-center opacity-70 blur-[58px] saturate-[1.85] transition-all duration-700"
          />
        ) : (
          <div
            className={`h-full w-full bg-gradient-to-br ${getFallbackGradient(activeGame.id)} opacity-80`}
          />
        )}
        <div
          className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />
        {/* Balanced translucent scrim keeps the active cover's true color across the ENTIRE box while keeping white text sharp */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#090A0F]/68 via-[#090A0F]/46 to-[#090A0F]/22 rtl:bg-gradient-to-l" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090A0F]/62 via-transparent to-[#090A0F]/28" />
      </div>

      {/* Main Content Stage — Mobile: Creator (start) + Game Deck (end) on top, Copy below; Tablet: stacked left + deck right; Desktop: full 3-column spotlight */}
      <div
        className={`relative z-10 grid min-h-[320px] items-center gap-x-2 gap-y-5 p-3.5 pb-14 sm:min-h-[360px] sm:gap-x-6 sm:p-7 sm:pb-14 md:gap-x-0 md:gap-y-4 md:items-stretch lg:min-h-[430px] lg:gap-y-0 lg:py-9 lg:ps-9 lg:pe-4 xl:ps-11 xl:pe-6 ${
          hasAnyPortrait
            ? creatorCount > 0 && adminCount > 0
              ? 'grid-cols-[minmax(0,54%)_minmax(0,46%)] md:grid-cols-[minmax(0,48%)_minmax(0,52%)] lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,45%)] lg:gap-x-6 xl:grid-cols-[auto_minmax(0,1fr)_minmax(0,50%)] xl:gap-x-7'
              : 'grid-cols-2 md:grid-cols-[minmax(0,48%)_minmax(0,52%)] lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,45%)] lg:gap-x-6 xl:grid-cols-[auto_minmax(0,1fr)_minmax(0,50%)] xl:gap-x-7'
            : 'grid-cols-1 md:grid-cols-[minmax(0,48%)_minmax(0,52%)] lg:grid-cols-[minmax(0,49%)_minmax(0,51%)] xl:grid-cols-[minmax(0,46%)_minmax(0,54%)]'
        }`}
      >
        {/* Creator & Separate Admin Portrait Showcase */}
        {hasAnyPortrait && (
          <div className="relative z-30 flex min-w-0 items-end justify-center gap-2 sm:gap-3 md:col-start-1 md:row-start-1 md:justify-start md:self-end lg:col-start-1 lg:row-start-1 lg:gap-3.5 lg:self-center">
            {creatorCount > 0 && (
          <div
            className="creator-float-gentle relative z-30 shrink-0 select-none"
            style={{ perspective: '1000px' }}
            onMouseEnter={() => setCreatorPaused(true)}
            onMouseLeave={() => {
              setCreatorPaused(false);
              resetCreatorTilt();
            }}
          >
            {/* Breathing theme-synced energy halo behind the card */}
            <div
              aria-hidden="true"
              className="creator-energy-aura pointer-events-none absolute -inset-3 rounded-[26px] blur-xl sm:-inset-4"
            />

            {/* Peeking stacked back cards when multiple creator photos are uploaded */}
            {creatorCount > 1 && (
              <>
                {creatorCount > 2 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 hidden overflow-hidden rounded-[18px] border border-orange-500/45 bg-[#08080e] opacity-75 shadow-xl transition-transform duration-700 ease-[cubic-bezier(0.22,1.15,0.36,1)] sm:block"
                    style={{
                      transform:
                        safeCreatorIdx % 2 === 0
                          ? 'translate3d(10px, 5px, 0) rotate(7.5deg) scale(0.93)'
                          : 'translate3d(7px, 7px, 0) rotate(4.5deg) scale(0.92)',
                    }}
                  >
                    <img
                      src={cleanCreatorPhotos[(safeCreatorIdx + 2) % creatorCount]}
                      alt=""
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top opacity-80"
                    />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 hidden overflow-hidden rounded-[18px] border border-orange-400/60 bg-[#08080e] opacity-90 shadow-xl transition-transform duration-700 ease-[cubic-bezier(0.22,1.15,0.36,1)] sm:block"
                  style={{
                    transform:
                      safeCreatorIdx % 2 === 0
                        ? 'translate3d(-8px, 4px, 0) rotate(-6.5deg) scale(0.95)'
                        : 'translate3d(-11px, 6px, 0) rotate(-9deg) scale(0.94)',
                  }}
                >
                  <img
                    src={cleanCreatorPhotos[(safeCreatorIdx + 1) % creatorCount]}
                    alt=""
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top opacity-85"
                  />
                </div>
              </>
            )}

            <button
              key={creatorFx ? `fx-${creatorFx.key}` : 'fx-idle'}
              type="button"
              onPointerDown={handleCreatorPointerDown}
              onPointerMove={handleCreatorPointerMove}
              onPointerUp={handleCreatorPointerUp}
              onPointerCancel={() => {
                creatorPointerStartRef.current = null;
                setCreatorDragX(0);
                setCreatorPaused(false);
              }}
              onClick={(e) => {
                if (creatorSwipedRef.current) {
                  creatorSwipedRef.current = false;
                  return;
                }
                const rect = e.currentTarget.getBoundingClientRect();
                if (creatorCount > 1) {
                  setCreatorIdx((prev) => (prev + 1) % creatorCount);
                }
                triggerCreatorFunFx(e.clientX || undefined, e.clientY || undefined, rect);
              }}
              onMouseMove={handleCreatorMouseMove}
              aria-label="Alif Islam interactive portrait showcase"
              title={creatorCount > 1 ? 'Tap or swipe for fun animations!' : 'Tap for fun animation!'}
              style={{
                transform: creatorDragX
                  ? `translate3d(${creatorDragX}px, 0, 0) rotate(${creatorDragX * 0.14}deg) scale(1.03)`
                  : creatorTilt.active
                  ? `scale(1.03) rotateX(${creatorTilt.rx}deg) rotateY(${creatorTilt.ry}deg)`
                  : undefined,
                transition: creatorDragX
                  ? 'none'
                  : creatorTilt.active
                  ? 'transform 110ms ease-out'
                  : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`group/creator relative block touch-pan-y overflow-hidden rounded-[16px] p-[1.5px] shadow-[0_18px_42px_-14px_rgba(var(--gv-accent-rgb),0.46),0_12px_28px_-10px_rgba(0,0,0,0.92)] active:scale-95 sm:rounded-[18px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                adminCount > 0
                  ? 'h-[106px] w-[78px] min-[400px]:h-[120px] min-[400px]:w-[88px] sm:h-[168px] sm:w-[126px] md:h-[192px] md:w-[144px] lg:h-[256px] lg:w-[190px] xl:h-[282px] xl:w-[210px]'
                  : 'h-[160px] w-[120px] sm:h-[210px] sm:w-[158px] md:h-[192px] md:w-[144px] lg:h-[256px] lg:w-[190px] xl:h-[282px] xl:w-[210px]'
              } ${creatorFx?.cls ?? ''}`}
            >
              {/* Silky slow theme-matched metallic shimmer rim */}
              <span aria-hidden="true" className="creator-energy-spin pointer-events-none" />

              {/* Inner Portrait Frame */}
              <div className="relative h-full w-full overflow-hidden rounded-[16.5px] bg-[#08080e]">
                {/* Theme-matched studio backlight inside portrait frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 35%, rgba(var(--gv-accent-rgb), 0.28), rgba(8, 8, 14, 0.96) 78%)',
                  }}
                />

                {cleanCreatorPhotos.map((src, idx) => {
                  const isActive = idx === safeCreatorIdx;
                  return (
                    <div
                      key={`${idx}-${src.slice(0, 48)}`}
                      aria-hidden={!isActive}
                      className="absolute inset-0 transition-[opacity,transform,filter] duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        opacity: isActive ? 1 : 0,
                        transform: isActive ? 'scale(1) rotate(0deg)' : 'scale(0.94) rotate(-1.5deg)',
                        filter: isActive ? 'blur(0px)' : 'blur(2px)',
                      }}
                    >
                      {!creatorImgFailed[idx] ? (
                        <img
                          key={isActive ? `active-${safeCreatorIdx}` : `idle-${idx}`}
                          src={src}
                          alt="ALIF ISLAM"
                          draggable={false}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setCreatorImgFailed((prev) => ({ ...prev, [idx]: true }))
                          }
                          className={`relative h-full w-full object-cover object-top ${
                            isActive ? 'portrait-ken-burns' : ''
                          }`}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center px-3 text-center">
                          <span className="alif-name-on-dark font-signature inline-block text-2xl font-bold leading-tight normal-case">
                            Alif Islam
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Auto sheen glide on every photo change */}
                <div
                  key={`sheen-${safeCreatorIdx}`}
                  aria-hidden="true"
                  className="creator-auto-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                />

                {/* Specular mouse glare & sheen sweep */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                  style={{
                    opacity: creatorTilt.active ? 0.52 : 0,
                    background: `radial-gradient(circle at ${creatorTilt.gx}% ${creatorTilt.gy}%, rgba(255,255,255,0.5) 0%, rgba(var(--gv-accent-rgb),0.24) 32%, transparent 65%)`,
                    mixBlendMode: 'soft-light',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent -translate-x-[140%] skew-x-[-18deg] transition-transform duration-700 group-hover/creator:translate-x-[260%]"
                />

                {/* Bottom Scrim + Glowing Theme-Matched Handwriting Alif Islam Signature */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050508] via-[#050508]/85 to-transparent px-1.5 pt-6 pb-1.5 text-start sm:px-3 sm:pt-10 sm:pb-2.5">
                  <span
                    dir="ltr"
                    className={`alif-name-on-dark font-signature inline-block whitespace-nowrap font-bold normal-case ${
                      adminCount > 0
                        ? 'text-[12px] min-[400px]:text-[13.5px] sm:text-[19px] md:text-[21px] lg:text-[25px]'
                        : 'text-[18px] sm:text-[23px] lg:text-[25px]'
                    }`}
                  >
                    Alif Islam
                  </span>
                  {creatorCount > 1 && (
                    <div className="mt-1.5 flex items-center gap-1">
                      {cleanCreatorPhotos.map((_, dotIdx) => (
                        <span
                          key={dotIdx}
                          className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/25"
                        >
                          {dotIdx === safeCreatorIdx && (
                            <span
                              key={`dot-fill-${safeCreatorIdx}-${creatorPaused ? 'p' : 'r'}`}
                              className="hero-progress-fill absolute inset-0 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(var(--gv-accent-rgb),0.95)]"
                              style={{
                                animationDuration: `${CREATOR_AUTO_MS}ms`,
                                animationPlayState: creatorPaused ? 'paused' : 'running',
                              }}
                            />
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Theme-matched shockwave ring & spark burst on tap */}
                {creatorRing && (
                  <span
                    aria-hidden="true"
                    className="creator-ring-burst pointer-events-none absolute h-16 w-16 rounded-full border-2 border-orange-300 shadow-[0_0_14px_rgba(var(--gv-accent-rgb),0.95)]"
                    style={{ left: creatorRing.x, top: creatorRing.y }}
                  />
                )}
                {creatorSparks.map((sp) => (
                  <span
                    key={sp.id}
                    aria-hidden="true"
                    className="creator-spark pointer-events-none absolute rounded-full"
                    style={
                      {
                        left: sp.x,
                        top: sp.y,
                        width: sp.size,
                        height: sp.size,
                        backgroundColor: sp.color,
                        boxShadow: `0 0 8px ${sp.color}`,
                        '--spark-dx': `${sp.dx}px`,
                        '--spark-dy': `${sp.dy}px`,
                      } as React.CSSProperties
                    }
                  />
                ))}

                {/* Crisp inner glass bevel */}
                <div className="pointer-events-none absolute inset-0 rounded-[16.5px] ring-1 ring-inset ring-white/15" />
              </div>
            </button>
          </div>
            )}

            {/* Separate Admin Portrait Card alongside Owner */}
            {adminCount > 0 && (
              <div
                className="creator-float-gentle relative z-20 shrink-0 select-none"
                style={{ animationDelay: '1.1s' }}
                onMouseEnter={() => setAdminPaused(true)}
                onMouseLeave={() => setAdminPaused(false)}
              >
                <div
                  aria-hidden="true"
                  className="creator-energy-aura pointer-events-none absolute -inset-2 rounded-[22px] opacity-75 blur-xl"
                />
                {adminCount > 1 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 hidden overflow-hidden rounded-[16px] border border-orange-400/50 bg-[#08080e] opacity-85 shadow-lg transition-transform duration-700 ease-[cubic-bezier(0.22,1.15,0.36,1)] sm:block"
                    style={{
                      transform:
                        safeAdminIdx % 2 === 0
                          ? 'translate3d(6px, 4px, 0) rotate(6deg) scale(0.94)'
                          : 'translate3d(-6px, 4px, 0) rotate(-6deg) scale(0.94)',
                    }}
                  >
                    <img
                      src={cleanAdminPhotos[(safeAdminIdx + 1) % adminCount]}
                      alt=""
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top opacity-80"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (adminCount > 1) {
                      setAdminIdx((prev) => (prev + 1) % adminCount);
                    }
                  }}
                  aria-label={`${displayAdminName} admin portrait`}
                  title={adminCount > 1 ? 'Tap to view next admin photo' : displayAdminName}
                  className={`group/adm relative block overflow-hidden rounded-[14px] p-[1.5px] shadow-[0_14px_34px_-12px_rgba(var(--gv-accent-rgb),0.45),0_10px_24px_-10px_rgba(0,0,0,0.9)] transition-transform duration-300 hover:-translate-y-1 active:scale-95 sm:rounded-[16px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                    creatorCount > 0
                      ? 'h-[86px] w-[62px] min-[400px]:h-[98px] min-[400px]:w-[72px] sm:h-[132px] sm:w-[98px] md:h-[144px] md:w-[108px] lg:h-[188px] lg:w-[140px] xl:h-[212px] xl:w-[158px]'
                      : 'h-[160px] w-[120px] sm:h-[210px] sm:w-[158px] md:h-[192px] md:w-[144px] lg:h-[256px] lg:w-[190px] xl:h-[282px] xl:w-[210px]'
                  }`}
                >
                  <span aria-hidden="true" className="creator-energy-spin pointer-events-none" />
                  <div className="relative h-full w-full overflow-hidden rounded-[14.5px] bg-[#08080e]">
                    {cleanAdminPhotos.map((src, idx) => {
                      const isActive = idx === safeAdminIdx;
                      return (
                        <div
                          key={`adm-${idx}-${src.slice(0, 48)}`}
                          aria-hidden={!isActive}
                          className="absolute inset-0 transition-[opacity,transform,filter] duration-[800ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{
                            opacity: isActive ? 1 : 0,
                            transform: isActive ? 'scale(1)' : 'scale(0.94)',
                            filter: isActive ? 'blur(0px)' : 'blur(2px)',
                          }}
                        >
                          {!adminImgFailed[idx] ? (
                            <img
                              key={isActive ? `adm-active-${safeAdminIdx}` : `adm-idle-${idx}`}
                              src={src}
                              alt={displayAdminName}
                              draggable={false}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setAdminImgFailed((prev) => ({ ...prev, [idx]: true }))
                              }
                              className={`relative h-full w-full object-cover object-top ${
                                isActive ? 'portrait-ken-burns' : ''
                              }`}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center px-2 text-center">
                              <span className="alif-name-on-dark font-signature inline-block text-lg font-bold leading-tight normal-case">
                                {displayAdminName}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div
                      key={`adm-sheen-${safeAdminIdx}`}
                      aria-hidden="true"
                      className="creator-auto-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    />

                    {/* Bottom Scrim + Matching Glowing Signature Name */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050508] via-[#050508]/85 to-transparent px-1.5 pt-5 pb-1 text-start sm:px-2.5 sm:pt-9 sm:pb-2">
                      <span
                        dir="ltr"
                        className="alif-name-on-dark font-signature block truncate whitespace-nowrap text-[10.5px] font-bold normal-case min-[400px]:text-[12px] sm:text-[15.5px] md:text-[17px] lg:text-[19px]"
                      >
                        {displayAdminName}
                      </span>
                      {adminCount > 1 && (
                        <div className="mt-1 flex items-center gap-1">
                          {cleanAdminPhotos.map((_, dotIdx) => (
                            <span
                              key={dotIdx}
                              className="relative h-[2.5px] flex-1 overflow-hidden rounded-full bg-white/25"
                            >
                              {dotIdx === safeAdminIdx && (
                                <span
                                  key={`adm-dot-${safeAdminIdx}-${adminPaused ? 'p' : 'r'}`}
                                  className="hero-progress-fill absolute inset-0 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(var(--gv-accent-rgb),0.95)]"
                                  style={{
                                    animationDuration: `${CREATOR_AUTO_MS}ms`,
                                    animationPlayState: adminPaused ? 'paused' : 'running',
                                  }}
                                />
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Spotlight Game Copy & Actions */}
        <div
          className={`relative z-30 flex min-w-0 flex-col items-start md:pe-4 lg:pe-2 ${
            hasAnyPortrait
              ? 'col-span-2 row-start-2 md:col-span-1 md:col-start-1 md:row-start-2 md:self-start lg:col-start-2 lg:row-start-1 lg:self-center'
              : 'row-start-2 md:col-start-1 md:row-start-1 md:self-center'
          }`}
        >
          <div className="flex min-h-[82px] w-full flex-col justify-end overflow-hidden sm:min-h-[108px] lg:min-h-[132px]">
            <div key={activeGame.id} className="hero-text-swap">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-wider uppercase text-zinc-200/90">
                <span className="text-orange-400">{t?.spotlight ?? 'Spotlight'}</span>
                {creatorCount === 0 && (
                  <>
                    <span className="text-white/30" aria-hidden="true">·</span>
                    <span dir="ltr" className="alif-name-on-dark font-signature inline-block whitespace-nowrap text-[19px] font-bold leading-none normal-case sm:text-[22px]">
                      Alif Islam
                    </span>
                  </>
                )}
                {activeGame.size && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold normal-case leading-tight tabular-nums ${getSizeBadgeClass(
                      activeGame.sizeMB,
                      activeGame.size
                    )}`}
                  >
                    <Download className="h-3 w-3 shrink-0" />
                    {activeGame.size}
                  </span>
                )}
                {(() => {
                  const st = statsMap?.[activeGame.id];
                  const rc = st?.ratingCount ?? 0;
                  const avg = rc > 0 && st ? st.ratingSum / rc : 0;
                  return (
                    <span className={`inline-flex items-center gap-1 font-bold tabular-nums ${rc > 0 ? 'text-yellow-300' : 'text-zinc-300'}`}>
                      <Star className={`h-3 w-3 ${rc > 0 ? 'fill-yellow-400 text-yellow-400' : 'text-zinc-400'}`} />
                      {rc > 0 ? `${avg.toFixed(1)} (${rc})` : '—'}
                    </span>
                  );
                })()}
                {activeGame.build && (
                  <>
                    <span className="text-white/30" aria-hidden="true">·</span>
                    <span className="tabular-nums text-zinc-300">v{activeGame.build}</span>
                  </>
                )}
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="tabular-nums text-zinc-300">
                  {(activeGame.mirrorCount ?? activeGame.links.length)}{' '}
                  {(activeGame.mirrorCount ?? activeGame.links.length) === 1
                    ? (t?.mirror ?? 'mirror')
                    : (t?.mirrors ?? 'mirrors')}
                </span>
              </div>

              <h1 className="font-display mt-2 max-w-lg line-clamp-2 text-2xl font-extrabold leading-[1.08] tracking-tight text-white [text-wrap:balance] drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)] sm:text-3xl xl:text-[40px]">
                {activeGame.title}
              </h1>
            </div>
          </div>

          <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-200/80 sm:mt-2.5 sm:text-sm">
            {t?.heroSubtitle ?? 'Direct high-speed PC mirrors ready to download.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
            <button
              type="button"
              onClick={() => onSelect(activeGame)}
              className="group/dl gaming-cta-clip relative inline-flex h-11 items-center gap-2.5 overflow-hidden bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 ps-2.5 pe-5 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_14px_34px_-8px_rgba(var(--gv-accent-rgb),0.85),inset_0_1px_0_rgba(255,255,255,0.45)] transition-[transform,box-shadow,filter] duration-300 ease-out hover:-translate-y-0.5 hover:brightness-110 hover:shadow-[0_18px_42px_-8px_rgba(var(--gv-accent-rgb),0.95),inset_0_1px_0_rgba(255,255,255,0.55)] active:translate-y-0 active:scale-[0.98] whitespace-nowrap sm:h-12 sm:pe-6 sm:text-[13px]"
            >
              {/* Smooth GPU sheen glide */}
              <span
                className="energy-bar pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                aria-hidden="true"
              />
              {/* Tactical icon dock */}
              <span className="gaming-cta-clip-sm relative z-10 flex h-7 w-7 items-center justify-center bg-black/25 ring-1 ring-white/25 transition-transform duration-300 ease-out group-hover/dl:scale-105 sm:h-8 sm:w-8">
                <ArrowDownToLine className="h-3.5 w-3.5 transition-transform duration-300 ease-out group-hover/dl:translate-y-0.5 sm:h-4 sm:w-4" />
              </span>
              <span className="font-display relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                {t?.viewDownload ?? 'View & Download'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(activeGame.id)}
              className={`gaming-cta-clip-sm inline-flex h-11 items-center gap-1.5 px-3.5 text-xs font-bold uppercase tracking-wider backdrop-blur-md transition-all duration-200 whitespace-nowrap sm:h-12 sm:px-4 ${
                isSaved
                  ? 'bg-orange-500/35 text-white ring-1 ring-inset ring-orange-400/80 shadow-[0_8px_24px_-10px_rgba(var(--gv-accent-rgb),0.75)]'
                  : 'bg-black/45 text-white ring-1 ring-inset ring-white/25 hover:bg-white/15 hover:ring-white/45'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
              <span>{isSaved ? (t?.saved ?? 'Saved') : (t?.save ?? 'Save')}</span>
            </button>

            <button
              type="button"
              onClick={onRandom}
              className="gaming-cta-clip-sm hidden h-12 items-center gap-1.5 bg-black/35 px-4 text-xs font-bold uppercase tracking-wider text-zinc-200 backdrop-blur-md ring-1 ring-inset ring-white/18 transition-all duration-200 hover:bg-white/12 hover:text-white hover:ring-orange-400/60 whitespace-nowrap xl:inline-flex"
            >
              <Dices className="h-4 w-4 text-orange-400" />
              <span>{t?.random ?? 'Random'}</span>
            </button>
          </div>
        </div>

        {/* Interactive 3D Playable Card Deck — Visible on mobile next to Creator portrait & full-size on desktop */}
        <div
          className={`relative z-20 flex w-full select-none items-center justify-center touch-pan-y md:touch-none [--deck-x1:20px] [--deck-x2:38px] sm:[--deck-x1:52px] sm:[--deck-x2:88px] md:px-4 md:[--deck-x1:92px] md:[--deck-x2:156px] lg:px-4 lg:[--deck-x1:100px] lg:[--deck-x2:170px] xl:px-6 xl:[--deck-x1:124px] xl:[--deck-x2:214px] ${
            hasAnyPortrait
              ? 'col-start-2 row-start-1 md:col-start-2 md:row-start-1 md:row-span-2 md:self-center lg:col-start-3 lg:row-start-1 lg:row-span-1'
              : 'row-start-1 md:col-start-2 md:row-start-1 md:self-center'
          } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          onPointerDown={handlePointerDown}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          aria-label="Playable spotlight card deck"
          style={{ perspective: '1200px' }}
        >
          {/* Ambient radial glow that intensifies as you grab/fling */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-[170px] w-[170px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-500/24 blur-3xl transition-transform duration-300 md:h-[320px] md:w-[320px]"
            style={{
              transform: `translate(-50%, -50%) scale(${1 + dragProgress * 0.25})`,
              opacity: 0.55 + dragProgress * 0.45,
            }}
            aria-hidden="true"
          />

          <div className="relative flex h-[172px] w-full items-center justify-center sm:h-[224px] md:h-[320px] lg:h-[385px]">
            {games.map((g, idx) => {
              const offset = getCircularOffset(idx, safeIndex, count);
              if (Math.abs(offset) > 2) return null;

              const absOffset = Math.abs(offset);
              const isFront = offset === 0;
              const isIncoming = offset === dragDir;

              // Responsive unclipped fan geometry driven by CSS custom properties (--deck-x1 / --deck-x2)
              const baseVar =
                absOffset === 0
                  ? '0px'
                  : absOffset === 1
                  ? `calc(${Math.sign(offset)} * var(--deck-x1))`
                  : `calc(${Math.sign(offset)} * var(--deck-x2))`;
              const baseY = absOffset === 0 ? 0 : absOffset === 1 ? 8 : 18;
              const baseScale = absOffset === 0 ? 1 : absOffset === 1 ? 0.85 : 0.67;
              const baseRotateZ = offset * 6;
              const baseOpacity = absOffset === 0 ? 1 : absOffset === 1 ? 0.72 : 0.3;
              const zIndex = isFront ? 40 : 30 - absOffset * 10;

              let txCss = baseVar;
              let ty = baseY;
              let rz = baseRotateZ;
              let rx = 0;
              let ry = 0;
              let sc = baseScale;
              let op = baseOpacity;

              if (isShuffling) {
                // Playful burst-out shuffle choreography
                const side = offset === 0 ? (idx % 2 === 0 ? 1 : -1) : Math.sign(offset);
                txCss = `calc(${side} * (var(--deck-x1) + ${48 + absOffset * 32}px))`;
                ty = (idx % 2 === 0 ? -1 : 1) * 24;
                rz = side * 18;
                ry = side * 26;
                sc = 0.82;
                op = 0.72;
              } else if (isFront && fling) {
                txCss = `${fling.x}px`;
                ty = fling.y;
                rz = fling.rot;
                ry = fling.x > 0 ? 22 : -22;
                sc = 0.9;
                op = 0;
              } else if (isFront && isDragging) {
                txCss = `${drag.x}px`;
                ty = baseY + drag.y;
                rz = baseRotateZ + drag.x * 0.085;
                ry = Math.max(-24, Math.min(24, drag.x * 0.1));
                rx = Math.max(-18, Math.min(18, -drag.y * 0.12));
                sc = 1.055;
                op = Math.max(0.75, 1 - dragProgress * 0.18);
              } else if (isFront && tilt.active) {
                rx = tilt.rx;
                ry = tilt.ry;
                sc = 1.03;
              } else {
                // Side cards subtly open up & breathe as front card moves
                const extraX = Math.round(drag.x * 0.28 + (offset < 0 ? -1 : 1) * dragProgress * 10);
                txCss = `calc(${baseVar} + ${extraX}px)`;
                ty = baseY - (isIncoming ? dragProgress * 12 : 0);
                rz = baseRotateZ + drag.x * 0.015;
                sc = isIncoming
                  ? baseScale + dragProgress * 0.15
                  : Math.max(0.64, baseScale - dragProgress * 0.02);
                op = isIncoming
                  ? Math.min(1, baseOpacity + dragProgress * 0.22)
                  : Math.max(0.32, baseOpacity - dragProgress * 0.08);
              }

              const transitionCss = isDragging && isFront
                ? 'none'
                : isShuffling
                ? 'transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 280ms ease'
                : fling && isFront
                ? 'transform 220ms cubic-bezier(0.32, 0, 0.67, 0), opacity 200ms ease'
                : isFront && tilt.active
                ? 'transform 110ms ease-out, border-color 200ms ease, box-shadow 200ms ease'
                : 'transform 620ms cubic-bezier(0.22, 1.18, 0.36, 1), opacity 420ms ease, border-color 220ms ease, box-shadow 220ms ease';

              const hasImg = !imgFailedMap[g.id] && Boolean(g.imageUrl);

              return (
                <button
                  key={g.id}
                  type="button"
                  onMouseMove={isFront ? handleFrontCardMouseMove : undefined}
                  onMouseLeave={isFront ? resetTilt : undefined}
                  onClick={(e) => {
                    if (dragDistanceRef.current > CLICK_THRESHOLD || isShuffling) {
                      e.preventDefault();
                      return;
                    }
                    if (isFront) {
                      onSelect(g);
                    } else {
                      setActiveIndex(idx);
                    }
                  }}
                  aria-label={isFront ? `Open ${g.title}` : `Spotlight ${g.title}`}
                  style={{
                    transform: `translate3d(${txCss}, ${ty}px, 0) scale(${sc}) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`,
                    opacity: op,
                    zIndex,
                    transition: transitionCss,
                  }}
                  className={`group absolute h-[156px] sm:h-[208px] md:h-[265px] lg:h-[325px] aspect-[3/4] overflow-hidden rounded-2xl border bg-zinc-900 will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    absOffset === 2 ? 'hidden xl:block' : ''
                  } ${
                    isFront
                      ? isDragging
                        ? 'border-orange-400/90 shadow-[0_42px_90px_-14px_rgba(0,0,0,0.95),0_0_32px_-8px_rgba(var(--gv-accent-rgb),0.55)]'
                        : 'border-white/30 shadow-[0_30px_70px_-14px_rgba(0,0,0,0.94)] hover:border-orange-400/80'
                      : 'border-white/15 shadow-[0_18px_42px_-12px_rgba(0,0,0,0.85)] hover:border-white/40'
                  }`}
                >
                  {hasImg ? (
                    <img
                      src={g.imageUrl}
                      alt={g.title}
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgFailedMap((prev) => ({ ...prev, [g.id]: true }))
                      }
                      className="h-full w-full object-cover pointer-events-none"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getFallbackGradient(g.id)} p-4 text-center`}
                    >
                      <span className="font-display text-sm font-bold text-white">
                        {g.title}
                      </span>
                    </div>
                  )}

                  {/* Dynamic holographic glare following mouse tilt */}
                  {isFront && (
                    <div
                      className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                      style={{
                        opacity: tilt.active || isDragging ? 0.52 : 0,
                        background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.48) 0%, rgba(var(--gv-accent-rgb),0.18) 28%, rgba(255,255,255,0) 62%)`,
                        mixBlendMode: 'soft-light',
                      }}
                    />
                  )}

                  {/* Subtle depth-of-field veil on inactive cards — clears sharply on hover */}
                  {!isFront && (
                    <div
                      className={`pointer-events-none absolute inset-0 transition-all duration-300 group-hover:opacity-0 group-hover:backdrop-blur-none ${
                        absOffset === 1
                          ? 'bg-[#090A0F]/45 backdrop-blur-[1.5px]'
                          : 'bg-[#090A0F]/62 backdrop-blur-[2.5px]'
                      }`}
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/10" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Minimal Floating Spotlight Controls */}
      {count > 1 && (
        <div className="pointer-events-none absolute end-4 bottom-4 z-30 flex items-center gap-1.5 sm:end-6 sm:bottom-5">
          <button
            type="button"
            onClick={handleShuffleDeck}
            disabled={isShuffling}
            title={t?.shuffle ?? 'Shuffle spotlight cards'}
            aria-label={t?.shuffle ?? 'Shuffle spotlight cards'}
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/35 text-zinc-200 backdrop-blur-md transition-all hover:border-white/35 hover:bg-white/15 hover:text-white disabled:opacity-50"
          >
            <Shuffle className={`h-3.5 w-3.5 ${isShuffling ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous spotlight"
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/35 text-zinc-200 backdrop-blur-md transition-all hover:border-white/35 hover:bg-white/15 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next spotlight"
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/35 text-zinc-200 backdrop-blur-md transition-all hover:border-white/35 hover:bg-white/15 hover:text-white"
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </div>
      )}

      {/* Subtle Bottom Auto-Advance Progress Line */}
      {count > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px] bg-white/10" aria-hidden="true">
          <div
            key={`hero-bar-${safeIndex}-${paused || isDragging || isShuffling ? 'p' : 'r'}`}
            className="hero-progress-fill h-full w-full bg-gradient-to-r from-orange-500 via-orange-400 to-amber-300 shadow-[0_0_8px_rgba(var(--gv-accent-rgb),0.8)]"
            style={{
              animationDuration: `${HERO_AUTO_MS}ms`,
              animationPlayState: paused || isDragging || isShuffling ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </section>
  );
}
