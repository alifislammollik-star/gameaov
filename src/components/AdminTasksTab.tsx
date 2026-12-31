import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cpu,
  ExternalLink,
  Gauge,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageSquare,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Game } from '../types/game';
import {
  deleteAdminTask,
  formatSmallUsd,
  resolveAdminTask,
  type AdminTask,
  type AdminTaskStatus,
  type AdminTaskType,
} from '../lib/team';

interface AdminTasksTabProps {
  tasks: AdminTask[];
  allGames: Game[];
  isOwner: boolean;
  adminEmail: string;
  taskReward?: number;
  onOpenGame: (game: Game) => void;
  onToast?: (msg: string, kind?: 'ok' | 'err') => void;
}

function formatRelativeTime(iso: string): string {
  if (!iso) return 'Just now';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function getTaskIcon(type: AdminTaskType) {
  switch (type) {
    case 'mirror_check':
      return Link2;
    case 'speed_review':
      return Gauge;
    case 'cover_audit':
      return ImageIcon;
    case 'specs_check':
      return Cpu;
    case 'pricing_review':
      return Tag;
    case 'feedback_check':
      return MessageSquare;
    default:
      return ClipboardCheck;
  }
}

export function AdminTasksTab({
  tasks,
  allGames,
  isOwner,
  adminEmail,
  taskReward = 0,
  onOpenGame,
  onToast,
}: AdminTasksTabProps) {
  const [filter, setFilter] = useState<AdminTaskStatus | 'all'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleTasks = useMemo(() => {
    const cleanEmail = adminEmail.trim().toLowerCase();
    return tasks.filter(
      (t) =>
        isOwner || t.targetEmail === 'all' || (cleanEmail && t.targetEmail === cleanEmail)
    );
  }, [tasks, isOwner, adminEmail]);

  const counts = useMemo(() => {
    let pending = 0;
    let accepted = 0;
    let dismissed = 0;
    for (const t of visibleTasks) {
      if (t.status === 'pending') pending++;
      else if (t.status === 'accepted') accepted++;
      else dismissed++;
    }
    return { pending, accepted, dismissed, all: visibleTasks.length };
  }, [visibleTasks]);

  const filtered = useMemo(() => {
    if (filter === 'all') return visibleTasks;
    return visibleTasks.filter((t) => t.status === filter);
  }, [visibleTasks, filter]);

  const handleAction = async (task: AdminTask, status: 'accepted' | 'dismissed') => {
    setBusyId(task.id);
    try {
      await resolveAdminTask(task.id, status, adminEmail);
      const earnedNote =
        status === 'accepted' && !isOwner && taskReward > 0
          ? ` (+${formatSmallUsd(taskReward)} added to balance)`
          : '';
      onToast?.(
        status === 'accepted'
          ? `Completed "${task.title}"${earnedNote}`
          : `Dismissed task: "${task.title}"`,
        'ok'
      );
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Could not update task.',
        'err'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (task: AdminTask) => {
    if (!isOwner) return;
    setBusyId(task.id);
    try {
      await deleteAdminTask(task.id);
      onToast?.('Task removed.', 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not delete task.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
            Admin Tasks & Approvals
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Review assigned catalogue checks and accept each task once verified.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-100/80 p-1 dark:border-white/10 dark:bg-white/[0.04]">
          {(
            [
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'accepted', label: `Accepted (${counts.accepted})` },
              { id: 'dismissed', label: `Dismissed (${counts.dismissed})` },
              { id: 'all', label: `All (${counts.all})` },
            ] as { id: AdminTaskStatus | 'all'; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                filter === item.id
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Task List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 px-6 py-12 text-center dark:border-white/12 dark:bg-white/[0.02]">
          <ClipboardCheck className="mx-auto h-8 w-8 text-zinc-400 dark:text-zinc-500" />
          <p className="mt-2.5 text-sm font-bold text-zinc-800 dark:text-zinc-200">
            {filter === 'pending' ? 'All caught up!' : 'No tasks in this view'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {filter === 'pending'
              ? 'New review tasks and checks will show up right here.'
              : 'Try switching filters to view other items.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((task) => {
            const Icon = getTaskIcon(task.type);
            const matchedGame =
              typeof task.gameId === 'number'
                ? allGames.find((g) => g.id === task.gameId)
                : undefined;
            const isBusy = busyId === task.id;

            return (
              <div
                key={task.id}
                className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-sm transition-colors dark:border-white/10 dark:bg-[#111118]"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        task.priority === 'high'
                          ? 'bg-red-500/15 text-red-500'
                          : task.priority === 'low'
                          ? 'bg-sky-500/15 text-sky-500'
                          : 'bg-orange-500/15 text-orange-500'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`font-extrabold uppercase tracking-wider ${
                            task.priority === 'high'
                              ? 'text-red-500'
                              : task.priority === 'low'
                              ? 'text-sky-500'
                              : 'text-orange-500'
                          }`}
                        >
                          {task.priority}
                        </span>
                        <span className="text-zinc-300 dark:text-white/20">·</span>
                        <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                          <Clock className="h-3 w-3" />
                          {formatRelativeTime(task.createdAt)}
                        </span>
                        {isOwner && (
                          <>
                            <span className="text-zinc-300 dark:text-white/20">·</span>
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {task.targetEmail === 'all' ? 'All admins' : task.targetEmail}
                            </span>
                            {task.source === 'auto' && (
                              <>
                                <span className="text-zinc-300 dark:text-white/20">·</span>
                                <span className="font-semibold text-violet-500 dark:text-violet-400">
                                  Auto
                                </span>
                              </>
                            )}
                          </>
                        )}
                        {!isOwner && task.status === 'pending' && taskReward > 0 && (
                          <>
                            <span className="text-zinc-300 dark:text-white/20">·</span>
                            <span className="font-mono font-extrabold text-emerald-600 tabular-nums dark:text-emerald-400">
                              +{formatSmallUsd(taskReward)}
                            </span>
                          </>
                        )}
                      </div>

                      <h4 className="mt-1 text-sm font-extrabold text-zinc-900 dark:text-white">
                        {task.title}
                      </h4>
                      {task.description && (
                        <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                        {matchedGame && (
                          <button
                            type="button"
                            onClick={() => onOpenGame(matchedGame)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-700 transition-colors hover:border-orange-500/60 hover:text-orange-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:text-orange-400"
                          >
                            <span>Open {matchedGame.title}</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}

                        {task.status !== 'pending' && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                              task.status === 'accepted'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {task.status === 'accepted' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {task.status === 'accepted' ? 'Accepted' : 'Dismissed'}
                              {task.handledBy ? ` by ${task.handledBy}` : ''}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                    {task.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(task, 'accepted')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(task, 'dismissed')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-zinc-700 transition-colors hover:border-red-500/60 hover:text-red-600 disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:text-red-400"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Skip</span>
                        </button>
                      </div>
                    )}

                    {isOwner && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(task)}
                        title="Delete task"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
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
  );
}
