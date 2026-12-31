import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  getAuthErrorMessage,
  isAdminUser,
  sendPasswordReset,
  signInWithEmail,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  signUpWithEmail,
} from '../lib/firebase';
import { saveUserProfile } from '../lib/community';
import { lockBodyScroll } from '../utils/scrollLock';
import { GameAovBrand } from './BrandLogos';

interface AuthModalProps {
  onClose: () => void;
  onSuccess: (label: string | null, isAdmin: boolean) => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

export function AuthModal({ onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState<'google' | 'email' | 'reset' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => lockBodyScroll(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMessage(null);
    setResetSent(false);
    setShowRedirectFallback(false);
  };

  const handleGoogleLogin = async () => {
    setLoading('google');
    setErrorMessage(null);
    setShowRedirectFallback(false);
    try {
      const result = await signInWithGooglePopup();
      onSuccess(result.user.displayName || result.user.email, isAdminUser(result.user));
      onClose();
    } catch (err) {
      const parsed = getAuthErrorMessage(err);
      setErrorMessage(parsed.message);
      if (
        parsed.code === 'auth/popup-blocked' ||
        parsed.code === 'auth/popup-closed-by-user'
      ) {
        setShowRedirectFallback(true);
      }
    } finally {
      setLoading(null);
    }
  };

  const handleGoogleRedirect = async () => {
    setLoading('google');
    setErrorMessage(null);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setErrorMessage(getAuthErrorMessage(err).message);
      setLoading(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (mode === 'reset') {
      if (!email.trim()) {
        setErrorMessage('Please enter your email address.');
        return;
      }
      setLoading('reset');
      try {
        await sendPasswordReset(email);
        setResetSent(true);
      } catch (err) {
        setErrorMessage(getAuthErrorMessage(err).message);
      } finally {
        setLoading(null);
      }
      return;
    }

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setErrorMessage('Please enter your display name.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }
    }

    setLoading('email');
    try {
      if (mode === 'signup') {
        const cred = await signUpWithEmail(name, email, password);
        await saveUserProfile(cred.user.uid, {
          displayName: name.trim(),
          email: cred.user.email || email.trim(),
          customPhoto: '',
        }).catch(() => {});
        onSuccess(name.trim() || cred.user.email, isAdminUser(cred.user));
        onClose();
      } else {
        const cred = await signInWithEmail(email, password);
        onSuccess(cred.user.displayName || cred.user.email, isAdminUser(cred.user));
        onClose();
      }
    } catch (err) {
      setErrorMessage(getAuthErrorMessage(err).message);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-md modal-backdrop-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_28px_80px_-16px_rgba(0,0,0,0.85)] modal-panel-in dark:border-white/[0.12] dark:bg-[#0E0E14]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-orange-500 to-transparent"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close login modal"
          className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 transition-colors hover:bg-orange-500 hover:text-white dark:bg-white/[0.07] dark:text-zinc-300"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="max-h-[90vh] overflow-y-auto p-6 sm:p-7">
          {/* Brand Logo */}
          <div className="mx-auto flex justify-center py-1">
            <GameAovBrand size="lg" />
          </div>

          <h2
            id="auth-modal-title"
            className="font-display mt-3 text-center text-xl font-extrabold tracking-tight text-zinc-900 dark:text-white"
          >
            {mode === 'signup'
              ? 'Create your account'
              : mode === 'reset'
              ? 'Reset your password'
              : 'Welcome back'}
          </h2>
          <p className="mt-1 text-center text-xs text-zinc-600 dark:text-zinc-400">
            {mode === 'signup'
              ? 'Save games, upload your avatar, and join discussions.'
              : mode === 'reset'
              ? 'Enter your email and we will send a password reset link.'
              : 'Sign in with Google or your email and password.'}
          </p>

          {/* Sign In / Create Account Switcher */}
          {mode !== 'reset' && (
            <div className="mt-5 grid grid-cols-2 rounded-xl border border-zinc-200 bg-zinc-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`h-8 rounded-lg text-xs font-bold transition-all ${
                  mode === 'signin'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-orange-500 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`h-8 rounded-lg text-xs font-bold transition-all ${
                  mode === 'signup'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-orange-500 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Error Feedback */}
          {errorMessage && (
            <div className="mt-4 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs leading-relaxed text-red-700 dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                <div className="space-y-1.5">
                  <p className="font-semibold">{errorMessage}</p>
                  {showRedirectFallback && (
                    <button
                      type="button"
                      onClick={handleGoogleRedirect}
                      className="text-[11px] font-bold text-orange-600 underline hover:text-orange-500 dark:text-orange-300"
                    >
                      Try full-page Google redirect sign-in
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Reset Success */}
          {resetSent && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <span>Password reset email sent. Check your inbox or spam folder.</span>
            </div>
          )}

          {/* Google Sign-In */}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={loading !== null}
                onClick={handleGoogleLogin}
                className="mt-4 flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-bold text-zinc-900 shadow-sm transition-all hover:border-orange-500 hover:bg-zinc-50 active:scale-[0.99] disabled:opacity-60 dark:border-white/15 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
              >
                {loading === 'google' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                ) : (
                  <GoogleIcon />
                )}
                <span>Continue with Google</span>
              </button>

              <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <span className="h-px flex-1 bg-zinc-200 dark:bg-white/10" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-zinc-200 dark:bg-white/10" />
              </div>
            </>
          )}

          {/* Email & Password Form */}
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                  Display Name
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your gamer name"
                    className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 pr-3 pl-9 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 pr-3 pl-9 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[11px] font-semibold text-orange-600 hover:underline dark:text-orange-400"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 pr-10 pl-9 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 pr-3 pl-9 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading !== null}
              className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_10px_26px_-8px_rgba(var(--gv-accent-rgb),0.8)] transition-all hover:bg-orange-400 active:scale-[0.99] disabled:opacity-60"
            >
              {(loading === 'email' || loading === 'reset') && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              <span>
                {mode === 'signup'
                  ? 'Create Account'
                  : mode === 'reset'
                  ? 'Send Reset Link'
                  : 'Sign In'}
              </span>
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-semibold text-zinc-600 hover:text-orange-500 dark:text-zinc-400"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Sign In</span>
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
