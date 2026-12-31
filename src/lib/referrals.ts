import {
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, OWNER_EMAIL } from './firebase';

export const PENDING_REF_STORAGE_KEY = 'gv_pending_ref_v1';
const CLICKED_REF_SESSION_KEY = 'gv_clicked_refs_v1';

export interface ReferralDoc {
  code: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  isAdmin: boolean;
  clicks: number;
  signups: number;
  updatedAt: string;
}

export interface DirectoryUser {
  uid: string;
  email: string;
  displayName: string;
  customPhoto: string;
  referralCode: string;
  referredBy: string;
  lastLoginAt: string;
  updatedAt: string;
}

export interface ReferralLevelInfo {
  points: number;
  level: number;
  nextLevelAt: number;
  progressPct: number;
}

/**
 * Deterministic short alphanumeric referral code derived from a user's UID
 * so raw Firebase UIDs are never exposed in shared links.
 */
export function makeReferralCode(uid: string): string {
  const clean = (uid || '').trim();
  if (!clean) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i * 17), 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36).padStart(6, '0').slice(-5);
  const part2 = (h2 >>> 0).toString(36).padStart(6, '0').slice(-4);
  return `g${part1}${part2}`;
}

export function buildReferralUrl(path = '/', code?: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://gameaov.alifislam.top';
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(cleanPath, origin);
  if (code && code.trim()) {
    url.searchParams.set('ref', code.trim().toLowerCase());
  }
  return url.toString();
}

export function computeReferralStats(signups = 0, clicks = 0): ReferralLevelInfo {
  const safeSignups = Math.max(0, Math.floor(signups));
  const safeClicks = Math.max(0, Math.floor(clicks));
  const points = safeSignups * 10 + safeClicks;
  const level = 1 + Math.floor(points / 50);
  const nextLevelAt = level * 50;
  const progressPct = Math.round(((points % 50) / 50) * 100);
  return { points, level, nextLevelAt, progressPct };
}

export function readPendingReferralCode(): string {
  try {
    return (localStorage.getItem(PENDING_REF_STORAGE_KEY) || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export function capturePendingReferralFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || '').trim().toLowerCase();
    if (!ref || !/^[a-z0-9]{4,24}$/.test(ref)) return '';
    localStorage.setItem(PENDING_REF_STORAGE_KEY, ref);
    return ref;
  } catch {
    return '';
  }
}

export async function recordReferralVisitClick(rawCode: string): Promise<void> {
  const code = (rawCode || '').trim().toLowerCase();
  if (!code || !/^[a-z0-9]{4,24}$/.test(code)) return;
  try {
    const seenRaw = sessionStorage.getItem(CLICKED_REF_SESSION_KEY);
    const seen = seenRaw ? (JSON.parse(seenRaw) as string[]) : [];
    if (seen.includes(code)) return;
    sessionStorage.setItem(CLICKED_REF_SESSION_KEY, JSON.stringify([...seen, code]));
  } catch {
    // Continue even if sessionStorage blocked
  }

  try {
    await updateDoc(doc(db, 'referrals', code), {
      clicks: increment(1),
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Silently ignore if referral doc does not exist or rules aren't published yet
  }
}

export async function syncOwnReferralDoc(
  user: User,
  displayName: string,
  isAdmin: boolean
): Promise<string> {
  const code = makeReferralCode(user.uid);
  if (!code) return '';
  const email = (user.email || '').trim().toLowerCase();
  const isPermanentOwner = email === OWNER_EMAIL.toLowerCase();

  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        email: user.email || '',
        displayName: displayName || user.displayName || '',
        referralCode: code,
        lastLoginAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch {
    // Ignore transient errors
  }

  try {
    const refDoc = doc(db, 'referrals', code);
    const existing = await getDoc(refDoc).catch(() => null);
    const baseData: Record<string, unknown> = {
      code,
      ownerUid: user.uid,
      ownerEmail: email,
      ownerName: displayName || user.displayName || email.split('@')[0] || 'Player',
      isAdmin: isAdmin || isPermanentOwner,
      updatedAt: new Date().toISOString(),
    };
    if (!existing || !existing.exists()) {
      baseData.clicks = 0;
      baseData.signups = 0;
    }
    await setDoc(refDoc, baseData, { merge: true });
  } catch {
    // Silently ignore if firestore.rules update for referrals hasn't been published yet
  }

  return code;
}

export async function claimPendingReferralSignup(newUser: User): Promise<boolean> {
  const pendingCode = readPendingReferralCode();
  if (!pendingCode) return false;
  const ownCode = makeReferralCode(newUser.uid);
  if (!ownCode || pendingCode === ownCode) return false;

  try {
    const userRef = doc(db, 'users', newUser.uid);
    const snap = await getDoc(userRef);
    const data = snap.exists() ? (snap.data() as { referredBy?: unknown }) : {};
    if (typeof data.referredBy === 'string' && data.referredBy.trim()) {
      localStorage.removeItem(PENDING_REF_STORAGE_KEY);
      return false;
    }

    await setDoc(
      userRef,
      {
        referredBy: pendingCode,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    await setDoc(
      doc(db, 'referrals', pendingCode),
      {
        code: pendingCode,
        signups: increment(1),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    localStorage.removeItem(PENDING_REF_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

function parseReferralDoc(id: string, d: Record<string, unknown>): ReferralDoc {
  return {
    code: typeof d.code === 'string' && d.code.trim() ? d.code.trim().toLowerCase() : id,
    ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : '',
    ownerEmail: typeof d.ownerEmail === 'string' ? d.ownerEmail.toLowerCase() : '',
    ownerName: typeof d.ownerName === 'string' ? d.ownerName : '',
    isAdmin: Boolean(d.isAdmin),
    clicks: Math.max(0, Number(d.clicks) || 0),
    signups: Math.max(0, Number(d.signups) || 0),
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
  };
}

export function subscribeMyReferral(
  code: string,
  onChange: (docData: ReferralDoc | null) => void
): Unsubscribe {
  const clean = (code || '').trim().toLowerCase();
  if (!clean) {
    onChange(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'referrals', clean),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(parseReferralDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    () => {
      // Ignore quietly if rules haven't been deployed yet
    }
  );
}

export function subscribeAllReferrals(
  onChange: (list: ReferralDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'referrals'),
    (snap) => {
      const list: ReferralDoc[] = [];
      snap.forEach((docSnap) => {
        list.push(parseReferralDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      list.sort((a, b) => {
        const scoreA = a.signups * 10 + a.clicks;
        const scoreB = b.signups * 10 + b.clicks;
        return scoreB - scoreA;
      });
      onChange(list);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}

export function subscribeAllUsersDirectory(
  onChange: (users: DirectoryUser[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list: DirectoryUser[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const email = typeof d.email === 'string' ? d.email.trim().toLowerCase() : '';
        list.push({
          uid: docSnap.id,
          email,
          displayName: typeof d.displayName === 'string' ? d.displayName.trim() : '',
          customPhoto: typeof d.customPhoto === 'string' ? d.customPhoto : '',
          referralCode:
            typeof d.referralCode === 'string' && d.referralCode.trim()
              ? d.referralCode.trim().toLowerCase()
              : makeReferralCode(docSnap.id),
          referredBy: typeof d.referredBy === 'string' ? d.referredBy.trim().toLowerCase() : '',
          lastLoginAt:
            typeof d.lastLoginAt === 'string'
              ? d.lastLoginAt
              : typeof d.updatedAt === 'string'
              ? d.updatedAt
              : '',
          updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
        });
      });
      list.sort((a, b) => (b.lastLoginAt || '').localeCompare(a.lastLoginAt || ''));
      onChange(list);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  );
}
