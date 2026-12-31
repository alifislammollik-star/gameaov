import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Bot,
  Check,
  Crown,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Send,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { Game } from '../types/game';
import { OWNER_EMAIL } from '../lib/firebase';
import {
  addAdminMember,
  computeLiveBalance,
  computeVisitorSnapshot,
  countCompletedTasksSince,
  DEFAULT_VISITOR_CONFIG,
  formatSmallUsd,
  formatUsd,
  generateTasksBatch,
  loadAllAdminMembers,
  removeAdminMember,
  saveAutomationConfig,
  saveVisitorStatsConfig,
  toggleAdminMember,
  updateAdminBalance,
  type AdminMember,
  type AdminTask,
  type AutomationConfig,
  type VisitorStatsConfig,
} from '../lib/team';

interface AdminTeamTabProps {
  ownerEmail: string;
  members: AdminMember[];
  tasks: AdminTask[];
  automationConfig: AutomationConfig;
  visitorConfig: VisitorStatsConfig;
  allGames: Game[];
  onMembersChange?: (next: AdminMember[]) => void;
  onAutomationSaved: (cfg: AutomationConfig) => void;
  onVisitorConfigSaved: (cfg: VisitorStatsConfig) => void;
  onToast?: (msg: string, kind?: 'ok' | 'err') => void;
}

export function AdminTeamTab({
  ownerEmail,
  members,
  tasks,
  automationConfig,
  visitorConfig,
  allGames,
  onMembersChange,
  onAutomationSaved,
  onVisitorConfigSaved,
  onToast,
}: AdminTeamTabProps) {
  const [newEmail, setNewEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [togglingAuto, setTogglingAuto] = useState(false);
  const [sendingDemo, setSendingDemo] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Inline balance editor state per admin
  const [editingBalanceEmail, setEditingBalanceEmail] = useState<string | null>(null);
  const [balanceInput, setBalanceInput] = useState('');
  const [rateInput, setRateInput] = useState('');
  const [taskRewardInput, setTaskRewardInput] = useState('');

  // Website Visitors config form state (Owner only)
  const [vEnabled, setVEnabled] = useState(visitorConfig.enabled);
  const [vDailyMin, setVDailyMin] = useState(String(visitorConfig.dailyMin));
  const [vDailyMax, setVDailyMax] = useState(String(visitorConfig.dailyMax));
  const [vMonthlyMin, setVMonthlyMin] = useState(String(visitorConfig.monthlyMin));
  const [vMonthlyMax, setVMonthlyMax] = useState(String(visitorConfig.monthlyMax));
  const [vLiveMin, setVLiveMin] = useState(String(visitorConfig.liveMin));
  const [vLiveMax, setVLiveMax] = useState(String(visitorConfig.liveMax));
  const [savingVisitors, setSavingVisitors] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 2000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setVEnabled(visitorConfig.enabled);
    setVDailyMin(String(visitorConfig.dailyMin));
    setVDailyMax(String(visitorConfig.dailyMax));
    setVMonthlyMin(String(visitorConfig.monthlyMin));
    setVMonthlyMax(String(visitorConfig.monthlyMax));
    setVLiveMin(String(visitorConfig.liveMin));
    setVLiveMax(String(visitorConfig.liveMax));
  }, [visitorConfig]);

  useEffect(() => {
    let active = true;
    loadAllAdminMembers()
      .then((list) => {
        if (active) onMembersChange?.(list);
      })
      .catch((err) => {
        if (!active) return;
        const raw = err instanceof Error ? err.message : '';
        if (/permission|insufficient/i.test(raw)) {
          setStatusMsg({
            kind: 'err',
            text: 'Permission denied reading adminEmails — publish updated firestore.rules in Firebase Console.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [onMembersChange]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newEmail.trim();
    if (!cleaned) return;
    setAdding(true);
    setStatusMsg(null);
    try {
      const added = await addAdminMember(cleaned, 'Admin', ownerEmail);
      const next = [added, ...members.filter((m) => m.email !== added.email)];
      onMembersChange?.(next);
      setNewEmail('');
      const okText = `${added.email} added! Now they can sign in with Google to get Admin access.`;
      setStatusMsg({ kind: 'ok', text: okText });
      onToast?.(`${added.email} added!`, 'ok');
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const msg = /permission|insufficient/i.test(raw)
        ? 'Permission denied — publish updated firestore.rules in Firebase Console (game-85ead) first.'
        : raw || 'Could not add email. Publish updated firestore.rules first.';
      setStatusMsg({ kind: 'err', text: msg });
      onToast?.(msg, 'err');
    } finally {
      setAdding(false);
    }
  };

  const handleToggleMember = async (m: AdminMember) => {
    setBusyEmail(m.email);
    try {
      const nextEnabled = !m.enabled;
      await toggleAdminMember(m.email, nextEnabled);
      onMembersChange?.(
        members.map((item) =>
          item.email === m.email ? { ...item, enabled: nextEnabled } : item
        )
      );
      onToast?.(nextEnabled ? `${m.email} enabled` : `${m.email} paused`, 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not update.', 'err');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleRemove = async (m: AdminMember) => {
    setBusyEmail(m.email);
    try {
      await removeAdminMember(m.email);
      onMembersChange?.(members.filter((item) => item.email !== m.email));
      onToast?.(`${m.email} removed`, 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not remove.', 'err');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleToggleAutomation = async () => {
    setTogglingAuto(true);
    const nextEnabled = !automationConfig.enabled;
    try {
      const saved = await saveAutomationConfig({
        ...automationConfig,
        enabled: nextEnabled,
      });
      onAutomationSaved(saved);
      onToast?.(nextEnabled ? 'Automation ON' : 'Automation OFF', 'ok');
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Could not update automation.',
        'err'
      );
    } finally {
      setTogglingAuto(false);
    }
  };

  const handleSendDemo = async () => {
    setSendingDemo(true);
    try {
      await generateTasksBatch(allGames, 1, 'all', 0, 'auto');
      onToast?.('Demo task sent to Tasks tab!', 'ok');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not send task.', 'err');
    } finally {
      setSendingDemo(false);
    }
  };

  const handleQuickAdjustBalance = async (m: AdminMember, delta: number) => {
    setBusyEmail(m.email);
    try {
      const current = computeLiveBalance(m, tasks, Date.now());
      const nextBase = Math.max(0, current + delta);
      const updated = await updateAdminBalance(
        m.email,
        nextBase,
        m.balanceRatePerHour,
        m.taskReward
      );
      onMembersChange?.(
        members.map((item) =>
          item.email === m.email ? { ...item, ...updated } : item
        )
      );
      if (editingBalanceEmail === m.email) {
        setBalanceInput(updated.balanceBase.toFixed(2));
      }
      const absDelta = Math.abs(delta);
      const deltaLabel =
        absDelta < 1
          ? `${delta >= 0 ? '+' : '-'}${Math.round(absDelta * 100)}¢`
          : `${delta >= 0 ? '+' : '-'}$${absDelta}`;
      onToast?.(
        `${m.email}: ${deltaLabel} → ${formatUsd(updated.balanceBase)}`,
        'ok'
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not update balance.', 'err');
    } finally {
      setBusyEmail(null);
    }
  };

  const openBalanceEditor = (m: AdminMember) => {
    if (editingBalanceEmail === m.email) {
      setEditingBalanceEmail(null);
      return;
    }
    const current = computeLiveBalance(m, tasks, Date.now());
    setEditingBalanceEmail(m.email);
    setBalanceInput(current.toFixed(2));
    setRateInput(String(m.balanceRatePerHour));
    setTaskRewardInput(String(m.taskReward));
  };

  const handleSaveCustomBalance = async (m: AdminMember) => {
    const nextBal = Number(balanceInput);
    const nextRate = Number(rateInput);
    const nextReward = Number(taskRewardInput);
    if (!Number.isFinite(nextBal) || nextBal < 0) {
      onToast?.('Enter a valid balance amount (0 or higher).', 'err');
      return;
    }
    if (!Number.isFinite(nextRate) || nextRate < 0) {
      onToast?.('Enter a valid hourly rate (0 or higher).', 'err');
      return;
    }
    if (!Number.isFinite(nextReward) || nextReward < 0) {
      onToast?.('Enter a valid per-task reward (0 or higher).', 'err');
      return;
    }
    setBusyEmail(m.email);
    try {
      const updated = await updateAdminBalance(m.email, nextBal, nextRate, nextReward);
      onMembersChange?.(
        members.map((item) =>
          item.email === m.email ? { ...item, ...updated } : item
        )
      );
      setEditingBalanceEmail(null);
      onToast?.(
        `Saved ${m.email}: ${formatUsd(updated.balanceBase)} (+${formatSmallUsd(updated.taskReward)}/task · +${formatSmallUsd(updated.balanceRatePerHour)}/hr)`,
        'ok'
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not save balance.', 'err');
    } finally {
      setBusyEmail(null);
    }
  };

  const applyVisitorPreset = (preset: 'default' | 'lower' | 'higher') => {
    if (preset === 'default') {
      setVDailyMin('15000');
      setVDailyMax('20000');
      setVMonthlyMin('60000');
      setVMonthlyMax('100000');
      setVLiveMin('35');
      setVLiveMax('290');
    } else if (preset === 'lower') {
      setVDailyMin('12000');
      setVDailyMax('16000');
      setVMonthlyMin('50000');
      setVMonthlyMax('75000');
      setVLiveMin('20');
      setVLiveMax('180');
    } else {
      setVDailyMin('18000');
      setVDailyMax('26000');
      setVMonthlyMin('80000');
      setVMonthlyMax('120000');
      setVLiveMin('60');
      setVLiveMax('420');
    }
  };

  const handleSaveVisitors = async () => {
    setSavingVisitors(true);
    try {
      const saved = await saveVisitorStatsConfig({
        enabled: vEnabled,
        dailyMin: Number(vDailyMin) || DEFAULT_VISITOR_CONFIG.dailyMin,
        dailyMax: Number(vDailyMax) || DEFAULT_VISITOR_CONFIG.dailyMax,
        monthlyMin: Number(vMonthlyMin) || DEFAULT_VISITOR_CONFIG.monthlyMin,
        monthlyMax: Number(vMonthlyMax) || DEFAULT_VISITOR_CONFIG.monthlyMax,
        liveMin: Number(vLiveMin) || DEFAULT_VISITOR_CONFIG.liveMin,
        liveMax: Number(vLiveMax) || DEFAULT_VISITOR_CONFIG.liveMax,
      });
      onVisitorConfigSaved(saved);
      onToast?.('Visitor stats settings saved live for all admins!', 'ok');
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Could not save visitor settings.',
        'err'
      );
    } finally {
      setSavingVisitors(false);
    }
  };

  const previewVisitorCfg: VisitorStatsConfig = {
    enabled: vEnabled,
    dailyMin: Math.max(100, Math.round(Number(vDailyMin) || DEFAULT_VISITOR_CONFIG.dailyMin)),
    dailyMax: Math.max(
      Math.max(100, Math.round(Number(vDailyMin) || DEFAULT_VISITOR_CONFIG.dailyMin)),
      Math.round(Number(vDailyMax) || DEFAULT_VISITOR_CONFIG.dailyMax)
    ),
    monthlyMin: Math.max(500, Math.round(Number(vMonthlyMin) || DEFAULT_VISITOR_CONFIG.monthlyMin)),
    monthlyMax: Math.max(
      Math.max(500, Math.round(Number(vMonthlyMin) || DEFAULT_VISITOR_CONFIG.monthlyMin)),
      Math.round(Number(vMonthlyMax) || DEFAULT_VISITOR_CONFIG.monthlyMax)
    ),
    liveMin: Math.max(1, Math.round(Number(vLiveMin) || DEFAULT_VISITOR_CONFIG.liveMin)),
    liveMax: Math.max(
      Math.max(1, Math.round(Number(vLiveMin) || DEFAULT_VISITOR_CONFIG.liveMin)),
      Math.round(Number(vLiveMax) || DEFAULT_VISITOR_CONFIG.liveMax)
    ),
    updatedAt: visitorConfig.updatedAt,
  };
  const visitorPreview = computeVisitorSnapshot(previewVisitorCfg, nowTick);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Owner Badge */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-orange-500/35 bg-orange-500/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Crown className="h-4 w-4 shrink-0 text-orange-500" />
          <span className="truncate text-sm font-bold text-zinc-900 dark:text-white">
            {OWNER_EMAIL}
          </span>
        </div>
        <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
          Owner
        </span>
      </div>

      {/* Simple Add Admin Email */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-[#111118]">
        <form onSubmit={handleAdd} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="Enter email to allow admin access..."
            className="h-10 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-sm text-zinc-900 outline-none focus:border-orange-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
          />
          <button
            type="submit"
            disabled={adding}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-5 text-xs font-extrabold text-white transition-colors hover:bg-orange-400 disabled:opacity-50"
          >
            {adding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>Allow</span>
          </button>
        </form>

        {statusMsg && (
          <p
            className={`mt-2.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
              statusMsg.kind === 'err'
                ? 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-300'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {statusMsg.text}
          </p>
        )}

        <div className="mt-3 space-y-2">
          {members.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No admins added yet.
            </p>
          ) : (
            members.map((m) => {
              const isBusy = busyEmail === m.email;
              const liveBalance = computeLiveBalance(m, tasks, nowTick);
              const totalCompleted = countCompletedTasksSince(tasks, m.email, 0);
              const isEditing = editingBalanceEmail === m.email;
              return (
                <div
                  key={m.email}
                  className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-3 dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-bold text-zinc-900 dark:text-white">
                        {m.email}
                      </span>
                      <span className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                        {m.enabled
                          ? `Active · ${totalCompleted} ${totalCompleted === 1 ? 'task' : 'tasks'} done`
                          : 'Paused · Manage disabled'}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleMember(m)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                          m.enabled
                            ? 'bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25 dark:text-emerald-400'
                            : 'bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-white/10 dark:text-zinc-300'
                        }`}
                      >
                        {m.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemove(m)}
                        aria-label={`Remove ${m.email}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-red-500/15 hover:text-red-500 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Admin Live Accumulating USD Balance & Owner Cent/Dollar +/- Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2 dark:bg-emerald-500/[0.08]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Wallet className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
                        {formatUsd(liveBalance)}
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-700/80 tabular-nums dark:text-emerald-400/90">
                        {m.enabled
                          ? `+${formatSmallUsd(m.taskReward)}/task · +${formatSmallUsd(m.balanceRatePerHour)}/hr`
                          : 'Paused'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickAdjustBalance(m, -1)}
                        className="inline-flex h-6 items-center gap-0.5 rounded bg-red-500/12 px-1.5 text-[10px] font-bold text-red-600 hover:bg-red-500/22 disabled:opacity-50 dark:text-red-300"
                      >
                        <Minus className="h-2.5 w-2.5" />
                        $1
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickAdjustBalance(m, -0.1)}
                        className="inline-flex h-6 items-center gap-0.5 rounded bg-red-500/12 px-1.5 text-[10px] font-bold text-red-600 hover:bg-red-500/22 disabled:opacity-50 dark:text-red-300"
                      >
                        <Minus className="h-2.5 w-2.5" />
                        10¢
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickAdjustBalance(m, -0.01)}
                        className="inline-flex h-6 items-center gap-0.5 rounded bg-red-500/12 px-1.5 text-[10px] font-bold text-red-600 hover:bg-red-500/22 disabled:opacity-50 dark:text-red-300"
                      >
                        <Minus className="h-2.5 w-2.5" />
                        1¢
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickAdjustBalance(m, 0.01)}
                        className="inline-flex h-6 items-center gap-0.5 rounded bg-emerald-600/15 px-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-600/25 disabled:opacity-50 dark:text-emerald-300"
                      >
                        <Plus className="h-2.5 w-2.5" />
                        1¢
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickAdjustBalance(m, 0.1)}
                        className="inline-flex h-6 items-center gap-0.5 rounded bg-emerald-600/15 px-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-600/25 disabled:opacity-50 dark:text-emerald-300"
                      >
                        <Plus className="h-2.5 w-2.5" />
                        10¢
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickAdjustBalance(m, 1)}
                        className="inline-flex h-6 items-center gap-0.5 rounded bg-emerald-600/15 px-1.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-600/25 disabled:opacity-50 dark:text-emerald-300"
                      >
                        <Plus className="h-2.5 w-2.5" />
                        $1
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openBalanceEditor(m)}
                        className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[10px] font-bold transition-colors ${
                          isEditing
                            ? 'bg-orange-500 text-white'
                            : 'bg-white text-zinc-700 ring-1 ring-zinc-300 hover:ring-orange-400 dark:bg-[#111118] dark:text-zinc-200 dark:ring-white/15'
                        }`}
                      >
                        <Pencil className="h-2.5 w-2.5" />
                        Set
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-orange-500/25 bg-white p-2.5 sm:grid-cols-[1fr_1fr_1fr_auto] dark:bg-[#0E0E14]">
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                          Balance ($)
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={balanceInput}
                          onChange={(e) => setBalanceInput(e.target.value)}
                          className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-orange-500 focus:outline-none dark:border-white/12 dark:bg-[#181822] dark:text-white"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                          Per Task ($ · 0.01 = 1¢)
                        </span>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={taskRewardInput}
                          onChange={(e) => setTaskRewardInput(e.target.value)}
                          className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-orange-500 focus:outline-none dark:border-white/12 dark:bg-[#181822] dark:text-white"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                          Auto Grow ($/hr)
                        </span>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={rateInput}
                          onChange={(e) => setRateInput(e.target.value)}
                          className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-orange-500 focus:outline-none dark:border-white/12 dark:bg-[#181822] dark:text-white"
                        />
                      </label>
                      <div className="flex items-end">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveCustomBalance(m)}
                          className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-md bg-orange-500 px-3 text-xs font-bold text-white hover:bg-orange-400 disabled:opacity-50 sm:w-auto"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Simple Auto Tasks Toggle + Send Demo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-[#111118]">
        <div className="flex items-center gap-2.5">
          <Bot className="h-4 w-4 text-orange-500" />
          <span className="text-sm font-bold text-zinc-900 dark:text-white">
            Auto Tasks
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={sendingDemo || allGames.length === 0}
            onClick={handleSendDemo}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs font-bold text-zinc-700 transition-colors hover:border-orange-500/60 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.04] dark:text-zinc-200"
          >
            {sendingDemo ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5 text-orange-500" />
            )}
            <span>Send Task</span>
          </button>

          <button
            type="button"
            disabled={togglingAuto}
            onClick={handleToggleAutomation}
            className={`inline-flex h-8 min-w-[68px] items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-extrabold transition-colors disabled:opacity-50 ${
              automationConfig.enabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-white/10 dark:text-zinc-300'
            }`}
          >
            {togglingAuto ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span>{automationConfig.enabled ? 'ON' : 'OFF'}</span>
            )}
          </button>
        </div>
      </div>

      {/* Owner-controlled Website Visitors Display Range */}
      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-[#111118]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-sky-500" />
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Admin Visitor Counter
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Shared across all admins inside the Manage panel
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setVEnabled((v) => !v)}
            className={`inline-flex h-8 min-w-[64px] items-center justify-center rounded-lg px-3 text-xs font-extrabold transition-colors ${
              vEnabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-white/10 dark:text-zinc-300'
            }`}
          >
            {vEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Live Preview */}
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-sky-500/20 bg-sky-500/[0.06] p-2.5 text-center dark:bg-sky-500/[0.08]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Monthly
            </p>
            <p className="font-mono text-sm font-extrabold text-zinc-900 tabular-nums dark:text-white">
              {visitorPreview.monthly.toLocaleString('en-US')}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Today
            </p>
            <p className="font-mono text-sm font-extrabold text-zinc-900 tabular-nums dark:text-white">
              {visitorPreview.daily.toLocaleString('en-US')}
            </p>
          </div>
          <div>
            <p className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <Activity className="h-3 w-3 text-emerald-500" />
              Active
            </p>
            <p className="font-mono text-sm font-extrabold text-emerald-600 tabular-nums dark:text-emerald-400">
              {visitorPreview.live.toLocaleString('en-US')}
            </p>
          </div>
        </div>

        {/* Range Inputs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
              Today Min
            </span>
            <input
              type="number"
              min="100"
              value={vDailyMin}
              onChange={(e) => setVDailyMin(e.target.value)}
              className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-sky-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
              Today Max
            </span>
            <input
              type="number"
              min="100"
              value={vDailyMax}
              onChange={(e) => setVDailyMax(e.target.value)}
              className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-sky-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
              Monthly Min
            </span>
            <input
              type="number"
              min="500"
              value={vMonthlyMin}
              onChange={(e) => setVMonthlyMin(e.target.value)}
              className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-sky-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
              Monthly Max
            </span>
            <input
              type="number"
              min="500"
              value={vMonthlyMax}
              onChange={(e) => setVMonthlyMax(e.target.value)}
              className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-sky-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
              Active Min
            </span>
            <input
              type="number"
              min="1"
              value={vLiveMin}
              onChange={(e) => setVLiveMin(e.target.value)}
              className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-sky-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
              Active Max
            </span>
            <input
              type="number"
              min="1"
              value={vLiveMax}
              onChange={(e) => setVLiveMax(e.target.value)}
              className="h-8 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 text-xs font-semibold text-zinc-900 tabular-nums focus:border-sky-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyVisitorPreset('lower')}
              className="rounded-md border border-zinc-300 px-2.5 py-1 text-[10px] font-bold text-zinc-600 hover:border-sky-400 dark:border-white/12 dark:text-zinc-300"
            >
              Lower
            </button>
            <button
              type="button"
              onClick={() => applyVisitorPreset('default')}
              className="rounded-md border border-zinc-300 px-2.5 py-1 text-[10px] font-bold text-zinc-600 hover:border-sky-400 dark:border-white/12 dark:text-zinc-300"
            >
              15k–20k / 60k–100k
            </button>
            <button
              type="button"
              onClick={() => applyVisitorPreset('higher')}
              className="rounded-md border border-zinc-300 px-2.5 py-1 text-[10px] font-bold text-zinc-600 hover:border-sky-400 dark:border-white/12 dark:text-zinc-300"
            >
              Higher
            </button>
          </div>

          <button
            type="button"
            disabled={savingVisitors}
            onClick={handleSaveVisitors}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-600 px-4 text-xs font-bold text-white transition-colors hover:bg-sky-500 disabled:opacity-50"
          >
            {savingVisitors ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            <span>Save Visitors</span>
          </button>
        </div>
      </div>
    </div>
  );
}
