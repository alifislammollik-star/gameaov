import { useEffect, useState, type FormEvent } from 'react';
import {
  Bot,
  Crown,
  Loader2,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type { Game } from '../types/game';
import { OWNER_EMAIL } from '../lib/firebase';
import {
  addAdminMember,
  generateTasksBatch,
  loadAllAdminMembers,
  removeAdminMember,
  saveAutomationConfig,
  toggleAdminMember,
  type AdminMember,
  type AutomationConfig,
} from '../lib/team';

interface AdminTeamTabProps {
  ownerEmail: string;
  members: AdminMember[];
  automationConfig: AutomationConfig;
  allGames: Game[];
  onMembersChange?: (next: AdminMember[]) => void;
  onAutomationSaved: (cfg: AutomationConfig) => void;
  onToast?: (msg: string, kind?: 'ok' | 'err') => void;
}

export function AdminTeamTab({
  ownerEmail,
  members,
  automationConfig,
  allGames,
  onMembersChange,
  onAutomationSaved,
  onToast,
}: AdminTeamTabProps) {
  const [newEmail, setNewEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [togglingAuto, setTogglingAuto] = useState(false);
  const [sendingDemo, setSendingDemo] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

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
              return (
                <div
                  key={m.email}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-bold text-zinc-900 dark:text-white">
                      {m.email}
                    </span>
                    <span className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      {m.enabled
                        ? 'Active · Manage unlocks via Google / verified email'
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
    </div>
  );
}
