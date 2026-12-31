import { useEffect } from 'react';
import {
  Check,
  CloudRain,
  Compass,
  Flame,
  Loader2,
  MapPin,
  Moon,
  Orbit,
  Palette,
  Snowflake,
  Sparkles,
  Stars,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import {
  ACCENT_THEMES,
  BG_ANIMATIONS,
  type AccentThemeId,
  type BgAnimationId,
  type GeoCoords,
  type SkyLayerPrefs,
  type SolarCycleInfo,
  type ThemeMode,
} from '../utils/theme';
import { lockBodyScroll } from '../utils/scrollLock';

interface ThemeModalProps {
  themeMode: ThemeMode;
  onSelectThemeMode: (mode: ThemeMode) => void;
  isDark: boolean;
  solarInfo: SolarCycleInfo;
  geoCoords: GeoCoords | null;
  geoBusy: boolean;
  geoStatusMsg: string | null;
  onRequestLocation: () => void;
  skyPrefs: SkyLayerPrefs;
  onUpdateSkyPrefs: (patch: Partial<SkyLayerPrefs>) => void;
  accentTheme: AccentThemeId;
  onSelectAccent: (id: AccentThemeId) => void;
  bgAnimation: BgAnimationId;
  onSelectAnimation: (id: BgAnimationId) => void;
  onClose: () => void;
}

function getAnimationIcon(id: BgAnimationId) {
  switch (id) {
    case 'auto-sky':
      return Compass;
    case 'moonlight':
      return Moon;
    case 'sunlight':
      return Sun;
    case 'starfield':
      return Stars;
    case 'aurora':
      return Sparkles;
    case 'fireflies':
      return Flame;
    case 'particles':
      return Orbit;
    case 'snowfall':
      return Snowflake;
    case 'waves':
      return Waves;
    case 'matrix':
      return CloudRain;
    case 'static':
    default:
      return Palette;
  }
}

export function ThemeModal({
  themeMode,
  onSelectThemeMode,
  isDark,
  solarInfo,
  geoCoords,
  geoBusy,
  geoStatusMsg,
  onRequestLocation,
  skyPrefs,
  onUpdateSkyPrefs,
  accentTheme,
  onSelectAccent,
  bgAnimation,
  onSelectAnimation,
  onClose,
}: ThemeModalProps) {
  useEffect(() => lockBodyScroll(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const skyToggles: {
    key: keyof SkyLayerPrefs;
    label: string;
    hint: string;
    icon: typeof Moon;
  }[] = [
    { key: 'showMoon', label: 'Moon', hint: 'Show arcing Moon in night sky', icon: Moon },
    { key: 'showSun', label: 'Sun', hint: 'Show glowing Sun & rays in day sky', icon: Sun },
    { key: 'showStars', label: 'Stars & Meteors', hint: 'Twinkling stars & shooting trails', icon: Stars },
    { key: 'enableMotion', label: 'Sky Animation', hint: 'Move particles, rays & meteors', icon: Sparkles },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 backdrop-blur-md modal-backdrop-in sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-modal-title"
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_28px_80px_-16px_rgba(0,0,0,0.85)] modal-panel-in dark:border-white/[0.12] dark:bg-[#0E0E14]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-orange-500 to-transparent"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-3.5 dark:border-white/[0.08] sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500">
              <Palette className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2
                id="theme-modal-title"
                className="truncate font-display text-sm font-extrabold text-zinc-900 dark:text-white sm:text-base"
              >
                Theme &amp; Sky Studio
              </h2>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Auto location Day/Night, sky toggles, and 12 color themes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme settings"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 transition-colors hover:bg-orange-500 hover:text-white dark:bg-white/[0.07] dark:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[80vh] space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* 1. Display Mode: Auto (Location) / Day / Night */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                1. Display Mode
              </p>
              <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                Currently: {isDark ? 'Night (Dark)' : 'Day (White)'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onSelectThemeMode('auto')}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-2.5 text-center transition-all sm:flex-row sm:gap-2 ${
                  themeMode === 'auto'
                    ? 'border-orange-500 bg-orange-500/15 text-orange-600 dark:text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-orange-500/50 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300'
                }`}
              >
                <Compass className="h-4 w-4 shrink-0 text-orange-500" />
                <span className="text-xs font-bold">Auto</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectThemeMode('light')}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-2.5 text-center transition-all sm:flex-row sm:gap-2 ${
                  themeMode === 'light'
                    ? 'border-orange-500 bg-orange-500/15 text-orange-600 dark:text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-orange-500/50 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300'
                }`}
              >
                <Sun className="h-4 w-4 shrink-0 text-amber-500" />
                <span className="text-xs font-bold">Day (White)</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectThemeMode('dark')}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-2.5 text-center transition-all sm:flex-row sm:gap-2 ${
                  themeMode === 'dark'
                    ? 'border-orange-500 bg-orange-500/15 text-orange-600 dark:text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-orange-500/50 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300'
                }`}
              >
                <Moon className="h-4 w-4 shrink-0 text-indigo-400" />
                <span className="text-xs font-bold">Night (Dark)</span>
              </button>
            </div>

            {/* Clean Location Solar Sync Row */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3 py-2 text-[11px] dark:border-white/[0.07] dark:bg-white/[0.03]">
              <div className="flex min-w-0 items-center gap-2 text-zinc-600 dark:text-zinc-300">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {geoCoords
                      ? `Location synced (${geoCoords.lat.toFixed(2)}, ${geoCoords.lon.toFixed(2)})`
                      : 'Using local clock (allow location for exact sunrise/sunset)'}
                  </p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Sunrise {solarInfo.sunriseLabel} · Sunset {solarInfo.sunsetLabel}
                    {geoStatusMsg ? ` · ${geoStatusMsg}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={geoBusy}
                onClick={onRequestLocation}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-orange-500/50 bg-orange-500/12 px-2.5 text-[11px] font-bold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white disabled:opacity-50 dark:text-white"
              >
                {geoBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <MapPin className="h-3 w-3" />
                )}
                <span>{geoCoords ? 'Update Location' : 'Allow Location'}</span>
              </button>
            </div>
          </div>

          {/* 2. Sky Elements & Motion Toggles (work in Auto AND Manual modes!) */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              2. Sky Elements &amp; Animation (Works with Auto &amp; Manual)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {skyToggles.map((item) => {
                const Icon = item.icon;
                const enabled = skyPrefs[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => onUpdateSkyPrefs({ [item.key]: !enabled })}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                      enabled
                        ? 'border-orange-500/60 bg-orange-500/10'
                        : 'border-zinc-200 bg-zinc-50/70 opacity-75 hover:opacity-100 dark:border-white/[0.08] dark:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          enabled ? 'text-orange-500' : 'text-zinc-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                          {item.label}
                        </p>
                        <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                          {item.hint}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        enabled
                          ? 'bg-orange-500 text-white'
                          : 'bg-zinc-200 text-zinc-600 dark:bg-white/10 dark:text-zinc-400'
                      }`}
                    >
                      {enabled ? 'On' : 'Off'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Sky & Backdrop Preset */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-orange-500" />
              <span>3. Sky &amp; Backdrop Preset ({BG_ANIMATIONS.length})</span>
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BG_ANIMATIONS.map((anim) => {
                const active = bgAnimation === anim.id;
                const Icon = getAnimationIcon(anim.id);
                return (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => onSelectAnimation(anim.id)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                      active
                        ? 'border-orange-500 bg-orange-500/12 ring-1 ring-orange-500/35'
                        : 'border-zinc-200/90 bg-zinc-50/70 hover:border-zinc-300 dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? 'bg-orange-500 text-white'
                            : 'bg-zinc-200/80 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                          {anim.name}
                        </p>
                        <p className="line-clamp-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                          {anim.description}
                        </p>
                      </div>
                    </div>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-orange-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Color Palette Swatches */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                4. Accent Color ({ACCENT_THEMES.length})
              </p>
              <span className="text-[10px] font-semibold text-orange-500">
                Default: Crimson Red
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ACCENT_THEMES.map((theme) => {
                const active = accentTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectAccent(theme.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all ${
                      active
                        ? 'border-orange-500 bg-orange-500/12 ring-1 ring-orange-500/40'
                        : 'border-zinc-200/90 bg-zinc-50/70 hover:border-zinc-300 dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-6 w-6 shrink-0 rounded-lg border border-white/20 shadow-sm"
                        style={{
                          background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
                        }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                          {theme.name}
                        </p>
                        <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                          {theme.id === 'crimson' ? 'Glossy Red' : theme.subtitle}
                        </p>
                      </div>
                    </div>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-orange-500" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
