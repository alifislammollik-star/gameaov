import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CornerDownRight,
  Download,
  Flag,
  Heart,
  Loader2,
  MessageSquare,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Game } from '../types/game';
import {
  deleteGameComment,
  loadGameComments,
  loadGameStats,
  postGameComment,
  resolveEffectiveAvatar,
  resolveEffectiveName,
  submitGameRating,
  submitGameReport,
  toggleCommentLike,
  toggleGameLike,
  type GameComment,
  type GameStats,
  type UserProfile,
} from '../lib/community';
import { sanitizeProfanity } from '../utils/profanity';
import type { TranslationStrings } from '../utils/i18n';

interface GameCommunityPanelProps {
  game: Game;
  user: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  statsOverride?: Partial<GameStats>;
  t: TranslationStrings;
  onRequireAuth: () => void;
  onStatsLoaded?: (gameId: number, stats: GameStats) => void;
  onToast: (msg: string) => void;
}

const REPORT_REASONS = [
  'Broken download link',
  'DMCA / Copyright claim',
  'Wrong game info or image',
  'Corrupted or unsafe file',
  'Other issue',
];

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function GameCommunityPanel({
  game,
  user,
  userProfile,
  isAdmin,
  statsOverride,
  t,
  onRequireAuth,
  onStatsLoaded,
  onToast,
}: GameCommunityPanelProps) {
  const [stats, setStats] = useState<GameStats>({
    downloads: 0,
    likesCount: 0,
    ratingSum: 0,
    ratingCount: 0,
    userLiked: false,
    userRating: 0,
  });
  const statsRef = useRef<GameStats>(stats);
  statsRef.current = stats;
  const onStatsLoadedRef = useRef(onStatsLoaded);
  onStatsLoadedRef.current = onStatsLoaded;
  const [hoverStar, setHoverStar] = useState(0);
  const [liking, setLiking] = useState(false);

  const [comments, setComments] = useState<GameComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [posting, setPosting] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [postingReply, setPostingReply] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [commentFlash, setCommentFlash] = useState(false);
  const [replyFlash, setReplyFlash] = useState(false);
  const [reportFlash, setReportFlash] = useState(false);

  const triggerFlash = (
    setter: (v: boolean) => void,
    errorSetter: (msg: string | null) => void,
    removedCount: number,
    removedEmoji = false,
    removedProfanity = true
  ) => {
    setter(true);
    if (removedEmoji && removedProfanity) {
      errorSetter('Restricted language and obscene emojis removed automatically.');
    } else if (removedEmoji) {
      errorSetter('Obscene or inappropriate emoji removed automatically.');
    } else {
      errorSetter(
        removedCount > 1
          ? `${removedCount} restricted words removed automatically.`
          : 'Restricted word removed automatically.'
      );
    }
    window.setTimeout(() => setter(false), 900);
    window.setTimeout(() => errorSetter(null), 2600);
  };

  useEffect(() => {
    let active = true;
    const emptyStats: GameStats = {
      downloads: 0,
      likesCount: 0,
      ratingSum: 0,
      ratingCount: 0,
      userLiked: false,
      userRating: 0,
    };
    statsRef.current = emptyStats;
    setStats(emptyStats);
    setLoadingComments(true);
    setCommentError(null);
    setReplyError(null);
    setReplyingToId(null);
    setReportOpen(false);
    setReportError(null);

    Promise.all([
      loadGameStats(game.id, user?.uid).catch(() => null),
      loadGameComments(game.id).catch(() => []),
    ]).then(([s, list]) => {
      if (!active) return;
      if (s) {
        statsRef.current = s;
        setStats(s);
        onStatsLoadedRef.current?.(game.id, s);
      }
      setComments(list);
      setLoadingComments(false);
    });

    return () => {
      active = false;
    };
  }, [game.id, user?.uid]);

  useEffect(() => {
    if (typeof statsOverride?.downloads !== 'number') return;
    if (statsRef.current.downloads === statsOverride.downloads) return;
    const updated: GameStats = { ...statsRef.current, ...statsOverride };
    statsRef.current = updated;
    setStats(updated);
    onStatsLoadedRef.current?.(game.id, updated);
  }, [game.id, statsOverride?.downloads]);

  const avgRating = stats.ratingCount > 0 ? stats.ratingSum / stats.ratingCount : 0;

  const { topLevel, repliesByParent } = useMemo(() => {
    const roots: GameComment[] = [];
    const map = new Map<string, GameComment[]>();
    for (const c of comments) {
      if (!c.parentId) {
        roots.push(c);
      } else {
        const list = map.get(c.parentId) ?? [];
        list.push(c);
        map.set(c.parentId, list);
      }
    }
    return { topLevel: roots.reverse(), repliesByParent: map };
  }, [comments]);

  const handleToggleLike = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (liking) return;
    setLiking(true);
    const current = statsRef.current;
    const prev = current.userLiked;
    const nextLiked = !prev;
    const nextLikesCount = Math.max(0, current.likesCount + (prev ? -1 : 1));
    const updated: GameStats = {
      ...current,
      userLiked: nextLiked,
      likesCount: nextLikesCount,
    };
    statsRef.current = updated;
    setStats(updated);
    onStatsLoadedRef.current?.(game.id, updated);
    try {
      await toggleGameLike(game.id, user.uid, prev);
    } catch {
      const latest = statsRef.current;
      const reverted: GameStats = {
        ...latest,
        userLiked: prev,
        likesCount: Math.max(0, latest.likesCount + (prev ? 1 : -1)),
      };
      statsRef.current = reverted;
      setStats(reverted);
      onStatsLoadedRef.current?.(game.id, reverted);
      onToast('Could not update like. Check Firestore rules.');
    } finally {
      setLiking(false);
    }
  };

  const handleRate = async (value: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const current = statsRef.current;
    const prev = current.userRating;
    const isFirst = prev < 1;
    const updated: GameStats = {
      ...current,
      userRating: value,
      ratingSum: current.ratingSum + (isFirst ? value : value - prev),
      ratingCount: current.ratingCount + (isFirst ? 1 : 0),
    };
    statsRef.current = updated;
    setStats(updated);
    onStatsLoadedRef.current?.(game.id, updated);
    try {
      await submitGameRating(game.id, user.uid, value, prev);
      onToast(`Rated ${value} / 5 stars.`);
    } catch {
      const latest = statsRef.current;
      const reverted: GameStats = {
        ...latest,
        userRating: prev,
        ratingSum: latest.ratingSum - (isFirst ? value : value - prev),
        ratingCount: Math.max(0, latest.ratingCount - (isFirst ? 1 : 0)),
      };
      statsRef.current = reverted;
      setStats(reverted);
      onStatsLoadedRef.current?.(game.id, reverted);
      onToast('Could not save rating. Check Firestore rules.');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const result = sanitizeProfanity(commentText);
    const clean = result.text.trim();
    if (result.removedCount > 0) {
      setCommentText(result.text);
      triggerFlash(setCommentFlash, setCommentError, result.removedCount, result.removedEmoji, result.removedProfanity);
    }
    if (!clean) return;
    setPosting(true);
    if (result.removedCount === 0) setCommentError(null);
    try {
      const created = await postGameComment({
        gameId: game.id,
        parentId: null,
        uid: user.uid,
        authorName: resolveEffectiveName(user, userProfile),
        authorPhoto: resolveEffectiveAvatar(user, userProfile),
        text: clean,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
    } catch {
      setCommentError('Failed to post comment. Please try again.');
    } finally {
      setPosting(false);
    }
  };

  const handlePostReply = async (parentId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const result = sanitizeProfanity(replyText);
    const clean = result.text.trim();
    if (result.removedCount > 0) {
      setReplyText(result.text);
      triggerFlash(setReplyFlash, setReplyError, result.removedCount, result.removedEmoji, result.removedProfanity);
    }
    if (!clean) return;
    setPostingReply(true);
    if (result.removedCount === 0) setReplyError(null);
    try {
      const created = await postGameComment({
        gameId: game.id,
        parentId,
        uid: user.uid,
        authorName: resolveEffectiveName(user, userProfile),
        authorPhoto: resolveEffectiveAvatar(user, userProfile),
        text: clean,
      });
      setComments((prev) => [...prev, created]);
      setReplyText('');
      setReplyingToId(null);
    } catch {
      setReplyError('Failed to post reply.');
    } finally {
      setPostingReply(false);
    }
  };

  const handleToggleCommentLike = async (comment: GameComment) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const liked = comment.likedBy.includes(user.uid);
    setComments((prev) =>
      prev.map((c) => {
        if (c.id !== comment.id) return c;
        const nextLikedBy = liked
          ? c.likedBy.filter((u) => u !== user.uid)
          : [...c.likedBy, user.uid];
        return {
          ...c,
          likedBy: nextLikedBy,
          likesCount: Math.max(0, c.likesCount + (liked ? -1 : 1)),
        };
      })
    );
    try {
      await toggleCommentLike(comment.id, user.uid, liked);
    } catch {
      // Revert silently if offline
      setComments((prev) =>
        prev.map((c) => (c.id === comment.id ? comment : c))
      );
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteGameComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parentId !== commentId));
    } catch {
      onToast('Could not delete comment.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = sanitizeProfanity(reportNote);
    const noteClean = result.text.trim();
    if (result.removedCount > 0) {
      setReportNote(result.text);
      triggerFlash(setReportFlash, setReportError, result.removedCount, result.removedEmoji, result.removedProfanity);
    }
    setReporting(true);
    if (result.removedCount === 0) setReportError(null);
    try {
      await submitGameReport({
        gameId: game.id,
        gameTitle: game.title,
        reason: reportReason,
        note: noteClean,
        reporterUid: user?.uid || 'guest',
        reporterEmail: user?.email || '',
        reporterName: user ? resolveEffectiveName(user, userProfile) : 'Visitor',
      });
      setReportNote('');
      setReportOpen(false);
      onToast('Report sent to the admin team. Thank you!');
    } catch {
      setReportError('Could not submit report right now.');
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="space-y-4 border-t border-zinc-200/80 pt-5 dark:border-white/[0.08]">
      {/* Engagement Stats Bar: Downloads, Likes, Star Rating, Report */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/90 p-3 dark:border-white/[0.08] dark:bg-[#13131A]">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          {/* Download count */}
          <div className="flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-200">
            <Download className="h-4 w-4 text-orange-500" />
            <span className="font-bold tabular-nums">{stats.downloads.toLocaleString()}</span>
            <span className="text-zinc-500 dark:text-zinc-400">{t.downloads}</span>
          </div>

          {/* Like button */}
          <button
            type="button"
            disabled={liking}
            onClick={handleToggleLike}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              stats.userLiked
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-500'
                : 'border-zinc-300 bg-white text-zinc-700 hover:border-rose-400 hover:text-rose-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${stats.userLiked ? 'fill-current' : ''}`} />
            <span className="tabular-nums">{stats.likesCount}</span>
          </button>

          {/* Interactive 5-Star Rating */}
          <div className="flex items-center gap-1.5">
            <div className="flex items-center" onMouseLeave={() => setHoverStar(0)}>
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = (hoverStar || stats.userRating) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverStar(star)}
                    onClick={() => handleRate(star)}
                    title={`Rate ${star} star${star > 1 ? 's' : ''}`}
                    aria-label={`Rate ${star} out of 5`}
                    className="p-0.5 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        filled
                          ? 'fill-yellow-400 text-yellow-400'
                          : 'text-zinc-400 dark:text-zinc-600'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-semibold tabular-nums text-zinc-700 dark:text-zinc-200">
              {stats.ratingCount > 0 ? avgRating.toFixed(1) : '—'}
              <span className="ml-1 font-normal text-zinc-500 dark:text-zinc-400">
                ({stats.ratingCount})
              </span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setReportOpen((v) => !v)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 text-xs font-semibold text-zinc-600 transition-colors hover:border-amber-500/60 hover:text-amber-600 dark:border-white/10 dark:text-zinc-300 dark:hover:text-amber-400"
        >
          <Flag className="h-3.5 w-3.5" />
          <span>{t.reportGame}</span>
        </button>
      </div>

      {/* Inline Report Form */}
      {reportOpen && (
        <form
          onSubmit={handleSubmitReport}
          className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/[0.06] p-3.5"
        >
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Report an issue with {game.title}</span>
            </p>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="text-zinc-500 hover:text-zinc-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white sm:w-56"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={600}
              value={reportNote}
              onChange={(e) => {
                const res = sanitizeProfanity(e.target.value);
                setReportNote(res.text);
                if (res.removedCount > 0) {
                  triggerFlash(setReportFlash, setReportError, res.removedCount, res.removedEmoji, res.removedProfanity);
                }
              }}
              placeholder="Optional details for admin..."
              className={`h-9 flex-1 rounded-lg border px-3 text-xs transition-all duration-200 focus:outline-none ${
                reportFlash
                  ? 'border-red-500 bg-red-500/10 text-red-600 ring-2 ring-red-500/35 dark:text-red-300'
                  : 'border-zinc-300 bg-white text-zinc-900 focus:border-orange-500 dark:border-white/10 dark:bg-[#17171F] dark:text-white'
              }`}
            />
            <button
              type="submit"
              disabled={reporting}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-xs font-bold text-white hover:bg-amber-400 disabled:opacity-50"
            >
              {reporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t.submitReport}</span>
            </button>
          </div>
          {reportError && <p className="text-[11px] font-medium text-red-500">{reportError}</p>}
        </form>
      )}

      {/* Comments & Replies */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-zinc-900 dark:text-white">
            <MessageSquare className="h-4 w-4 text-orange-500" />
            <span>{t.commentsTitle}</span>
            <span className="text-xs font-normal tabular-nums text-zinc-500">
              ({comments.length})
            </span>
          </h3>
        </div>

        {/* New Comment Box */}
        <form onSubmit={handlePostComment} className="space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={1000}
              value={commentText}
              onChange={(e) => {
                const res = sanitizeProfanity(e.target.value);
                setCommentText(res.text);
                if (res.removedCount > 0) {
                  triggerFlash(setCommentFlash, setCommentError, res.removedCount, res.removedEmoji, res.removedProfanity);
                }
              }}
              placeholder={user ? t.writeComment : t.signInToEngage}
              onFocus={() => {
                if (!user) onRequireAuth();
              }}
              className={`h-10 flex-1 rounded-xl border px-3.5 text-xs transition-all duration-200 focus:outline-none ${
                commentFlash
                  ? 'border-red-500 bg-red-500/10 text-red-600 ring-2 ring-red-500/40 dark:text-red-300'
                  : 'border-zinc-300 bg-white text-zinc-900 focus:border-orange-500 dark:border-white/10 dark:bg-[#14141B] dark:text-white'
              }`}
            />
            <button
              type="submit"
              disabled={posting || (Boolean(user) && !commentText.trim())}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-orange-500 px-4 text-xs font-bold text-white transition-colors hover:bg-orange-400 disabled:opacity-50"
            >
              {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>{t.postComment}</span>
            </button>
          </div>
          {commentError && (
            <p className="text-[11px] font-semibold text-red-500">{commentError}</p>
          )}
        </form>

        {/* Thread List */}
        {loadingComments ? (
          <div className="flex items-center justify-center py-6 text-xs text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading comments...
          </div>
        ) : topLevel.length === 0 ? (
          <p className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No comments yet. Be the first to share your thoughts!
          </p>
        ) : (
          <div className="space-y-3">
            {topLevel.map((comment) => {
              const replies = repliesByParent.get(comment.id) ?? [];
              const liked = user ? comment.likedBy.includes(user.uid) : false;
              const canDelete = Boolean(isAdmin || (user && user.uid === comment.uid));

              return (
                <div
                  key={comment.id}
                  className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-white/[0.07] dark:bg-[#13131A]"
                >
                  <div className="flex items-start gap-2.5">
                    {comment.authorPhoto ? (
                      <img
                        src={comment.authorPhoto}
                        alt={comment.authorName}
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-[11px] font-bold text-orange-500">
                        {(comment.authorName || 'P')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-bold text-zinc-900 dark:text-white">
                          {comment.authorName}
                        </span>
                        <span className="text-zinc-400">{formatRelativeTime(comment.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
                        {comment.text}
                      </p>

                      <div className="mt-2 flex items-center gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleToggleCommentLike(comment)}
                          className={`inline-flex items-center gap-1 font-semibold transition-colors ${
                            liked
                              ? 'text-rose-500'
                              : 'text-zinc-500 hover:text-rose-500 dark:text-zinc-400'
                          }`}
                        >
                          <Heart className={`h-3 w-3 ${liked ? 'fill-current' : ''}`} />
                          <span className="tabular-nums">{comment.likesCount}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!user) {
                              onRequireAuth();
                              return;
                            }
                            setReplyingToId(replyingToId === comment.id ? null : comment.id);
                            setReplyText('');
                            setReplyError(null);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-zinc-500 hover:text-orange-500 dark:text-zinc-400"
                        >
                          <CornerDownRight className="h-3 w-3" />
                          <span>{t.reply}</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(comment.id)}
                            className="inline-flex items-center gap-1 font-semibold text-zinc-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>

                      {/* Reply Composer */}
                      {replyingToId === comment.id && (
                        <div className="mt-2.5 space-y-1.5">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={1000}
                              value={replyText}
                              onChange={(e) => {
                                const res = sanitizeProfanity(e.target.value);
                                setReplyText(res.text);
                                if (res.removedCount > 0) {
                                  triggerFlash(setReplyFlash, setReplyError, res.removedCount, res.removedEmoji, res.removedProfanity);
                                }
                              }}
                              placeholder={`Reply to ${comment.authorName}...`}
                              className={`h-8 flex-1 rounded-lg border px-2.5 text-xs transition-all duration-200 focus:outline-none ${
                                replyFlash
                                  ? 'border-red-500 bg-red-500/10 text-red-600 ring-2 ring-red-500/35 dark:text-red-300'
                                  : 'border-zinc-300 bg-white text-zinc-900 focus:border-orange-500 dark:border-white/10 dark:bg-[#0D0D12] dark:text-white'
                              }`}
                            />
                            <button
                              type="button"
                              disabled={postingReply || !replyText.trim()}
                              onClick={() => handlePostReply(comment.id)}
                              className="h-8 rounded-lg bg-orange-500 px-3 text-[11px] font-bold text-white hover:bg-orange-400 disabled:opacity-50"
                            >
                              {t.postReply}
                            </button>
                          </div>
                          {replyError && (
                            <p className="text-[11px] font-medium text-red-500">{replyError}</p>
                          )}
                        </div>
                      )}

                      {/* Nested Replies */}
                      {replies.length > 0 && (
                        <div className="mt-3 space-y-2 border-l border-zinc-300/70 pl-3 dark:border-white/10">
                          {replies.map((reply) => {
                            const rLiked = user ? reply.likedBy.includes(user.uid) : false;
                            const rCanDelete = Boolean(isAdmin || (user && user.uid === reply.uid));
                            return (
                              <div key={reply.id} className="flex items-start gap-2">
                                {reply.authorPhoto ? (
                                  <img
                                    src={reply.authorPhoto}
                                    alt={reply.authorName}
                                    referrerPolicy="no-referrer"
                                    className="h-6 w-6 shrink-0 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-500/20 text-[10px] font-bold text-zinc-500">
                                    {(reply.authorName || 'P')[0].toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="font-bold text-zinc-900 dark:text-white">
                                      {reply.authorName}
                                    </span>
                                    <span className="text-zinc-400">
                                      {formatRelativeTime(reply.createdAt)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-zinc-700 dark:text-zinc-300">
                                    {reply.text}
                                  </p>
                                  <div className="mt-1 flex items-center gap-3 text-[10px]">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleCommentLike(reply)}
                                      className={`inline-flex items-center gap-1 font-semibold ${
                                        rLiked
                                          ? 'text-rose-500'
                                          : 'text-zinc-500 hover:text-rose-500 dark:text-zinc-400'
                                      }`}
                                    >
                                      <Heart className={`h-3 w-3 ${rLiked ? 'fill-current' : ''}`} />
                                      <span className="tabular-nums">{reply.likesCount}</span>
                                    </button>
                                    {rCanDelete && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteComment(reply.id)}
                                        className="font-semibold text-zinc-400 hover:text-red-500"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
