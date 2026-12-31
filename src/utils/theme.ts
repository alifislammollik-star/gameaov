export type ThemeMode = 'auto' | 'light' | 'dark';

export type AccentThemeId =
  | 'crimson'
  | 'ruby'
  | 'cyber'
  | 'cobalt'
  | 'violet'
  | 'magenta'
  | 'emerald'
  | 'lime'
  | 'ember'
  | 'gold'
  | 'arctic'
  | 'rose';

export type BgAnimationId =
  | 'auto-sky'
  | 'moonlight'
  | 'sunlight'
  | 'starfield'
  | 'aurora'
  | 'fireflies'
  | 'particles'
  | 'snowfall'
  | 'waves'
  | 'matrix'
  | 'static';

export interface SkyLayerPrefs {
  showMoon: boolean;
  showSun: boolean;
  showStars: boolean;
  enableMotion: boolean;
}

export interface GeoCoords {
  lat: number;
  lon: number;
  updatedAt: number;
}

export interface SolarCycleInfo {
  isDaytime: boolean;
  sunriseMinutes: number;
  sunsetMinutes: number;
  sunriseLabel: string;
  sunsetLabel: string;
  dayProgress: number;
  nightProgress: number;
}

export interface AccentThemeOption {
  id: AccentThemeId;
  name: string;
  subtitle: string;
  primary: string;
  secondary: string;
  glowRgb: string;
  darkSurface: string;
  lightSurface: string;
}

export interface BgAnimationOption {
  id: BgAnimationId;
  name: string;
  description: string;
}

export const ACCENT_THEMES: AccentThemeOption[] = [
  {
    id: 'crimson',
    name: 'Crimson Red',
    subtitle: 'Glossy deep scarlet-red gaming polish',
    primary: '#e50914',
    secondary: '#b8000f',
    glowRgb: '229, 9, 20',
    darkSurface: '#0B0406',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'ruby',
    name: 'Ruby Inferno',
    subtitle: 'Deep neon cherry & blood-red flare',
    primary: '#d9043d',
    secondary: '#ff0a4b',
    glowRgb: '217, 4, 61',
    darkSurface: '#0B0408',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'cyber',
    name: 'Cyber Cyan',
    subtitle: 'Electric cyan & arcade blue',
    primary: '#06b6d4',
    secondary: '#3b82f6',
    glowRgb: '6, 182, 212',
    darkSurface: '#060A11',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'cobalt',
    name: 'Cobalt Pulse',
    subtitle: 'Deep sapphire & indigo nitro',
    primary: '#3b82f6',
    secondary: '#6366f1',
    glowRgb: '59, 130, 246',
    darkSurface: '#060813',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'violet',
    name: 'Synth Violet',
    subtitle: 'Royal ultraviolet & neon orchid',
    primary: '#8b5cf6',
    secondary: '#a855f7',
    glowRgb: '139, 92, 246',
    darkSurface: '#090713',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'magenta',
    name: 'Hyper Magenta',
    subtitle: 'Vivid plasma pink & neon laser',
    primary: '#d946ef',
    secondary: '#ec4899',
    glowRgb: '217, 70, 239',
    darkSurface: '#0D0611',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'emerald',
    name: 'Matrix Emerald',
    subtitle: 'Tactical neon green & cyber teal',
    primary: '#10b981',
    secondary: '#14b8a6',
    glowRgb: '16, 185, 129',
    darkSurface: '#050D0A',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'lime',
    name: 'Toxic Venom',
    subtitle: 'High-voltage acid lime & mint',
    primary: '#84cc16',
    secondary: '#22c55e',
    glowRgb: '132, 204, 22',
    darkSurface: '#070C05',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'ember',
    name: 'Ember Forge',
    subtitle: 'Fiery lava orange & molten spark',
    primary: '#f97316',
    secondary: '#ea580c',
    glowRgb: '249, 115, 22',
    darkSurface: '#0C0806',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'gold',
    name: 'Royal Gold',
    subtitle: 'Championship amber & gold gleam',
    primary: '#eab308',
    secondary: '#f59e0b',
    glowRgb: '234, 179, 8',
    darkSurface: '#0B0905',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'arctic',
    name: 'Arctic Frost',
    subtitle: 'Crisp glacier sky & frost blue',
    primary: '#38bdf8',
    secondary: '#0ea5e9',
    glowRgb: '56, 189, 248',
    darkSurface: '#060B10',
    lightSurface: '#FFFFFF',
  },
  {
    id: 'rose',
    name: 'Sakura Glow',
    subtitle: 'Soft coral rose & sunset magenta',
    primary: '#f43f5e',
    secondary: '#fb7185',
    glowRgb: '244, 63, 94',
    darkSurface: '#0E070A',
    lightSurface: '#FFFFFF',
  },
];

export const BG_ANIMATIONS: BgAnimationOption[] = [
  {
    id: 'auto-sky',
    name: 'Auto Sky (Sun & Moon Arc)',
    description: 'Sun arcs across bright day sky; Moon & stars glide across night sky',
  },
  {
    id: 'moonlight',
    name: 'Moon & Stars',
    description: 'Moon arcs East to West with twinkling stars & shooting meteors',
  },
  {
    id: 'sunlight',
    name: 'Radiant Sun & Rays',
    description: 'Warm glowing sun arcs across the sky with rotating sunbeams',
  },
  {
    id: 'starfield',
    name: 'Warp Starfield',
    description: 'Deep-space hyperdrive stars & drifting galaxy dust',
  },
  {
    id: 'aurora',
    name: 'Neon Aurora',
    description: 'Flowing northern-lights plasma ribbons & ambient grid',
  },
  {
    id: 'fireflies',
    name: 'Rising Embers & Fireflies',
    description: 'Floating glowing sparks & soft drifting light orbs',
  },
  {
    id: 'particles',
    name: 'Cyber Mesh',
    description: 'Connected geometric energy particles & neon lines',
  },
  {
    id: 'snowfall',
    name: 'Frost Snowfall',
    description: 'Peaceful drifting snow crystals across the sky',
  },
  {
    id: 'waves',
    name: 'Synth Horizon Grid',
    description: 'Scrolling cyber perspective floor & light scanner',
  },
  {
    id: 'matrix',
    name: 'Neon Rain Streaks',
    description: 'Falling digital light streaks & arcade rain',
  },
  {
    id: 'static',
    name: 'Calm Gradient',
    description: 'Clean minimal theme tint with zero celestial motion',
  },
];

export const THEME_MODE_STORAGE_KEY = 'gv_theme_mode_v3';
export const ACCENT_STORAGE_KEY = 'gv_accent_theme_v2';
export const BG_ANIM_STORAGE_KEY = 'gv_bg_anim_v3';
export const SKY_PREFS_STORAGE_KEY = 'gv_sky_prefs_v1';
export const GEO_COORDS_STORAGE_KEY = 'gv_geo_coords_v1';
export const GEO_ASKED_STORAGE_KEY = 'gv_geo_asked_v1';

export const DEFAULT_SKY_PREFS: SkyLayerPrefs = {
  showMoon: true,
  showSun: true,
  showStars: true,
  enableMotion: true,
};

export function readStoredThemeMode(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_MODE_STORAGE_KEY);
    if (val === 'auto' || val === 'light' || val === 'dark') return val;
  } catch {
    // Ignore storage issues
  }
  return 'auto';
}

export function readStoredAccentTheme(): AccentThemeId {
  try {
    const val = localStorage.getItem(ACCENT_STORAGE_KEY) as AccentThemeId | null;
    if (val && ACCENT_THEMES.some((t) => t.id === val)) return val;
  } catch {
    // Ignore storage issues
  }
  return 'crimson';
}

export function readStoredBgAnimation(): BgAnimationId {
  try {
    const val = localStorage.getItem(BG_ANIM_STORAGE_KEY) as BgAnimationId | null;
    if (val && BG_ANIMATIONS.some((a) => a.id === val)) return val;
  } catch {
    // Ignore storage issues
  }
  return 'auto-sky';
}

export function readStoredSkyPrefs(): SkyLayerPrefs {
  try {
    const raw = localStorage.getItem(SKY_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SkyLayerPrefs>;
      return {
        showMoon: parsed.showMoon !== false,
        showSun: parsed.showSun !== false,
        showStars: parsed.showStars !== false,
        enableMotion: parsed.enableMotion !== false,
      };
    }
  } catch {
    // Ignore storage issues
  }
  return { ...DEFAULT_SKY_PREFS };
}

export function readStoredGeoCoords(): GeoCoords | null {
  try {
    const raw = localStorage.getItem(GEO_COORDS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoCoords>;
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lon)
    ) {
      return {
        lat: parsed.lat,
        lon: parsed.lon,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

export function getAccentThemeMeta(id: AccentThemeId): AccentThemeOption {
  return ACCENT_THEMES.find((t) => t.id === id) ?? ACCENT_THEMES[0];
}

function formatMinutesLabel(mins: number): string {
  const normalized = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Computes local sunrise, sunset, daytime flag, and Sun/Moon East-to-West progress (0..1)
 * using NOAA solar geometry when coordinates are available, falling back to 06:00-18:00 local clock.
 */
export function calculateSolarCycle(now: Date, coords: GeoCoords | null): SolarCycleInfo {
  let sunriseMinutes = 6 * 60;
  let sunsetMinutes = 18 * 60;

  if (coords) {
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
    const rad = Math.PI / 180;
    const deg = 180 / Math.PI;
    const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (now.getHours() - 12) / 24);
    const eqTime =
      229.18 *
      (0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma));
    const decl =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);

    const latRad = coords.lat * rad;
    const zenithRad = 90.833 * rad;
    const cosHa =
      Math.cos(zenithRad) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl);

    if (cosHa >= -1 && cosHa <= 1) {
      const haDeg = Math.acos(cosHa) * deg;
      const tzOffsetMins = -now.getTimezoneOffset();
      const solarNoonUtc = 720 - 4 * coords.lon - eqTime;
      const sr = solarNoonUtc - haDeg * 4 + tzOffsetMins;
      const ss = solarNoonUtc + haDeg * 4 + tzOffsetMins;
      sunriseMinutes = Math.max(120, Math.min(600, Math.round(sr)));
      sunsetMinutes = Math.max(840, Math.min(1320, Math.round(ss)));
    }
  }

  const currentMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const isDaytime = currentMinutes >= sunriseMinutes && currentMinutes < sunsetMinutes;

  let dayProgress = 0.5;
  if (isDaytime) {
    dayProgress = (currentMinutes - sunriseMinutes) / Math.max(1, sunsetMinutes - sunriseMinutes);
  } else if (currentMinutes >= sunsetMinutes) {
    dayProgress = 0.86;
  } else {
    dayProgress = 0.14;
  }

  const nightDuration = 1440 - sunsetMinutes + sunriseMinutes;
  let nightProgress = 0.5;
  if (!isDaytime) {
    const elapsedNight =
      currentMinutes >= sunsetMinutes
        ? currentMinutes - sunsetMinutes
        : 1440 - sunsetMinutes + currentMinutes;
    nightProgress = elapsedNight / Math.max(1, nightDuration);
  }

  return {
    isDaytime,
    sunriseMinutes,
    sunsetMinutes,
    sunriseLabel: formatMinutesLabel(sunriseMinutes),
    sunsetLabel: formatMinutesLabel(sunsetMinutes),
    dayProgress: Math.max(0.04, Math.min(0.96, dayProgress)),
    nightProgress: Math.max(0.04, Math.min(0.96, nightProgress)),
  };
}
