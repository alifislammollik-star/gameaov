import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RotateCcw,
  Share2,
  Shield,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  changeUserPassword,
  getAuthErrorMessage,
  hasPasswordProvider,
  isGoogleUser,
  updateUserDisplayName,
} from '../lib/firebase';
import {
  resolveEffectiveAvatar,
  resolveEffectiveName,
  saveUserProfile,
  type UserProfile,
} from '../lib/community';
import {
  buildReferralUrl,
  computeReferralStats,
  makeReferralCode,
  type ReferralDoc,
} from '../lib/referrals';
import { lockBodyScroll } from '../utils/scrollLock';

interface ProfileModalProps {
  user: User;
  userProfile: UserProfile | null;
  referralDoc?: ReferralDoc | null;
  onProfileUpdated: (profile: UserProfile) => void;
  onClose: () => void;
  onToast: (msg: string, kind?: 'ok' | 'err') => void;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const targetSize = 200;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    // Center square crop
    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - minSide) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - minSide) / 2));

    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProfileModal({
  user,
  userProfile,
  referralDoc = null,
  onProfileUpdated,
  onClose,
  onToast,
}: ProfileModalProps) {
  const googleLinked = isGoogleUser(user);
  const passwordEnabled = hasPasswordProvider(user);
  const refCode = referralDoc?.code || makeReferralCode(user.uid);
  const refUrl = buildReferralUrl('/', refCode);
  const refSignups = referralDoc?.signups ?? 0;
  const refClicks = referralDoc?.clicks ?? 0;
  const refStats = computeReferralStats(refSignups, refClicks);
  const [copiedRef, setCopiedRef] = useState(false);

  const [displayName, setDisplayName] = useState(() => resolveEffectiveName(user, userProfile));
  const [customPhoto, setCustomPhoto] = useState(() => userProfile?.customPhoto || '');
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => lockBodyScroll(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const effectiveAvatar = resolveEffectiveAvatar(user, {
    displayName,
    customPhoto,
    email: user.email || '',
  });

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileError('Please choose a valid image file (PNG, JPG, WebP).');
      return;
    }

    setSavingPhoto(true);
    setProfileError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      await saveUserProfile(user.uid, {
        customPhoto: dataUrl,
        displayName: displayName.trim() || resolveEffectiveName(user, userProfile),
        email: user.email || '',
      });
      setCustomPhoto(dataUrl);
      onProfileUpdated({
        displayName: displayName.trim() || resolveEffectiveName(user, userProfile),
        customPhoto: dataUrl,
        email: user.email || '',
      });
      onToast('Profile photo updated.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not update profile photo.'
      );
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleResetPhoto = async () => {
    setSavingPhoto(true);
    setProfileError(null);
    try {
      await saveUserProfile(user.uid, {
        customPhoto: '',
        email: user.email || '',
      });
      setCustomPhoto('');
      onProfileUpdated({
        displayName: displayName.trim() || resolveEffectiveName(user, userProfile),
        customPhoto: '',
        email: user.email || '',
      });
      onToast(googleLinked ? 'Restored Google profile photo.' : 'Profile photo removed.');
    } catch {
      setProfileError('Could not update photo right now.');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = displayName.trim();
    if (!clean) {
      setProfileError('Display name cannot be empty.');
      return;
    }
    setSavingName(true);
    setProfileError(null);
    try {
      await updateUserDisplayName(user, clean);
      await saveUserProfile(user.uid, {
        displayName: clean,
        customPhoto,
        email: user.email || '',
      });
      onProfileUpdated({
        displayName: clean,
        customPhoto,
        email: user.email || '',
      });
      onToast('Display name updated.');
    } catch (err) {
      setProfileError(getAuthErrorMessage(err).message);
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await changeUserPassword(user, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast('Password changed successfully.');
    } catch (err) {
      setPasswordError(getAuthErrorMessage(err).message);
    } finally {
      setSavingPassword(false);
    }
  };

  const initialChar = (displayName || user.email || 'U')[0].toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-md modal-backdrop-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_28px_80px_-16px_rgba(0,0,0,0.85)] modal-panel-in dark:border-white/[0.12] dark:bg-[#0E0E14]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-orange-500 to-transparent"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500">
              <UserIcon className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2
                id="profile-modal-title"
                className="font-display text-base font-extrabold text-zinc-900 dark:text-white"
              >
                Profile Settings
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {googleLinked ? 'Google Account' : 'Email & Password Account'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 transition-colors hover:bg-orange-500 hover:text-white dark:bg-white/[0.07] dark:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[80vh] space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* Avatar Upload & Preview */}
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/75 p-4 sm:flex-row dark:border-white/[0.08] dark:bg-white/[0.03]">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-orange-500/50 bg-zinc-900 shadow-md">
              {effectiveAvatar ? (
                <img
                  src={effectiveAvatar}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-orange-500/30 to-zinc-900 text-2xl font-extrabold text-white">
                  {initialChar}
                </div>
              )}
              {savingPhoto && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                </div>
              )}
            </div>

            <div className="flex-1 text-center sm:text-left">
              <p className="text-xs font-bold text-zinc-900 dark:text-white">
                Profile Photo
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {googleLinked
                  ? 'Using your Google photo, or upload a custom image.'
                  : effectiveAvatar
                  ? 'Custom profile photo active.'
                  : 'No photo uploaded yet. Upload your own profile picture.'}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={savingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-500 px-3 text-xs font-bold text-white transition-colors hover:bg-orange-400 disabled:opacity-60"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Upload Photo</span>
                </button>
                {customPhoto && (
                  <button
                    type="button"
                    disabled={savingPhoto}
                    onClick={handleResetPhoto}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-semibold text-zinc-700 hover:border-red-400 hover:text-red-500 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{googleLinked ? 'Use Google Photo' : 'Remove'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {profileError && (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
              {profileError}
            </p>
          )}

          {/* Display Name & Locked Email */}
          <form onSubmit={handleSaveName} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                Display Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={40}
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter display name"
                  className="h-10 flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
                />
                <button
                  type="submit"
                  disabled={savingName || !displayName.trim()}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-orange-500 px-4 text-xs font-bold text-white transition-colors hover:bg-orange-400 disabled:opacity-50"
                >
                  {savingName ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Save Name</span>
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                <span>Email Address</span>
                <Lock className="h-3 w-3 text-zinc-400" />
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="email"
                  value={user.email || ''}
                  readOnly
                  disabled
                  className="h-10 w-full cursor-not-allowed rounded-xl border border-zinc-200 bg-zinc-100 pr-3 pl-9 text-xs text-zinc-500 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-zinc-400"
                />
              </div>
              <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                {googleLinked
                  ? 'Email cannot be changed for Google accounts.'
                  : 'Account email cannot be edited.'}
              </p>
            </div>
          </form>

          {/* Personal Referral Link, Points & Level */}
          <div className="space-y-3 rounded-2xl border border-sky-500/25 bg-sky-500/[0.06] p-4 dark:bg-sky-500/[0.08]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-sky-600 dark:text-sky-400">
                  <Share2 className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-zinc-900 dark:text-white">
                    My Referral Link &amp; Level
                  </h3>
                  <p className="text-[10px] text-zinc-600 dark:text-zinc-400">
                    Share to earn points (+1 per click, +10 per signup)
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                <Trophy className="h-3 w-3" />
                Level {refStats.level}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white/80 px-2 py-1.5 dark:bg-[#101018]">
                <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Referrals
                </p>
                <p className="font-mono text-sm font-extrabold text-zinc-900 tabular-nums dark:text-white">
                  {refSignups}
                </p>
              </div>
              <div className="rounded-lg bg-white/80 px-2 py-1.5 dark:bg-[#101018]">
                <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Clicks
                </p>
                <p className="font-mono text-sm font-extrabold text-zinc-900 tabular-nums dark:text-white">
                  {refClicks}
                </p>
              </div>
              <div className="rounded-lg bg-white/80 px-2 py-1.5 dark:bg-[#101018]">
                <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Points
                </p>
                <p className="font-mono text-sm font-extrabold text-sky-600 tabular-nums dark:text-sky-400">
                  {refStats.points}
                </p>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-zinc-600 dark:text-zinc-400">
                <span>Level {refStats.level} progress</span>
                <span className="tabular-nums">
                  {refStats.points} / {refStats.nextLevelAt} pts
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-amber-400 transition-all duration-500"
                  style={{ width: `${Math.max(4, refStats.progressPct)}%` }}
                />
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={refUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-9 min-w-0 flex-1 rounded-lg border border-sky-500/25 bg-white px-2.5 font-mono text-[11px] text-zinc-800 dark:bg-[#0D0D14] dark:text-zinc-200"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(refUrl);
                    setCopiedRef(true);
                    onToast('Referral link copied!', 'ok');
                    window.setTimeout(() => setCopiedRef(false), 1800);
                  } catch {
                    onToast('Could not copy link.', 'err');
                  }
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-bold text-white transition-colors hover:bg-sky-500"
              >
                {copiedRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedRef ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Change Password Section (Email/Password Accounts Only) */}
          {passwordEnabled && (
            <form
              onSubmit={handleChangePassword}
              className="space-y-3 border-t border-zinc-200/80 pt-5 dark:border-white/[0.08]"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
                  <Shield className="h-3.5 w-3.5 text-orange-500" />
                  <span>Change Password</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-orange-500 dark:text-zinc-400"
                >
                  {showPasswords ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Hide</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>Show</span>
                    </>
                  )}
                </button>
              </div>

              {passwordError && (
                <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
                  {passwordError}
                </p>
              )}

              <input
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
              />
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type={showPasswords ? 'text' : 'password'}
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
                />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 text-xs text-zinc-900 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#15151E] dark:text-white dark:focus:bg-[#181822]"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-orange-500/40 bg-orange-500/12 text-xs font-bold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white disabled:opacity-50 dark:text-orange-300"
              >
                {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Update Password</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
