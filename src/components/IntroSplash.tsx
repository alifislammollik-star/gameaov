import { useCallback, useEffect, useRef, useState } from 'react';
import { GameAovEmblem } from './BrandLogos';

interface IntroSplashProps {
  photos?: string[];
  musicUrl?: string;
  onFinish: () => void;
}

const TOTAL_DURATION_MS = 1000;
const EXIT_START_MS = 740;

/**
 * Simple, ultra-fast 1-second page-load reveal.
 * Zero heavy slideshow or blocking animation.
 */
export function IntroSplash({ musicUrl = '', onFinish }: IntroSplashProps) {
  const [exiting, setExiting] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef(false);
  const hasMusic = Boolean(musicUrl.trim());

  const stopAudio = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    try {
      el.pause();
    } catch {
      // Ignore media pause errors
    }
  }, []);

  const dismiss = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopAudio();
    onFinishRef.current();
  }, [stopAudio]);

  useEffect(() => {
    if (hasMusic && audioRef.current) {
      audioRef.current.volume = 0.7;
      audioRef.current.play().catch(() => {});
    }

    const tExit = window.setTimeout(() => setExiting(true), EXIT_START_MS);
    const tDone = window.setTimeout(dismiss, TOTAL_DURATION_MS);

    return () => {
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
      stopAudio();
    };
  }, [dismiss, hasMusic, stopAudio]);

  return (
    <div
      role="status"
      aria-label="Loading Game AOV"
      onClick={dismiss}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050508] text-white select-none transition-opacity duration-250 ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {hasMusic && <audio ref={audioRef} src={musicUrl} preload="auto" playsInline />}

      <div className="flex flex-col items-center hero-text-swap">
        <GameAovEmblem className="h-24 w-24 mix-blend-screen sm:h-28 sm:w-28" />
        <p className="alif-name-on-dark mt-3 font-display text-sm font-extrabold tracking-[0.26em] uppercase">
          ALIF ISLAM
        </p>
        <div className="mt-5 h-[2px] w-36 overflow-hidden rounded-full bg-white/12">
          <div
            className="intro-progress-bar h-full w-full rounded-full bg-gradient-to-r from-orange-600 via-orange-500 to-white"
            style={{ animationDuration: `${TOTAL_DURATION_MS}ms` }}
          />
        </div>
      </div>
    </div>
  );
}
