import { useState, type FormEvent } from 'react';
import {
  Bot,
  Crown,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Zap,
} from 'lucide-react';
import type { Game } from '../types/game';
import { OWNER_EMAIL } from '../lib/firebase';
import {
  addAdminMember,
  createCustomTask,
  generateTasksBatch,
  removeAdminMember,
  saveAutomationConfig,
  toggleAdminMember,
  type AdminMember,
  type AdminTaskPriority,
  type AutomationConfig,
} from '../lib/team';

interface AdminTeamTabProps {
  ownerEmail: string;
  members: AdminMember[];
  automationConfig: AutomationConfig;
  allGames: Game[];
  onAutomationSaved: (cfg: AutomationConfig) => void;
  onToast?: (msg: string, kind?: 'ok' | 'err') => void;
}

const INTERVAL_PRESETS = [
  { id: 'fast', label: 'Every 30–60 min', min: 30, max: 60 },
  { id: 'balanced', label: 'Every 1.5–3.5 hrs', min: 90, max: 210 },
  { id: 'calm', label: 'Every 4–8 hrs', min: 240, max: 480 },
  { id: 'daily', label: 'Every 8–16 hrs', min: 480, max: 960 },
];

export function AdminTeamTab({
  ownerEmail,
  members,
  automationConfig,
  allGames,
  onAutomationSaved,
  onToast,
}: AdminTeamTabProps) {
  // Add Admin form
  const [newEmail, setNewEmail] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [memberBusyEmail, setMemberBusyEmail] = useState<string | null>(null);

  // Automation draft state
  const [enabled, setEnabled] = useState(automationConfig.enabled);
  const [minMins, setMinMins] = useState(automationConfig.minIntervalMins);
  const [maxMins, setMaxMins] = useState(automationConfig.maxIntervalMins);
  const [maxPending, setMaxPending] = useState(automationConfig.maxPending);
  const [targetEmail, setTargetEmail] = useState(automationConfig.targetEmail || 'all');
  const [savingAuto, setSavingAuto] = useState(false);
  const [sendingDemo, setSendingDemo] = useState(false);

  // Custom Manual Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<AdminTaskPriority>('normal');
  const [taskTarget, setTaskTarget] = useState('all');
  const [taskGameId, setTaskGameId] = useState('');
  const [sendingCustom, setSendingCustom] = useState(false);

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setAddingMember(true);
    try {
      await addAdminMember(newEmail, newLabel, ownerEmail);
      setNewEmail('');
      setNewLabel('');
      onToast?.('Admin access granted!', 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not add admin.', 'err');
    } finally {
      setAddingMember(false);
    }
  };

  const handleToggleMember = async (m: AdminMember) => {
    setMemberBusyEmail(m.email);
    try {
      await toggleAdminMember(m.email, !m.enabled);
      onToast?.(
        !m.enabled ? `Re-enabled ${m.email}` : `Paused access for ${m.email}`,
        'ok'
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not update member.', 'err');
    } finally {
      setMemberBusyEmail(null);
    }
  };

  const handleRemoveMember = async (m: AdminMember) => {
    setMemberBusyEmail(m.email);
    try {
      await removeAdminMember(m.email);
      onToast?.(`Removed ${m.email} from Admin team.`, 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not remove member.', 'err');
    } finally {
      setMemberBusyEmail(null);
    }
  };

  const handleSaveAutomation = async () => {
    setSavingAuto(true);
    try {
      const saved = await saveAutomationConfig({
        enabled,
        minIntervalMins: minMins,
        maxIntervalMins: maxMins,
        maxPending,
        targetEmail,
        lastGeneratedAt: automationConfig.lastGeneratedAt,
      });
      onAutomationSaved(saved);
      onToast?.(
        saved.enabled
          ? 'Task automation enabled! Realistic tasks will accumulate automatically.'
          : 'Task automation turned off.',
        'ok'
      );
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Could not save automation settings.',
        'err'
      );
    } finally {
      setSavingAuto(false);
    }
  };

  const handleSendDemoBatch = async (count: number) => {
    setSendingDemo(true);
    try {
      await generateTasksBatch(allGames, count, targetEmail, count > 1 ? 6 : 0, 'auto');
      onToast?.(
        `Sent ${count} realistic ${count === 1 ? 'task' : 'tasks'} to the Admin Tasks inbox.`,
        'ok'
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not generate tasks.', 'err');
    } finally {
      setSendingDemo(false);
    }
  };

  const handleSendCustomTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setSendingCustom(true);
    try {
      const matched = taskGameId
        ? allGames.find((g) => String(g.id) === taskGameId)
        : undefined;
      await createCustomTask({
        title: taskTitle,
        description: taskDesc,
        priority: taskPriority,
        targetEmail: taskTarget,
        game: matched ?? null,
      });
      setTaskTitle('');
      setTaskDesc('');
      setTaskGameId('');
      onToast?.('Custom task sent to Admin inbox!', 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not send task.', 'err');
    } finally {
      setSendingCustom(false);
    }
  };

  const activePresetId =
    INTERVAL_PRESETS.find((p) => p.min === minMins && p.max === maxMins)?.id ?? 'custom';

  return (
    <div className="space-y-6">
      {/* Permanent Owner Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/40 bg-gradient-to-r from-orange-500/12 via-orange-500/6 to-transparent p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-white shadow-sm">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Permanent Owner Account
            </p>
            <p className="text-sm font-extrabold text-zinc-900 dark:text-white">
              {OWNER_EMAIL}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
          Protected · Cannot be removed or edited
        </span>
      </div>

      {/* Allowed Admin Emails Manager */}
      <section className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-[#111118]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-orange-500" />
          <h3 className="font-display text-sm font-extrabold text-zinc-900 dark:text-white">
            Delegated Admin Access
          </h3>
        </div>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Allowed emails can upload/edit/delete games, review payments & reports, and complete tasks —
          but cannot remove the Owner, change team access, or edit API vault keys.
        </p>

        <form onSubmit={handleAddMember} className="mt-4 grid gap-2.5 sm:grid-cols-[1.4fr_1fr_auto]">
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="admin@gmail.com"
            className="h-10 rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-medium text-zinc-900 outline-none transition-colors focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
          />
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Name / role (optional)"
            className="h-10 rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-medium text-zinc-900 outline-none transition-colors focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
          />
          <button
            type="submit"
            disabled={addingMember}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-4 text-xs font-extrabold text-white transition-colors hover:bg-orange-400 disabled:opacity-50"
          >
            {addingMember ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            <span>Allow Email</span>
          </button>
        </form>

        <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          Note: Allowed users must sign in using a verified email / Google account matching the exact address.
        </p>

        <div className="mt-4 space-y-2">
          {members.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-300 py-5 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
              No delegated admins added yet.
            </p>
          ) : (
            members.map((m) => {
              const isBusy = memberBusyEmail === m.email;
              return (
                <div
                  key={m.email}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-xs font-extrabold text-zinc-900 dark:text-white">
                        {m.email}
                      </p>
                      <span
                        className={`text-[10px] font-extrabold uppercase ${
                          m.enabled ? 'text-emerald-500' : 'text-zinc-400'
                        }`}
                      >
                        {m.enabled ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {m.label}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleMember(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-zinc-700 transition-colors hover:border-orange-500/60 dark:border-white/12 dark:bg-white/[0.04] dark:text-zinc-200"
                    >
                      {m.enabled ? (
                        <>
                          <UserX className="h-3.5 w-3.5 text-amber-500" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Enable</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemoveMember(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-bold text-red-600 transition-colors hover:bg-red-500 hover:text-white dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Owner Task Automation Engine */}
      <section className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-[#111118]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-orange-500" />
            <h3 className="font-display text-sm font-extrabold text-zinc-900 dark:text-white">
              Admin Task Automation
            </h3>
          </div>

          <button
            type="button"
            onClick={() => setEnabled((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
              enabled
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-zinc-200 text-zinc-700 dark:bg-white/10 dark:text-zinc-300'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>{enabled ? 'Automation ON' : 'Automation OFF'}</span>
          </button>
        </div>

        <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          When enabled, realistic catalogue review tasks queue automatically over time — even while
          admins are offline, so a natural backlog awaits on their next login (capped to prevent spam).
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
              Interval Pace
            </span>
            <select
              value={activePresetId}
              onChange={(e) => {
                const preset = INTERVAL_PRESETS.find((p) => p.id === e.target.value);
                if (preset) {
                  setMinMins(preset.min);
                  setMaxMins(preset.max);
                }
              }}
              className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-semibold text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            >
              {INTERVAL_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
              Max Pending Backlog
            </span>
            <select
              value={maxPending}
              onChange={(e) => setMaxPending(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-semibold text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            >
              {[3, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  Up to {n} pending tasks
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
              Assign To
            </span>
            <select
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-semibold text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            >
              <option value="all">All delegated admins</option>
              {members.map((m) => (
                <option key={m.email} value={m.email}>
                  {m.email}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingAuto}
              onClick={handleSaveAutomation}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-500 px-4 text-xs font-extrabold text-white transition-colors hover:bg-orange-400 disabled:opacity-50"
            >
              {savingAuto && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Automation</span>
            </button>

            <button
              type="button"
              disabled={sendingDemo || allGames.length === 0}
              onClick={() => handleSendDemoBatch(1)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-bold text-zinc-700 transition-colors hover:border-orange-500/60 dark:border-white/12 dark:bg-white/[0.04] dark:text-zinc-200 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-orange-500" />
              <span>Send 1 Demo Task</span>
            </button>

            <button
              type="button"
              disabled={sendingDemo || allGames.length === 0}
              onClick={() => handleSendDemoBatch(3)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-bold text-zinc-700 transition-colors hover:border-orange-500/60 dark:border-white/12 dark:bg-white/[0.04] dark:text-zinc-200 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-orange-500" />
              <span>Send 3 Staggered</span>
            </button>
          </div>

          {automationConfig.enabled && automationConfig.nextDueAt > Date.now() && (
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Next batch in ~
              {Math.max(
                1,
                Math.round((automationConfig.nextDueAt - Date.now()) / (60 * 1000))
              )}{' '}
              min
            </span>
          )}
        </div>
      </section>

      {/* Send Custom Manual Task */}
      <section className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-[#111118]">
        <div className="flex items-center gap-2">
          <Send className="h-4 w-4 text-orange-500" />
          <h3 className="font-display text-sm font-extrabold text-zinc-900 dark:text-white">
            Send Custom Task to Admin
          </h3>
        </div>

        <form onSubmit={handleSendCustomTask} className="mt-3 space-y-2.5">
          <input
            type="text"
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task title (e.g. Check download link for GTA V)"
            className="h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-medium text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
          />
          <textarea
            rows={2}
            value={taskDesc}
            onChange={(e) => setTaskDesc(e.target.value)}
            placeholder="Short instructions for the admin..."
            className="w-full rounded-xl border border-zinc-300 bg-zinc-50 p-3 text-xs font-medium text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
          />
          <div className="grid gap-2.5 sm:grid-cols-3">
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as AdminTaskPriority)}
              className="h-9 rounded-xl border border-zinc-300 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            >
              <option value="low">Low Priority</option>
              <option value="normal">Normal Priority</option>
              <option value="high">High Priority</option>
            </select>
            <select
              value={taskTarget}
              onChange={(e) => setTaskTarget(e.target.value)}
              className="h-9 rounded-xl border border-zinc-300 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            >
              <option value="all">All delegated admins</option>
              {members.map((m) => (
                <option key={m.email} value={m.email}>
                  {m.email}
                </option>
              ))}
            </select>
            <select
              value={taskGameId}
              onChange={(e) => setTaskGameId(e.target.value)}
              className="h-9 rounded-xl border border-zinc-300 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            >
              <option value="">No linked game</option>
              {allGames.slice(0, 100).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={sendingCustom}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-extrabold text-white transition-colors hover:bg-orange-500 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-orange-500 dark:hover:text-white"
          >
            {sendingCustom ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>Send Task</span>
          </button>
        </form>
      </section>
    </div>
  );
}
