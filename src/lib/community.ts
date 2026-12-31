import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';

// 1-hour cooldown per game per account or device to prevent accidental double-clicks while counting real sessions
export const DOWNLOAD_COOLDOWN_MS = 60 * 60 * 1000;
const DEVICE_ID_KEY = 'gv_device_id_v1';
const LOCAL_DL_LOG_KEY = 'gv_dl_cooldown_v1';

export interface GameStats {
  downloads: number;
  likesCount: number;
  ratingSum: number;
  ratingCount: number;
  userLiked: boolean;
  userRating: number;
}

export interface GameStatsSummary {
  downloads: number;
  likesCount: number;
  ratingSum: number;
  ratingCount: number;
}

export async function loadAllGameStatsSummary(): Promise<Record<number, GameStatsSummary>> {
  const snap = await getDocs(collection(db, 'gameStats'));
  const map: Record<number, GameStatsSummary> = {};
  snap.forEach((docSnap) => {
    const data = docSnap.data() as {
      gameId?: unknown;
      downloads?: unknown;
      likesCount?: unknown;
      ratingSum?: unknown;
      ratingCount?: unknown;
    };
    const id = typeof data.gameId === 'number' && !Number.isNaN(data.gameId)
      ? data.gameId
      : Number(docSnap.id);
    if (Number.isNaN(id)) return;
    map[id] = {
      downloads: Math.max(0, Number(data.downloads) || 0),
      likesCount: Math.max(0, Number(data.likesCount) || 0),
      ratingSum: Math.max(0, Number(data.ratingSum) || 0),
      ratingCount: Math.max(0, Number(data.ratingCount) || 0),
    };
  });
  return map;
}

export interface GameComment {
  id: string;
  gameId: number;
  parentId: string | null;
  uid: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  likesCount: number;
  likedBy: string[];
  createdAt: string;
}

export interface GameReport {
  id: string;
  gameId: number;
  gameTitle: string;
  reason: string;
  note: string;
  reporterUid: string;
  reporterEmail: string;
  reporterName: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export function getOrCreateDeviceId(): string {
  try {
    let existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 10) return existing;
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    existing = rand.slice(0, 28);
    localStorage.setItem(DEVICE_ID_KEY, existing);
    return existing;
  } catch {
    return 'anonymous_browser';
  }
}

function readLocalCooldownMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(LOCAL_DL_LOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalCooldownMap(map: Record<string, number>) {
  try {
    localStorage.setItem(LOCAL_DL_LOG_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage issues
  }
}

// --- Account-synced saved library & profile (users/{uid}) ---

export interface UserProfile {
  displayName: string;
  customPhoto: string;
  email: string;
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data() as {
    displayName?: unknown;
    customPhoto?: unknown;
    email?: unknown;
  };
  return {
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    customPhoto: typeof data.customPhoto === 'string' ? data.customPhoto : '',
    email: typeof data.email === 'string' ? data.email : '',
  };
}

export async function saveUserProfile(
  uid: string,
  patch: Partial<UserProfile>
) {
  await setDoc(
    doc(db, 'users', uid),
    {
      ...patch,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export function resolveEffectiveAvatar(
  user: { photoURL: string | null; providerData: { providerId: string }[] } | null,
  profile: UserProfile | null
): string {
  if (!user) return '';
  if (profile?.customPhoto) return profile.customPhoto;
  const signedInViaGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  if (signedInViaGoogle && user.photoURL) return user.photoURL;
  return '';
}

export function resolveEffectiveName(
  user: { displayName: string | null; email: string | null } | null,
  profile: UserProfile | null
): string {
  if (!user) return 'Player';
  return (
    profile?.displayName?.trim() ||
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    'Player'
  );
}

export async function loadUserSavedIds(uid: string): Promise<number[]> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return [];
  const data = snap.data() as { savedIds?: unknown };
  if (!Array.isArray(data.savedIds)) return [];
  return data.savedIds.filter((n): n is number => typeof n === 'number' && !Number.isNaN(n));
}

export async function saveUserSavedIds(uid: string, savedIds: number[], email?: string | null) {
  await setDoc(
    doc(db, 'users', uid),
    {
      savedIds: Array.from(new Set(savedIds)),
      email: email || '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

// --- Game stats: downloads, likes, star ratings ---

export async function loadGameStats(gameId: number, uid?: string | null): Promise<GameStats> {
  const statsRef = doc(db, 'gameStats', String(gameId));
  const statsSnap = await getDoc(statsRef);
  const data = statsSnap.exists()
    ? (statsSnap.data() as {
        downloads?: number;
        likesCount?: number;
        ratingSum?: number;
        ratingCount?: number;
      })
    : {};

  let userLiked = false;
  let userRating = 0;

  if (uid) {
    const [likeSnap, rateSnap] = await Promise.all([
      getDoc(doc(db, 'gameStats', String(gameId), 'likes', uid)).catch(() => null),
      getDoc(doc(db, 'gameStats', String(gameId), 'ratings', uid)).catch(() => null),
    ]);
    userLiked = Boolean(likeSnap?.exists());
    if (rateSnap?.exists()) {
      const val = Number((rateSnap.data() as { value?: unknown }).value);
      if (val >= 1 && val <= 5) userRating = val;
    }
  }

  return {
    downloads: Number(data.downloads) || 0,
    likesCount: Math.max(0, Number(data.likesCount) || 0),
    ratingSum: Math.max(0, Number(data.ratingSum) || 0),
    ratingCount: Math.max(0, Number(data.ratingCount) || 0),
    userLiked,
    userRating,
  };
}

export async function recordGameDownload(
  gameId: number,
  uid?: string | null
): Promise<{ counted: boolean }> {
  const actorKey = uid ? `u_${uid}` : `d_${getOrCreateDeviceId()}`;
  const localKey = `${gameId}_${actorKey}`;
  const now = Date.now();
  const localMap = readLocalCooldownMap();

  if (localMap[localKey] && now - localMap[localKey] < DOWNLOAD_COOLDOWN_MS) {
    return { counted: false };
  }

  const dlLogRef = doc(db, 'gameStats', String(gameId), 'dlLog', actorKey);
  const statsRef = doc(db, 'gameStats', String(gameId));

  try {
    try {
      const logSnap = await getDoc(dlLogRef);
      if (logSnap.exists()) {
        const lastAt = Number((logSnap.data() as { lastAt?: unknown }).lastAt) || 0;
        if (now - lastAt < DOWNLOAD_COOLDOWN_MS) {
          localMap[localKey] = lastAt;
          writeLocalCooldownMap(localMap);
          return { counted: false };
        }
      }
    } catch {
      // Do not block counting if dlLog read hits a transient error
    }

    const isoNow = new Date(now).toISOString();
    await setDoc(
      statsRef,
      {
        gameId,
        downloads: increment(1),
        updatedAt: isoNow,
      },
      { merge: true }
    );

    // Record cooldown log in parallel without failing the counter if it errors
    setDoc(dlLogRef, { lastAt: now, actorKey, updatedAt: isoNow }).catch(() => {});

    localMap[localKey] = now;
    writeLocalCooldownMap(localMap);
    return { counted: true };
  } catch (err) {
    console.warn('Could not update game download counter:', err);
    return { counted: false };
  }
}

export async function toggleGameLike(
  gameId: number,
  uid: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const statsRef = doc(db, 'gameStats', String(gameId));
  const likeRef = doc(db, 'gameStats', String(gameId), 'likes', uid);

  if (currentlyLiked) {
    await deleteDoc(likeRef);
    await setDoc(
      statsRef,
      { gameId, likesCount: increment(-1), updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return false;
  }

  await setDoc(likeRef, { uid, createdAt: new Date().toISOString() });
  await setDoc(
    statsRef,
    { gameId, likesCount: increment(1), updatedAt: new Date().toISOString() },
    { merge: true }
  );
  return true;
}

export async function submitGameRating(
  gameId: number,
  uid: string,
  newValue: number,
  previousValue: number
): Promise<{ ratingSumDelta: number; ratingCountDelta: number }> {
  const statsRef = doc(db, 'gameStats', String(gameId));
  const rateRef = doc(db, 'gameStats', String(gameId), 'ratings', uid);
  const clamped = Math.max(1, Math.min(5, Math.round(newValue)));

  await setDoc(rateRef, {
    uid,
    value: clamped,
    updatedAt: new Date().toISOString(),
  });

  const isFirst = previousValue < 1;
  const ratingSumDelta = isFirst ? clamped : clamped - previousValue;
  const ratingCountDelta = isFirst ? 1 : 0;

  await setDoc(
    statsRef,
    {
      gameId,
      ratingSum: increment(ratingSumDelta),
      ...(ratingCountDelta > 0 ? { ratingCount: increment(ratingCountDelta) } : {}),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  return { ratingSumDelta, ratingCountDelta };
}

// --- Comments, Replies & Comment Likes ---

export async function loadGameComments(gameId: number): Promise<GameComment[]> {
  const q = query(collection(db, 'gameComments'), where('gameId', '==', gameId));
  const snap = await getDocs(q);
  const list: GameComment[] = [];
  snap.forEach((d) => {
    const data = d.data() as Partial<GameComment>;
    if (typeof data.text === 'string' && typeof data.uid === 'string') {
      list.push({
        id: d.id,
        gameId,
        parentId: data.parentId || null,
        uid: data.uid,
        authorName: data.authorName || 'Player',
        authorPhoto: data.authorPhoto || '',
        text: data.text,
        likesCount: Math.max(0, Number(data.likesCount) || 0),
        likedBy: Array.isArray(data.likedBy) ? data.likedBy : [],
        createdAt: data.createdAt || new Date().toISOString(),
      });
    }
  });
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function postGameComment(params: {
  gameId: number;
  parentId: string | null;
  uid: string;
  authorName: string;
  authorPhoto: string;
  text: string;
}): Promise<GameComment> {
  const id = `c_${params.gameId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const record: GameComment = {
    id,
    gameId: params.gameId,
    parentId: params.parentId,
    uid: params.uid,
    authorName: params.authorName || 'Player',
    authorPhoto: params.authorPhoto || '',
    text: params.text.trim(),
    likesCount: 0,
    likedBy: [],
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'gameComments', id), record);
  return record;
}

export async function deleteGameComment(commentId: string) {
  await deleteDoc(doc(db, 'gameComments', commentId));
}

export async function toggleCommentLike(commentId: string, uid: string, liked: boolean) {
  const ref = doc(db, 'gameComments', commentId);
  if (liked) {
    await updateDoc(ref, {
      likedBy: arrayRemove(uid),
      likesCount: increment(-1),
    });
  } else {
    await updateDoc(ref, {
      likedBy: arrayUnion(uid),
      likesCount: increment(1),
    });
  }
}

// --- Reports & Admin Notifications ---

export async function submitGameReport(params: {
  gameId: number;
  gameTitle: string;
  reason: string;
  note: string;
  reporterUid: string;
  reporterEmail: string;
  reporterName: string;
}): Promise<GameReport> {
  const id = `r_${params.gameId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const report: GameReport = {
    id,
    gameId: params.gameId,
    gameTitle: params.gameTitle,
    reason: params.reason,
    note: params.note.trim().slice(0, 600),
    reporterUid: params.reporterUid || 'guest',
    reporterEmail: params.reporterEmail || '',
    reporterName: params.reporterName || 'Visitor',
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'gameReports', id), report);
  return report;
}

export async function loadAllReports(): Promise<GameReport[]> {
  const q = query(collection(db, 'gameReports'), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  const list: GameReport[] = [];
  snap.forEach((d) => {
    const data = d.data() as Partial<GameReport>;
    if (data && typeof data.gameId === 'number') {
      list.push({
        id: d.id,
        gameId: data.gameId,
        gameTitle: data.gameTitle || `Game #${data.gameId}`,
        reason: data.reason || 'Issue reported',
        note: data.note || '',
        reporterUid: data.reporterUid || 'guest',
        reporterEmail: data.reporterEmail || '',
        reporterName: data.reporterName || 'Visitor',
        status: data.status === 'resolved' ? 'resolved' : 'open',
        createdAt: data.createdAt || new Date().toISOString(),
      });
    }
  });
  return list;
}

export async function setReportStatus(reportId: string, status: 'open' | 'resolved') {
  await updateDoc(doc(db, 'gameReports', reportId), { status });
}

export async function deleteGameReport(reportId: string) {
  await deleteDoc(doc(db, 'gameReports', reportId));
}
