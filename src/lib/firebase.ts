import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const OWNER_EMAIL = 'alifislammollik@gmail.com';

const firebaseConfig = {
  apiKey: 'AIzaSyAwPpc-ThytRjp7nZo_MDUQVUj6Bl1YcZE',
  authDomain: 'game-85ead.firebaseapp.com',
  projectId: 'game-85ead',
  storageBucket: 'game-85ead.firebasestorage.app',
  messagingSenderId: '1021669063130',
  appId: '1:1021669063130:web:bab18aa753687dcf3428e3',
  measurementId: 'G-R66QWYK42L',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Persist sign-in across reloads in browser storage
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback silently if storage is restricted
});

// Safely initialize Analytics only in supported browser contexts
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(app);
      }
    })
    .catch(() => {
      // Ignore analytics errors in restricted/private environments
    });
}

export function isOwnerUser(user: User | null): boolean {
  if (!user || !user.email) return false;
  return user.email.toLowerCase() === OWNER_EMAIL.toLowerCase() && user.emailVerified;
}

export function isAdminUser(
  user: User | null,
  delegatedAllowed = false
): boolean {
  if (!user || !user.email) return false;
  if (isOwnerUser(user)) return true;
  return delegatedAllowed && user.emailVerified;
}

export function isGoogleUser(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'google.com');
}

export function hasPasswordProvider(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export async function signInWithGooglePopup() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithGoogleRedirect() {
  return signInWithRedirect(auth, googleProvider);
}

export async function handleGoogleRedirectResult() {
  try {
    return await getRedirectResult(auth);
  } catch {
    return null;
  }
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(displayName: string, email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim();
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  return cred;
}

export async function sendPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function sendVerificationEmail(user: User) {
  return sendEmailVerification(user);
}

export async function updateUserDisplayName(user: User, displayName: string) {
  const clean = displayName.trim();
  if (!clean) throw new Error('Display name cannot be empty.');
  await updateProfile(user, { displayName: clean });
}

export async function changeUserPassword(
  user: User,
  currentPassword: string,
  newPassword: string
) {
  if (!user.email) {
    throw new Error('No email address found for this account.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

export async function signOutUser() {
  return signOut(auth);
}

export function getAuthErrorMessage(err: unknown): { code: string; message: string } {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Incorrect email or password. Please check your details and try again.',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message: 'An account with this email already exists. Try signing in instead.',
      };
    case 'auth/weak-password':
      return {
        code,
        message: 'Password should be at least 6 characters long.',
      };
    case 'auth/invalid-email':
      return {
        code,
        message: 'Please enter a valid email address.',
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: 'Too many attempts. Please wait a moment before trying again.',
      };
    case 'auth/requires-recent-login':
      return {
        code,
        message: 'Please sign in again before changing your password.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Sign-in popup was blocked by your browser. Please allow popups or try redirect sign-in.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'Sign-in window was closed before finishing. Please try again.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'A sign-in window is already open. Please complete or close it first.',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message: 'This sign-in method is currently unavailable.',
      };
    default:
      return {
        code,
        message:
          err instanceof Error && err.message
            ? err.message
            : 'Authentication could not be completed. Please try again.',
      };
  }
}
