import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type { DownloadMirror } from '../types/game';

export interface PaymentMethod {
  id: string;
  name: string;
  iconUrl: string;
  accountNumber: string;
  accountType: string;
  instructions: string;
  enabled: boolean;
}

export interface PaymentConfig {
  methods: PaymentMethod[];
  updatedAt?: string;
}

export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequest {
  id: string;
  gameId: number;
  gameTitle: string;
  gameImageUrl: string;
  price: number;
  currency: string;
  uid: string;
  userEmail: string;
  userName: string;
  userAvatar: string;
  methodId: string;
  methodName: string;
  methodAccount: string;
  senderAccount: string;
  transactionId: string;
  screenshotUrl: string;
  note: string;
  status: PaymentRequestStatus;
  adminNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface UserNotification {
  id: string;
  uid: string;
  gameId: number;
  gameTitle: string;
  gameImageUrl: string;
  type: 'payment_approved' | 'payment_rejected';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

const PAYMENT_CONFIG_DOC_ID = 'site-payment-methods';

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  methods: [],
};

function sanitizeMethod(raw: unknown, idx: number): PaymentMethod | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const name = typeof o.name === 'string' ? o.name.trim() : '';
  const accountNumber = typeof o.accountNumber === 'string' ? o.accountNumber.trim() : '';
  if (!name && !accountNumber) return null;
  return {
    id: typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `pm_${Date.now()}_${idx}`,
    name: name.slice(0, 60),
    iconUrl: typeof o.iconUrl === 'string' ? o.iconUrl.trim().slice(0, 500) : '',
    accountNumber: accountNumber.slice(0, 120),
    accountType: typeof o.accountType === 'string' ? o.accountType.trim().slice(0, 40) : '',
    instructions: typeof o.instructions === 'string' ? o.instructions.trim().slice(0, 300) : '',
    enabled: o.enabled !== false,
  };
}

export function formatPrice(price?: number, currency?: string): string {
  const amount = typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : 0;
  const sym = (currency || '৳').trim();
  const formatted = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  if (sym === 'BDT') return `৳${formatted}`;
  if (sym === 'USD') return `$${formatted}`;
  if (sym === 'INR') return `₹${formatted}`;
  return `${sym}${formatted}`;
}

/**
 * Load payment methods configured by Admin (stored in gameDetails/site-payment-methods so public read works cleanly).
 */
export async function loadPaymentConfig(): Promise<PaymentConfig> {
  try {
    const snap = await getDoc(doc(db, 'gameDetails', PAYMENT_CONFIG_DOC_ID));
    if (!snap.exists()) return { ...DEFAULT_PAYMENT_CONFIG };
    const data = snap.data() as Record<string, unknown>;
    const methods = Array.isArray(data.methods)
      ? data.methods
          .map((item, i) => sanitizeMethod(item, i))
          .filter((item): item is PaymentMethod => item !== null)
      : [];
    return {
      methods,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    };
  } catch {
    return { ...DEFAULT_PAYMENT_CONFIG };
  }
}

export async function savePaymentConfig(methods: PaymentMethod[]): Promise<PaymentConfig> {
  const clean = methods
    .map((m, i) => sanitizeMethod(m, i))
    .filter((m): m is PaymentMethod => m !== null)
    .slice(0, 20);
  const payload: PaymentConfig = {
    methods: clean,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'gameDetails', PAYMENT_CONFIG_DOC_ID), payload);
  return payload;
}

/**
 * Protected download mirrors for premium games (gameLinks/{gameId}).
 * Only readable by Admin or users with an approved unlock doc at premiumUnlocks/{uid}_{gameId}.
 */
export async function saveProtectedGameLinks(gameId: number, links: DownloadMirror[]): Promise<void> {
  await setDoc(doc(db, 'gameLinks', String(gameId)), {
    gameId,
    links: links.filter((l) => l && typeof l.url === 'string' && l.url.trim().length > 0),
    updatedAt: new Date().toISOString(),
  });
}

export async function loadProtectedGameLinks(gameId: number): Promise<DownloadMirror[]> {
  try {
    const snap = await getDoc(doc(db, 'gameLinks', String(gameId)));
    if (!snap.exists()) return [];
    const data = snap.data() as { links?: unknown };
    if (!Array.isArray(data.links)) return [];
    return data.links
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const o = item as { label?: unknown; url?: unknown };
        const url = typeof o.url === 'string' ? o.url.trim() : '';
        if (!url) return null;
        const label = typeof o.label === 'string' && o.label.trim() ? o.label.trim() : 'Download';
        return { label, url };
      })
      .filter((x): x is DownloadMirror => x !== null);
  } catch {
    return [];
  }
}

export function subscribeUserUnlocks(
  uid: string,
  onChange: (unlockedIds: Set<number>) => void
): Unsubscribe {
  const q = query(collection(db, 'premiumUnlocks'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const ids = new Set<number>();
      snap.forEach((docSnap) => {
        const d = docSnap.data() as { gameId?: unknown };
        const gid = Number(d.gameId);
        if (Number.isFinite(gid) && gid > 0) ids.add(gid);
      });
      onChange(ids);
    },
    () => {
      // Ignore quietly if rules haven't been deployed yet
    }
  );
}

export async function submitPaymentRequest(
  input: Omit<PaymentRequest, 'id' | 'status' | 'createdAt' | 'reviewedAt' | 'adminNote'>
): Promise<PaymentRequest> {
  const payload = {
    gameId: input.gameId,
    gameTitle: input.gameTitle.slice(0, 160),
    gameImageUrl: (input.gameImageUrl || '').slice(0, 500),
    price: Number(input.price) || 0,
    currency: (input.currency || '৳').slice(0, 12),
    uid: input.uid,
    userEmail: (input.userEmail || '').slice(0, 160),
    userName: (input.userName || 'Player').slice(0, 80),
    userAvatar: (input.userAvatar || '').slice(0, 500),
    methodId: (input.methodId || '').slice(0, 80),
    methodName: (input.methodName || '').slice(0, 60),
    methodAccount: (input.methodAccount || '').slice(0, 120),
    senderAccount: (input.senderAccount || '').trim().slice(0, 120),
    transactionId: input.transactionId.trim().slice(0, 120),
    screenshotUrl: (input.screenshotUrl || '').trim(),
    note: (input.note || '').trim().slice(0, 400),
    status: 'pending' as PaymentRequestStatus,
    createdAt: new Date().toISOString(),
  };

  if (payload.screenshotUrl.length > 260000) {
    throw new Error('Screenshot is too large. Please pick a smaller image or paste an image link.');
  }

  const ref = await addDoc(collection(db, 'paymentRequests'), payload);
  return { id: ref.id, ...payload };
}

export function subscribeAllPaymentRequests(
  onChange: (list: PaymentRequest[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'paymentRequests'),
    (snap) => {
      const items: PaymentRequest[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        items.push({
          id: docSnap.id,
          gameId: Number(d.gameId) || 0,
          gameTitle: typeof d.gameTitle === 'string' ? d.gameTitle : 'Game',
          gameImageUrl: typeof d.gameImageUrl === 'string' ? d.gameImageUrl : '',
          price: Number(d.price) || 0,
          currency: typeof d.currency === 'string' ? d.currency : '৳',
          uid: typeof d.uid === 'string' ? d.uid : '',
          userEmail: typeof d.userEmail === 'string' ? d.userEmail : '',
          userName: typeof d.userName === 'string' ? d.userName : 'User',
          userAvatar: typeof d.userAvatar === 'string' ? d.userAvatar : '',
          methodId: typeof d.methodId === 'string' ? d.methodId : '',
          methodName: typeof d.methodName === 'string' ? d.methodName : '',
          methodAccount: typeof d.methodAccount === 'string' ? d.methodAccount : '',
          senderAccount: typeof d.senderAccount === 'string' ? d.senderAccount : '',
          transactionId: typeof d.transactionId === 'string' ? d.transactionId : '',
          screenshotUrl: typeof d.screenshotUrl === 'string' ? d.screenshotUrl : '',
          note: typeof d.note === 'string' ? d.note : '',
          status:
            d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
          adminNote: typeof d.adminNote === 'string' ? d.adminNote : '',
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
          reviewedAt: typeof d.reviewedAt === 'string' ? d.reviewedAt : undefined,
        });
      });
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onChange(items);
    },
    () => {
      // Ignore quietly if rules haven't been deployed yet
    }
  );
}

export async function loadUserPaymentRequestsForGame(
  uid: string,
  gameId: number
): Promise<PaymentRequest[]> {
  try {
    const q = query(
      collection(db, 'paymentRequests'),
      where('uid', '==', uid),
      where('gameId', '==', gameId)
    );
    const snap = await getDocs(q);
    const items: PaymentRequest[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      items.push({
        id: docSnap.id,
        gameId: Number(d.gameId) || gameId,
        gameTitle: typeof d.gameTitle === 'string' ? d.gameTitle : '',
        gameImageUrl: typeof d.gameImageUrl === 'string' ? d.gameImageUrl : '',
        price: Number(d.price) || 0,
        currency: typeof d.currency === 'string' ? d.currency : '৳',
        uid,
        userEmail: typeof d.userEmail === 'string' ? d.userEmail : '',
        userName: typeof d.userName === 'string' ? d.userName : '',
        userAvatar: typeof d.userAvatar === 'string' ? d.userAvatar : '',
        methodId: typeof d.methodId === 'string' ? d.methodId : '',
        methodName: typeof d.methodName === 'string' ? d.methodName : '',
        methodAccount: typeof d.methodAccount === 'string' ? d.methodAccount : '',
        senderAccount: typeof d.senderAccount === 'string' ? d.senderAccount : '',
        transactionId: typeof d.transactionId === 'string' ? d.transactionId : '',
        screenshotUrl: typeof d.screenshotUrl === 'string' ? d.screenshotUrl : '',
        note: typeof d.note === 'string' ? d.note : '',
        status:
          d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        adminNote: typeof d.adminNote === 'string' ? d.adminNote : '',
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
        reviewedAt: typeof d.reviewedAt === 'string' ? d.reviewedAt : undefined,
      });
    });
    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return items;
  } catch {
    return [];
  }
}

export async function approvePaymentRequest(req: PaymentRequest, adminEmail: string): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.update(doc(db, 'paymentRequests', req.id), {
    status: 'approved',
    reviewedAt: now,
    adminNote: 'Approved — download unlocked.',
  });

  const unlockId = `${req.uid}_${req.gameId}`;
  batch.set(doc(db, 'premiumUnlocks', unlockId), {
    uid: req.uid,
    gameId: req.gameId,
    gameTitle: req.gameTitle,
    requestId: req.id,
    unlockedAt: now,
    unlockedBy: adminEmail,
  });

  const notifRef = doc(collection(db, 'userNotifications'));
  batch.set(notifRef, {
    uid: req.uid,
    gameId: req.gameId,
    gameTitle: req.gameTitle,
    gameImageUrl: req.gameImageUrl || '',
    type: 'payment_approved',
    title: 'Game Unlocked & Ready!',
    message: `Your payment for "${req.gameTitle}" was approved. You can download it now!`,
    read: false,
    createdAt: now,
  });

  await batch.commit();
}

export async function rejectPaymentRequest(req: PaymentRequest, reason?: string): Promise<void> {
  const now = new Date().toISOString();
  const noteText = (reason || 'Transaction could not be verified. Please double-check and resubmit.').trim().slice(0, 300);
  const batch = writeBatch(db);

  batch.update(doc(db, 'paymentRequests', req.id), {
    status: 'rejected',
    reviewedAt: now,
    adminNote: noteText,
  });

  const notifRef = doc(collection(db, 'userNotifications'));
  batch.set(notifRef, {
    uid: req.uid,
    gameId: req.gameId,
    gameTitle: req.gameTitle,
    gameImageUrl: req.gameImageUrl || '',
    type: 'payment_rejected',
    title: 'Payment Not Verified',
    message: `"${req.gameTitle}": ${noteText}`,
    read: false,
    createdAt: now,
  });

  await batch.commit();
}

export async function deletePaymentRequest(id: string): Promise<void> {
  await deleteDoc(doc(db, 'paymentRequests', id));
}

export function subscribeUserNotifications(
  uid: string,
  onChange: (items: UserNotification[]) => void
): Unsubscribe {
  const q = query(collection(db, 'userNotifications'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: UserNotification[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        items.push({
          id: docSnap.id,
          uid,
          gameId: Number(d.gameId) || 0,
          gameTitle: typeof d.gameTitle === 'string' ? d.gameTitle : '',
          gameImageUrl: typeof d.gameImageUrl === 'string' ? d.gameImageUrl : '',
          type: d.type === 'payment_rejected' ? 'payment_rejected' : 'payment_approved',
          title: typeof d.title === 'string' ? d.title : 'Notification',
          message: typeof d.message === 'string' ? d.message : '',
          read: Boolean(d.read),
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
        });
      });
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onChange(items);
    },
    () => {
      // Ignore quietly if rules haven't been deployed yet
    }
  );
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'userNotifications', id), { read: true });
  } catch {
    // Ignore
  }
}

export async function markAllNotificationsRead(items: UserNotification[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread.slice(0, 50)) {
      batch.update(doc(db, 'userNotifications', n.id), { read: true });
    }
    await batch.commit();
  } catch {
    // Ignore
  }
}

/**
 * Compress a user-picked payment screenshot into a compact JPEG data URL (< 180 KB)
 * so it uploads reliably from any mobile or desktop without requiring a separate key.
 */
export function compressProofImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxDim = 760;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas unavailable.'));
          return;
        }
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 210000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 250000) {
          reject(new Error('Image is still too large after compression. Try cropping or pasting a URL.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
