import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Gamepad2,
  HardDrive,
  Layers,
  Link2,
  Loader2,
  Monitor,
  Pencil,
  Server,
  Share2,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CollectionGroup, DownloadMirror, Game, GameDetails, SystemSpecs } from '../types/game';
import { getFallbackGradient, getRelatedGames, getSizeBadgeClass } from '../utils/catalog';
import { findSeriesForGame } from '../utils/series';
import { buildBaselineDetails } from '../utils/gameSpecs';
import {
  recordGameDownload,
  resolveEffectiveAvatar,
  resolveEffectiveName,
  type GameStats,
  type UserProfile,
} from '../lib/community';
import {
  loadProtectedGameLinks,
  loadUserPaymentRequestsForGame,
  type PaymentMethod,
  type PaymentRequest,
} from '../lib/payments';
import type { TranslationStrings } from '../utils/i18n';
import { buildReferralUrl } from '../lib/referrals';
import { lockBodyScroll } from '../utils/scrollLock';
import { GameCommunityPanel } from './GameCommunityPanel';
import { PremiumCheckoutPanel } from './PremiumCheckoutPanel';

interface GameModalProps {
  game: Game;
  allGames: Game[];
  isSaved: boolean;
  isAdmin: boolean;
  isUnlocked?: boolean;
  paymentMethods?: PaymentMethod[];
  user: User | null;
  userProfile: UserProfile | null;
  referralCode?: string;
  t: TranslationStrings;
  cachedDetails?: GameDetails | null;
  initialDownloads?: number;
  onLoadDetails: (gameId: number) => Promise<GameDetails | null>;
  onSaveDetails: (gameId: number, details: GameDetails) => Promise<void>;
  onEditGame: (game: Game, details: GameDetails) => void;
  onDeleteGame: (game: Game) => Promise<void>;
  onRequireAuth: () => void;
  onStatsUpdated?: (gameId: number, stats: GameStats) => void;
  onToast: (msg: string, kind?: 'ok' | 'err') => void;
  onClose: () => void;
  onSelectGame: (game: Game) => void;
  onToggleSave: (gameId: number) => void;
  onNavigateAdjacent: (direction: -1 | 1) => void;
  collections?: CollectionGroup[];
  onOpenCollection?: (collection: CollectionGroup) => void;
}

function getMirrorHost(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl.replace(/^https?:\/\//i, '').split('/')[0] || 'Direct Link';
  }
}

function MirrorHostIcon({
  host,
  isPrimary,
  isTorrent,
}: {
  host: string;
  isPrimary: boolean;
  isTorrent: boolean;
}) {
  const candidates =
    host && host.includes('.')
      ? [
          ...(host.toLowerCase().includes('datavaults.co')
            ? ['https://datavaults.co/images/favicon/apple-touch-icon.png']
            : []),
          `https://icons.duckduckgo.com/ip3/${host}.ico`,
        ]
      : [];

  const [step, setStep] = useState(0);
  const src = candidates[step];

  if (src) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-white p-1 rounded-xl">
        <img
          src={src}
          alt={host}
          referrerPolicy="no-referrer"
          onError={() => setStep((s) => s + 1)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  if (isPrimary) return <Zap className="h-5 w-5" />;
  if (isTorrent) return <HardDrive className="h-5 w-5" />;
  return <Server className="h-5 w-5" />;
}

export function GameModal({
  game,
  allGames,
  isSaved,
  isAdmin,
  isUnlocked = false,
  paymentMethods = [],
  user,
  userProfile,
  referralCode = '',
  t,
  cachedDetails,
  initialDownloads = 0,
  onLoadDetails,
  onSaveDetails: _onSaveDetails,
  onEditGame,
  onDeleteGame,
  onRequireAuth,
  onStatsUpdated,
  onToast,
  onClose,
  onSelectGame,
  onToggleSave,
  onNavigateAdjacent,
  collections = [],
  onOpenCollection,
}: GameModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [details, setDetails] = useState<GameDetails>(
    () => cachedDetails ?? buildBaselineDetails(game)
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [downloadsOverride, setDownloadsOverride] = useState<number | undefined>(
    initialDownloads > 0 ? initialDownloads : undefined
  );
  const downloadsRef = useRef<number | undefined>(
    initialDownloads > 0 ? initialDownloads : undefined
  );
  downloadsRef.current = downloadsOverride;
  const [protectedLinks, setProtectedLinks] = useState<DownloadMirror[] | null>(null);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [userPayRequests, setUserPayRequests] = useState<PaymentRequest[]>([]);

  const isLocked = Boolean(game.isPremium) && !isAdmin && !isUnlocked;
  const effectiveLinks =
    game.isPremium && !isLocked
      ? (protectedLinks && protectedLinks.length > 0 ? protectedLinks : game.links)
      : game.links;

  const requestClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 230);
  };

  const seriesMatch = findSeriesForGame(game, collections);
  const seriesGames = seriesMatch?.collection.games ?? [];
  const related = seriesMatch ? [] : getRelatedGames(game, allGames, 6);

  useEffect(() => {
    setImgFailed(false);
    setCopiedUrl(null);
    setCopiedTitle(false);
    setConfirmDelete(false);
    setDownloadsOverride(initialDownloads > 0 ? initialDownloads : undefined);
    setDetails(cachedDetails ?? buildBaselineDetails(game));

    let active = true;
    onLoadDetails(game.id)
      .then((found) => {
        if (active && found) setDetails(found);
      })
      .catch(() => {
        // Keep baseline details if Firestore is unavailable
      });

    return () => {
      active = false;
    };
  }, [game.id, cachedDetails, onLoadDetails]);

  // Load protected mirrors when unlocked/admin, or user's existing payment submissions when locked
  useEffect(() => {
    let active = true;
    setProtectedLinks(null);
    setUserPayRequests([]);
    if (!game.isPremium) return;

    if (isAdmin || isUnlocked) {
      setLoadingLinks(true);
      loadProtectedGameLinks(game.id)
        .then((list) => {
          if (active) setProtectedLinks(list);
        })
        .finally(() => {
          if (active) setLoadingLinks(false);
        });
    } else if (user) {
      loadUserPaymentRequestsForGame(user.uid, game.id).then((list) => {
        if (active) setUserPayRequests(list);
      });
    }
    return () => {
      active = false;
    };
  }, [game.id, game.isPremium, isAdmin, isUnlocked, user]);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;
  const navigateAdjacentRef = useRef(onNavigateAdjacent);
  navigateAdjacentRef.current = onNavigateAdjacent;

  useEffect(() => lockBodyScroll(), []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestCloseRef.current();
      else if (e.key === 'ArrowLeft') navigateAdjacentRef.current(-1);
      else if (e.key === 'ArrowRight') navigateAdjacentRef.current(1);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const copyText = async (text: string, marker: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (marker === 'title') {
        setCopiedTitle(true);
        setTimeout(() => setCopiedTitle(false), 1800);
      } else if (marker === 'share') {
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 1800);
      } else {
        setCopiedUrl(marker);
        setTimeout(() => setCopiedUrl(null), 1800);
      }
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteGame(game);
      requestClose();
    } catch {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-2.5 backdrop-blur-md sm:p-6 ${
        isClosing ? 'modal-backdrop-out' : 'modal-backdrop-in'
      }`}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-modal-title"
    >
      <div
        className={`relative w-full max-w-5xl overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-[0_32px_100px_-16px_rgba(0,0,0,0.9)] dark:border-white/[0.1] dark:bg-[#0A0A0F] ${
          isClosing ? 'modal-panel-out' : 'modal-panel-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cinematic Cover-Art Atmospheric Wash */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[440px] overflow-hidden" aria-hidden="true">
          {!imgFailed && game.imageUrl && (
            <img
              src={game.imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="cover-glow-drift h-full w-full object-cover object-top opacity-30 blur-2xl scale-110 dark:opacity-50"
            />
          )}
          <div
            className="gaming-ambient-glow absolute -top-28 right-0 h-80 w-80 rounded-full opacity-35 blur-3xl dark:opacity-45"
            style={{
              background:
                'radial-gradient(circle at center, rgba(var(--gv-accent-rgb), 0.42), transparent 68%)',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/55 via-white/85 to-white dark:from-[#0A0A0F]/35 dark:via-[#0A0A0F]/82 dark:to-[#0A0A0F]" />
          <div className="absolute inset-0 bg-gradient-to-r from-white/70 via-transparent to-white/40 dark:from-[#0A0A0F]/80 dark:via-[#0A0A0F]/20 dark:to-[#0A0A0F]/70" />
        </div>

        {/* Scrollable Content Shell */}
        <div className="relative z-10 max-h-[92vh] overflow-y-auto">
          {/* Top Action Controls */}
          <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-zinc-200/70 bg-white/75 px-4 py-3 backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#0A0A0F]/70 sm:px-7">
            <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span className="tabular-nums shrink-0 font-semibold">#{String(game.id).padStart(4, '0')}</span>
              {details.verifiedOnline && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Online Verified
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => onEditGame(game, details)}
                    title="Edit game"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white/70 px-2.5 text-xs font-semibold text-zinc-700 transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200 dark:hover:border-orange-500 dark:hover:text-orange-400"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Edit</span>
                  </button>
                  {confirmDelete ? (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleConfirmDelete}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
                    >
                      {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      <span>Confirm</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      title="Delete game"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500 hover:text-white dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => onNavigateAdjacent(-1)}
                aria-label="Previous game"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-300 dark:hover:border-orange-500 dark:hover:text-orange-400"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateAdjacent(1)}
                aria-label="Next game"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-300 dark:hover:border-orange-500 dark:hover:text-orange-400"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close modal"
                className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700 transition-colors hover:bg-orange-500 hover:text-white dark:bg-white/[0.08] dark:text-zinc-200 dark:hover:bg-orange-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Main Content */}
          <div
            key={game.id}
            className="modal-content-swap grid grid-cols-1 gap-7 p-4 sm:p-7 md:grid-cols-[248px_1fr] md:gap-9"
          >
            {/* Poster Column */}
            <div className="mx-auto w-full max-w-[248px] md:mx-0">
              <div className="relative">
                {/* Ambient Cover-Matched Back Glow */}
                {!imgFailed && game.imageUrl && (
                  <img
                    src={game.imageUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute -inset-3 -z-10 h-[calc(100%+24px)] w-[calc(100%+24px)] rounded-3xl object-cover opacity-35 blur-2xl dark:opacity-55"
                  />
                )}
                <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/40 bg-zinc-900 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.85)] ring-1 ring-black/10 dark:border-white/15 dark:ring-white/10">
                  {!imgFailed && game.imageUrl ? (
                    <img
                      src={game.imageUrl}
                      alt={game.title}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${getFallbackGradient(game.id)} p-5 text-center`}
                    >
                      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-orange-400">
                        <Gamepad2 className="h-7 w-7" />
                      </div>
                      <p className="font-display text-base font-bold text-white">{game.title}</p>
                    </div>
                  )}
                  <div
                    className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => onToggleSave(game.id)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-all active:scale-[0.97] whitespace-nowrap ${
                    isSaved
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_8px_22px_-6px_rgba(var(--gv-accent-rgb),0.7)] hover:brightness-110'
                      : 'border border-zinc-300/90 bg-white/80 text-zinc-800 hover:border-orange-500 hover:text-orange-600 dark:border-white/12 dark:bg-white/[0.06] dark:text-zinc-100 dark:hover:border-orange-400/70 dark:hover:bg-white/[0.1]'
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                  <span>{isSaved ? 'Saved' : 'Save Game'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText(game.title, 'title')}
                  title="Copy game title"
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-zinc-300/90 bg-white/80 text-zinc-700 transition-all hover:border-orange-500 hover:text-orange-500 active:scale-[0.96] dark:border-white/12 dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:border-orange-400/70 dark:hover:text-orange-400"
                >
                  {copiedTitle ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const slug = game.title
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, '')
                      .slice(0, 72);
                    const path = slug ? `/game/${game.id}-${slug}` : `/game/${game.id}`;
                    copyText(buildReferralUrl(path, referralCode), 'share');
                  }}
                  title={referralCode ? 'Copy your referral link for this game' : 'Copy share link'}
                  aria-label="Copy referral share link"
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-zinc-300/90 bg-white/80 text-zinc-700 transition-all hover:border-sky-500 hover:text-sky-500 active:scale-[0.96] dark:border-white/12 dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:border-sky-400/70 dark:hover:text-sky-400"
                >
                  {copiedShare ? <Check className="h-4 w-4 text-emerald-500" /> : <Share2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Info, Mirrors, Description & System Specs Column */}
            <div className="flex min-w-0 flex-col">
              <h2
                id="game-modal-title"
                style={{ textWrap: 'balance' }}
                className="font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-zinc-900 dark:text-white sm:text-4xl"
              >
                {game.title}
              </h2>

              {/* Clean Unboxed Metadata Row */}
              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-zinc-600 dark:text-zinc-300/90 sm:text-sm">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${getSizeBadgeClass(
                    game.sizeMB,
                    game.size
                  )}`}
                >
                  <Download className="h-3.5 w-3.5" />
                  {game.size || 'Size unlisted'}
                </span>
                {game.build && (
                  <>
                    <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">·</span>
                    <span className="tabular-nums">Build {game.build}</span>
                  </>
                )}
                {details.releaseYear && (
                  <>
                    <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">·</span>
                    <span className="tabular-nums">{details.releaseYear}</span>
                  </>
                )}
                {details.genre && (
                  <>
                    <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">·</span>
                    <span>{details.genre}</span>
                  </>
                )}
              </div>

              {/* Gaming Download Launch Hub (or Premium Payment Checkout when locked) */}
              <div className="mt-7">
                {isLocked ? (
                  <PremiumCheckoutPanel
                    game={game}
                    user={user}
                    userDisplayName={resolveEffectiveName(user, userProfile)}
                    userAvatar={resolveEffectiveAvatar(user, userProfile)}
                    paymentMethods={paymentMethods}
                    existingRequests={userPayRequests}
                    onRequireAuth={onRequireAuth}
                    onSubmitted={(created) => setUserPayRequests((prev) => [created, ...prev])}
                    onToast={onToast}
                  />
                ) : (
                  <>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-4 w-1 rounded-full bg-gradient-to-b from-orange-400 to-amber-500 shadow-[0_0_10px_rgba(var(--gv-accent-rgb),0.8)]" aria-hidden="true" />
                    <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white">
                      {game.isPremium ? 'Unlocked Download Links' : 'Download Links'}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider tabular-nums text-emerald-600 dark:text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                    {loadingLinks ? 'Loading...' : `${effectiveLinks.length} ${effectiveLinks.length === 1 ? 'Server Ready' : 'Servers Ready'}`}
                  </span>
                </div>

                {loadingLinks ? (
                  <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-6 text-xs text-zinc-400">
                    <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                    <span>Unlocking your protected download servers...</span>
                  </div>
                ) : (
                <div className="space-y-2.5">
                  {effectiveLinks.map((mirror, idx) => {
                    const isCopied = copiedUrl === `${idx}`;
                    const isPrimary = idx === 0;
                    const isTorrent = /torrent|magnet/i.test(`${mirror.label} ${mirror.url}`);
                    const host = getMirrorHost(mirror.url);

                    return (
                      <div
                        key={`${mirror.url}-${idx}`}
                        style={{ animationDelay: `${idx * 55}ms` }}
                        className={`mirror-row-in group/mirror relative overflow-hidden rounded-2xl border p-3.5 transition-all duration-200 sm:p-4 ${
                          isPrimary
                            ? 'border-orange-500/45 bg-gradient-to-r from-[#141016] via-[#121218] to-[#0E0E14] text-white shadow-[0_18px_44px_-16px_rgba(var(--gv-accent-rgb),0.6)] hover:border-orange-400/80 dark:border-orange-500/45'
                            : 'border-zinc-200/90 bg-zinc-50/90 hover:border-orange-500/45 dark:border-white/[0.08] dark:bg-[#111118]/90 dark:hover:border-orange-500/40 dark:hover:bg-[#15151E]'
                        }`}
                      >
                        {/* Subtle tactical grid & top energy hairline on the flagship primary mirror */}
                        {isPrimary && (
                          <>
                            <span
                              className="gaming-bg-grid pointer-events-none absolute inset-0 opacity-30"
                              aria-hidden="true"
                            />
                            <span
                              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-orange-500 via-amber-400 to-transparent"
                              aria-hidden="true"
                            />
                            <span
                              className="pointer-events-none absolute -left-10 -top-10 h-32 w-32 rounded-full bg-orange-500/25 blur-2xl"
                              aria-hidden="true"
                            />
                          </>
                        )}

                        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 flex-1 items-center gap-3.5">
                            <div
                              className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl transition-transform duration-200 group-hover/mirror:scale-105 ${
                                isPrimary
                                  ? 'border border-orange-400/50 bg-zinc-950/90 text-orange-400 shadow-[0_0_24px_-6px_rgba(var(--gv-accent-rgb),0.85)]'
                                  : isTorrent
                                  ? 'border border-orange-500/30 bg-orange-500/15 text-orange-600 dark:text-orange-300'
                                  : 'border border-zinc-300/80 bg-white text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200'
                              }`}
                            >
                              <MirrorHostIcon host={host} isPrimary={isPrimary} isTorrent={isTorrent} />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`font-display text-[15px] font-extrabold tracking-tight ${
                                    isPrimary ? 'text-white' : 'text-zinc-900 dark:text-white'
                                  }`}
                                >
                                  {mirror.label}
                                </span>
                                {isPrimary && (
                                  <span className="inline-flex items-center gap-1 rounded bg-orange-500/30 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white ring-1 ring-orange-400/60">
                                    <Zap className="h-2.5 w-2.5 fill-current" />
                                    Fastest
                                  </span>
                                )}
                                {!isPrimary && isTorrent && (
                                  <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-300">
                                    P2P
                                  </span>
                                )}
                              </div>
                              <div
                                className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium ${
                                  isPrimary ? 'text-zinc-300/85' : 'text-zinc-500 dark:text-zinc-400'
                                }`}
                              >
                                <span className="truncate">{host}</span>
                                {isPrimary && game.size && (
                                  <>
                                    <span className="text-white/25" aria-hidden="true">·</span>
                                    <span
                                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${getSizeBadgeClass(
                                        game.sizeMB,
                                        game.size
                                      )}`}
                                    >
                                      {game.size}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => copyText(mirror.url, `${idx}`)}
                              title="Copy download link"
                              aria-label="Copy download link"
                              className={`gaming-cta-clip-sm inline-flex h-10 w-10 items-center justify-center transition-all active:scale-95 ${
                                isPrimary
                                  ? 'bg-white/[0.1] text-zinc-200 ring-1 ring-inset ring-white/15 hover:bg-white/[0.18] hover:text-white'
                                  : 'bg-zinc-200/75 text-zinc-700 hover:bg-orange-500/15 hover:text-orange-600 dark:bg-white/[0.06] dark:text-zinc-200 dark:ring-1 dark:ring-inset dark:ring-white/10 dark:hover:bg-white/[0.12] dark:hover:text-white'
                              }`}
                            >
                              {isCopied ? (
                                <Check className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Link2 className="h-4 w-4" />
                              )}
                            </button>

                            <a
                              href={mirror.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                recordGameDownload(game.id, user?.uid)
                                  .then((res) => {
                                    if (res.counted) {
                                      const next = Math.max(downloadsRef.current ?? 0, initialDownloads) + 1;
                                      downloadsRef.current = next;
                                      setDownloadsOverride(next);
                                    }
                                  })
                                  .catch(() => {
                                    // Do not block the download link
                                  });
                              }}
                              className={`group/dl gaming-cta-clip-sm relative inline-flex h-10 flex-1 items-center justify-center gap-2 overflow-hidden px-5 text-xs font-extrabold uppercase tracking-wider text-white transition-[transform,box-shadow,filter] duration-300 ease-out active:scale-[0.97] whitespace-nowrap sm:flex-none ${
                                isPrimary
                                  ? 'h-11 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 px-6 shadow-[0_12px_30px_-6px_rgba(var(--gv-accent-rgb),0.85),inset_0_1px_0_rgba(255,255,255,0.45)] hover:-translate-y-0.5 hover:brightness-110 hover:shadow-[0_16px_38px_-6px_rgba(var(--gv-accent-rgb),0.95)]'
                                  : 'bg-zinc-900 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.5)] hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-6px_rgba(var(--gv-accent-rgb),0.75)] dark:bg-white/[0.1] dark:ring-1 dark:ring-inset dark:ring-white/15'
                              }`}
                            >
                              {!isPrimary && (
                                <span
                                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 opacity-0 transition-opacity duration-300 ease-out group-hover/dl:opacity-100"
                                  aria-hidden="true"
                                />
                              )}
                              <span
                                className="energy-bar pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                                aria-hidden="true"
                              />
                              <Download className="relative z-10 h-4 w-4 transition-transform duration-300 ease-out group-hover/dl:translate-y-0.5" />
                              <span className="font-display relative z-10">
                                {isPrimary ? 'Download Now' : 'Download'}
                              </span>
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
                  </>
                )}
              </div>

              {/* About This Game */}
              <div className="mt-7 border-t border-zinc-200/80 pt-6 dark:border-white/[0.08]">
                <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                  About This Game
                </h3>
                <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-zinc-700 dark:text-zinc-300/95">
                  {details.description}
                </p>

                {/* Clean Hairline Metadata Grid */}
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-zinc-200/75 py-4 text-xs dark:border-white/[0.08] sm:grid-cols-4">
                  <MetaItem label="Genre" value={details.genre} />
                  <MetaItem label="Developer" value={details.developer} />
                  <MetaItem label="Mode" value={details.mode} />
                  <MetaItem label="Release" value={details.releaseYear || 'PC Edition'} />
                </dl>

                {/* Highlights */}
                {details.highlights.length > 0 && (
                  <div className="mt-5">
                    <h4 className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                      Key Highlights
                    </h4>
                    <ul className="mt-2.5 grid grid-cols-1 gap-2.5 text-[13px] leading-snug text-zinc-700 dark:text-zinc-300 sm:grid-cols-2">
                      {details.highlights.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 rounded-xl bg-zinc-100/70 px-3.5 py-2.5 dark:bg-white/[0.03]"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* System Requirements */}
              <div className="mt-7 border-t border-zinc-200/80 pt-6 dark:border-white/[0.08]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                    PC System Requirements
                  </h3>
                </div>
                <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <SpecsCard
                    title="Minimum"
                    icon={<Monitor className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />}
                    specs={details.minSpecs}
                  />
                  <SpecsCard
                    title="Recommended"
                    icon={<Cpu className="h-3.5 w-3.5 text-orange-500" />}
                    specs={details.recSpecs}
                    accent
                  />
                </div>
              </div>

              {/* Online Citation Sources */}
              {details.sources && details.sources.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold">Sources:</span>
                  {details.sources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-orange-500 transition-colors"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span className="max-w-[180px] truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              )}

              {/* Community Engagement: Downloads, Likes, Ratings, Reports & Comments */}
              <GameCommunityPanel
                game={game}
                user={user}
                userProfile={userProfile}
                isAdmin={isAdmin}
                statsOverride={
                  typeof downloadsOverride === 'number' ? { downloads: downloadsOverride } : undefined
                }
                t={t}
                onRequireAuth={onRequireAuth}
                onStatsLoaded={(gid, s) => {
                  const prev = downloadsRef.current;
                  const next = typeof prev === 'number' ? Math.max(prev, s.downloads) : s.downloads;
                  downloadsRef.current = next;
                  setDownloadsOverride(next);
                  onStatsUpdated?.(gid, next !== s.downloads ? { ...s, downloads: next } : s);
                }}
                onToast={(msg) => onToast(msg, 'ok')}
              />
            </div>
          </div>

          {/* Complete Same-Series Installments Row (Serial Order #1, #2, #3...) */}
          {seriesMatch && seriesGames.length >= 2 && (
            <div className="border-t border-zinc-200/90 bg-zinc-50/70 px-4 py-5 dark:border-white/[0.08] dark:bg-white/[0.02] sm:px-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-500">
                    <Layers className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display truncate text-base font-extrabold text-zinc-900 dark:text-white">
                      {seriesMatch.collection.name} Series
                    </h3>
                    <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Part #{seriesMatch.index + 1} of {seriesGames.length} · Ordered by series
                      {seriesMatch.collection.totalSizeGB > 0
                        ? ` · ${seriesMatch.collection.totalSizeGB} GB total`
                        : ''}
                    </p>
                  </div>
                </div>
                {onOpenCollection && (
                  <button
                    type="button"
                    onClick={() => onOpenCollection(seriesMatch.collection)}
                    className="inline-flex items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-500/10 px-3 py-1.5 text-xs font-bold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white dark:text-orange-300"
                  >
                    <span>View All ({seriesGames.length})</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
                {seriesGames.map((rel, idx) => {
                  const isCurrent = rel.id === game.id;
                  return (
                    <RelatedThumb
                      key={rel.id}
                      game={rel}
                      serial={`#${idx + 1}`}
                      isCurrent={isCurrent}
                      onClick={() => {
                        if (!isCurrent) onSelectGame(rel);
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Related Games Row (Standalone games without a detected series) */}
          {!seriesMatch && related.length > 0 && (
            <div className="border-t border-zinc-200 px-4 py-5 dark:border-white/[0.08] sm:px-6">
              <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                More Like This
              </h3>
              <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
                {related.map((rel) => (
                  <RelatedThumb key={rel.id} game={rel} onClick={() => onSelectGame(rel)} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        {label}
      </dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        {value}
      </dd>
    </div>
  );
}

function SpecsCard({
  title,
  icon,
  specs,
  accent = false,
}: {
  title: string;
  icon: React.ReactNode;
  specs: SystemSpecs;
  accent?: boolean;
}) {
  const rows: { label: string; value: string }[] = [
    { label: 'OS', value: specs.os },
    { label: 'Processor', value: specs.processor },
    { label: 'Memory', value: specs.memory },
    { label: 'Graphics', value: specs.graphics },
    { label: 'DirectX', value: specs.directx },
    { label: 'Storage', value: specs.storage },
  ];

  return (
    <div
      className={`rounded-xl border p-3.5 ${
        accent
          ? 'border-orange-500/25 bg-orange-500/[0.04] dark:border-orange-500/25 dark:bg-[#171312]/70'
          : 'border-zinc-200/80 bg-zinc-50/75 dark:border-white/[0.07] dark:bg-[#14141B]/80'
      }`}
    >
      <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-white">
        {icon}
        <span>{title}</span>
      </div>
      <dl className="space-y-1.5 text-xs">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[72px_1fr] gap-2">
            <dt className="font-medium text-zinc-500 dark:text-zinc-400">{r.label}</dt>
            <dd className="text-zinc-800 dark:text-zinc-200">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function RelatedThumb({
  game,
  onClick,
  serial,
  isCurrent = false,
}: {
  game: Game;
  onClick: () => void;
  serial?: string;
  isCurrent?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isCurrent}
      className={`group relative aspect-[3/4] overflow-hidden rounded-xl border text-left transition-all ${
        isCurrent
          ? 'cursor-default border-orange-500 bg-zinc-900 ring-2 ring-orange-500/60 shadow-[0_10px_24px_-8px_rgba(var(--gv-accent-rgb),0.7)]'
          : 'border-zinc-200 bg-zinc-900 hover:-translate-y-0.5 hover:border-orange-500 dark:border-white/[0.08]'
      }`}
    >
      {!failed && game.imageUrl ? (
        <img
          src={game.imageUrl}
          alt={game.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-transform duration-200 ${
            isCurrent ? 'scale-[1.03]' : 'group-hover:scale-105'
          }`}
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getFallbackGradient(game.id)} p-2 text-center`}
        >
          <span className="line-clamp-3 text-[10px] font-bold text-zinc-200">{game.title}</span>
        </div>
      )}

      {serial && (
        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
          <span
            className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold leading-none tabular-nums shadow ${
              isCurrent
                ? 'bg-orange-500 text-white'
                : 'border border-white/20 bg-black/75 text-white backdrop-blur-sm'
            }`}
          >
            {serial}
          </span>
          {isCurrent && (
            <span className="rounded bg-white/90 px-1.5 py-0.5 text-[8px] font-extrabold uppercase leading-none text-zinc-950 shadow">
              Now
            </span>
          )}
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent p-2 pt-8">
        {game.size && (
          <p className="text-[9px] font-semibold leading-none text-orange-300 tabular-nums mb-0.5">
            {game.size}
          </p>
        )}
        <p className="line-clamp-2 text-[10px] font-bold leading-tight text-white">
          {game.title}
        </p>
      </div>
    </button>
  );
}
