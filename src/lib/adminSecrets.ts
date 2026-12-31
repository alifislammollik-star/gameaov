import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export interface AdminIntegrationKeys {
  archiveAccessKey: string;
  archiveSecretKey: string;
  imgbbApiKey: string;
  geminiApiKey: string;
  updatedAt?: string;
}

export const EMPTY_ADMIN_KEYS: AdminIntegrationKeys = {
  archiveAccessKey: '',
  archiveSecretKey: '',
  imgbbApiKey: '',
  geminiApiKey: '',
};

const SECRETS_DOC_REF = () => doc(db, 'adminSecrets', 'integrations');

/**
 * Fetches admin integration keys directly from Firestore server memory.
 * Caller must only keep the returned object ephemerally in React state
 * while the authenticated admin session is active.
 */
export async function loadAdminIntegrationKeys(): Promise<AdminIntegrationKeys> {
  const snap = await getDocFromServer(SECRETS_DOC_REF());
  if (!snap.exists()) {
    return { ...EMPTY_ADMIN_KEYS };
  }
  const data = snap.data() as Record<string, unknown>;
  return {
    archiveAccessKey:
      typeof data.archiveAccessKey === 'string' ? data.archiveAccessKey.trim() : '',
    archiveSecretKey:
      typeof data.archiveSecretKey === 'string' ? data.archiveSecretKey.trim() : '',
    imgbbApiKey: typeof data.imgbbApiKey === 'string' ? data.imgbbApiKey.trim() : '',
    geminiApiKey: typeof data.geminiApiKey === 'string' ? data.geminiApiKey.trim() : '',
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
  };
}

export async function saveAdminIntegrationKeys(
  keys: AdminIntegrationKeys
): Promise<AdminIntegrationKeys> {
  const payload = {
    archiveAccessKey: keys.archiveAccessKey.trim(),
    archiveSecretKey: keys.archiveSecretKey.trim(),
    imgbbApiKey: keys.imgbbApiKey.trim(),
    geminiApiKey: keys.geminiApiKey.trim(),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(SECRETS_DOC_REF(), payload, { merge: true });
  return payload;
}
