import { doc, getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
import { db } from './firebase';

export interface ShowcaseConfig {
  photos: string[];
  adminPhotos?: string[];
  adminName?: string;
  musicUrl: string;
  updatedAt?: string;
}

export const SHOWCASE_STORAGE_KEY = 'gv_showcase_config_v1';

export const EMPTY_SHOWCASE_CONFIG: ShowcaseConfig = {
  photos: [],
  adminPhotos: [],
  adminName: '',
  musicUrl: '',
};

function sanitizeConfig(raw: unknown): ShowcaseConfig {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_SHOWCASE_CONFIG };
  const obj = raw as Record<string, unknown>;
  const photos = Array.isArray(obj.photos)
    ? obj.photos
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 12)
    : [];
  const adminPhotos = Array.isArray(obj.adminPhotos)
    ? obj.adminPhotos
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 8)
    : [];
  const adminName = typeof obj.adminName === 'string' ? obj.adminName.trim().slice(0, 48) : '';
  const musicUrl = typeof obj.musicUrl === 'string' ? obj.musicUrl.trim() : '';
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined;
  return { photos, adminPhotos, adminName, musicUrl, updatedAt };
}

export function readCachedShowcaseConfig(): ShowcaseConfig {
  try {
    const raw = localStorage.getItem(SHOWCASE_STORAGE_KEY);
    if (!raw) return { ...EMPTY_SHOWCASE_CONFIG };
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return { ...EMPTY_SHOWCASE_CONFIG };
  }
}

export function writeCachedShowcaseConfig(cfg: ShowcaseConfig): void {
  try {
    localStorage.setItem(SHOWCASE_STORAGE_KEY, JSON.stringify(sanitizeConfig(cfg)));
  } catch {
    // Ignore localStorage quota/privacy errors
  }
}

const SHOWCASE_DOC_ID = 'site-showcase';

export async function loadShowcaseConfig(): Promise<ShowcaseConfig> {
  const snap = await getDoc(doc(db, 'gameDetails', SHOWCASE_DOC_ID));
  if (!snap.exists()) {
    const empty = { ...EMPTY_SHOWCASE_CONFIG };
    writeCachedShowcaseConfig(empty);
    return empty;
  }
  const clean = sanitizeConfig(snap.data());
  writeCachedShowcaseConfig(clean);
  return clean;
}

export async function saveShowcaseConfig(cfg: ShowcaseConfig): Promise<ShowcaseConfig> {
  const payload: ShowcaseConfig = {
    ...sanitizeConfig(cfg),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'gameDetails', SHOWCASE_DOC_ID), payload);
  writeCachedShowcaseConfig(payload);
  return payload;
}

/**
 * Real-time listener for site showcase photos (Owner + separate Admin) and intro music
 * so every browser and user sees updates immediately without waiting for catalog cache expiry.
 */
export function subscribeShowcaseConfig(
  onChange: (cfg: ShowcaseConfig) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'gameDetails', SHOWCASE_DOC_ID),
    (snap) => {
      const clean = snap.exists()
        ? sanitizeConfig(snap.data())
        : { ...EMPTY_SHOWCASE_CONFIG };
      writeCachedShowcaseConfig(clean);
      onChange(clean);
    },
    () => {
      // Fall back to cached config silently if offline
    }
  );
}
