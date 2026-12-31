import { useMemo, useState } from 'react';
import {
  Crown,
  Search,
  Share2,
  ShieldCheck,
  Trophy,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { OWNER_EMAIL } from '../lib/firebase';
import {
  computeReferralStats,
  type DirectoryUser,
  type ReferralDoc,
} from '../lib/referrals';
import type { AdminMember } from '../lib/team';

interface AdminAccountsTabProps {
  users: DirectoryUser[];
  referrals: ReferralDoc[];
  adminMembers: AdminMember[];
  errorMsg?: string | null;
}

function formatLastSeen(iso: string): string {
  if (!iso) return 'Unknown';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface CombinedAccount {
  key: string;
  email: string;
  name: string;
  photo: string;
  role: 'owner' | 'admin' | 'member';
  lastLoginAt: string;
  refCode: string;
  signups: number;
  clicks: number;
  points: number;
  level: number;
  referredBy: string;
}

export function AdminAccountsTab({
  users,
  referrals,
  adminMembers,
  errorMsg = null,
}: AdminAccountsTabProps) {
  const [query, setQuery] = useState('');

  const accounts = useMemo<CombinedAccount[]>(() => {
    const adminEmailSet = new Set<string>(
      adminMembers.filter((m) => m.enabled).map((m) => m.email.toLowerCase())
    );
    const refByEmail = new Map<string, ReferralDoc>();
    const refByCode = new Map<string, ReferralDoc>();
    for (const r of referrals) {
      if (r.ownerEmail) refByEmail.set(r.ownerEmail.toLowerCase(), r);
      if (r.code) refByCode.set(r.code.toLowerCase(), r);
    }

    const map = new Map<string, CombinedAccount>();
    const ownerLower = OWNER_EMAIL.toLowerCase();

    for (const u of users) {
      const email = (u.email || '').trim().toLowerCase();
      const ref =
        (u.referralCode && refByCode.get(u.referralCode.toLowerCase())) ||
        (email && refByEmail.get(email)) ||
        null;
      const role: CombinedAccount['role'] =
        email === ownerLower
          ? 'owner'
          : adminEmailSet.has(email) || ref?.isAdmin
          ? 'admin'
          : 'member';
      const signups = ref?.signups ?? 0;
      const clicks = ref?.clicks ?? 0;
      const stats = computeReferralStats(signups, clicks);
      const key = email || u.uid;
      map.set(key, {
        key,
        email,
        name: u.displayName || ref?.ownerName || (email ? email.split('@')[0] : 'Player'),
        photo: u.customPhoto || '',
        role,
        lastLoginAt: u.lastLoginAt || u.updatedAt || '',
        refCode: u.referralCode || ref?.code || '',
        signups,
        clicks,
        points: stats.points,
        level: stats.level,
        referredBy: u.referredBy || '',
      });
    }

    // Include any referral-only owners who haven't synced users/{uid} yet
    for (const r of referrals) {
      const email = (r.ownerEmail || '').trim().toLowerCase();
      const key = email || r.ownerUid || r.code;
      if (!key || map.has(key)) continue;
      const role: CombinedAccount['role'] =
        email === ownerLower
          ? 'owner'
          : adminEmailSet.has(email) || r.isAdmin
          ? 'admin'
          : 'member';
      const stats = computeReferralStats(r.signups, r.clicks);
      map.set(key, {
        key,
        email,
        name: r.ownerName || (email ? email.split('@')[0] : 'Player'),
        photo: '',
        role,
        lastLoginAt: r.updatedAt || '',
        refCode: r.code,
        signups: r.signups,
        clicks: r.clicks,
        points: stats.points,
        level: stats.level,
        referredBy: '',
      });
    }

    return Array.from(map.values()).sort((a, b) => {
      const rank = (r: CombinedAccount['role']) => (r === 'owner' ? 0 : r === 'admin' ? 1 : 2);
      if (rank(a.role) !== rank(b.role)) return rank(a.role) - rank(b.role);
      if (b.points !== a.points) return b.points - a.points;
      return (b.lastLoginAt || '').localeCompare(a.lastLoginAt || '');
    });
  }, [users, referrals, adminMembers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.refCode.toLowerCase().includes(q)
    );
  }, [accounts, query]);

  const adminAccounts = filtered.filter((a) => a.role === 'owner' || a.role === 'admin');
  const memberAccounts = filtered.filter((a) => a.role === 'member');
  const totalAdmins = accounts.filter((a) => a.role === 'owner' || a.role === 'admin').length;
  const totalMembers = accounts.length - totalAdmins;
  const totalPoints = accounts.reduce((sum, a) => sum + a.points, 0);

  const renderRow = (acc: CombinedAccount) => (
    <div
      key={acc.key}
      className={`flex flex-col gap-2.5 rounded-xl border px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${
        acc.role === 'owner'
          ? 'border-orange-500/35 bg-orange-500/[0.07]'
          : acc.role === 'admin'
          ? 'border-sky-500/30 bg-sky-500/[0.06]'
          : 'border-zinc-200/80 bg-zinc-50 dark:border-white/[0.08] dark:bg-white/[0.03]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-zinc-900 text-xs font-extrabold text-white">
          {acc.photo ? (
            <img src={acc.photo} alt={acc.name} className="h-full w-full object-cover" />
          ) : (
            (acc.name || acc.email || 'U')[0].toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-xs font-extrabold text-zinc-900 dark:text-white">
              {acc.name}
            </span>
            {acc.role === 'owner' && (
              <span className="inline-flex items-center gap-0.5 rounded bg-orange-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-orange-600 dark:text-orange-300">
                <Crown className="h-2.5 w-2.5" />
                Owner
              </span>
            )}
            {acc.role === 'admin' && (
              <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-sky-700 dark:text-sky-300">
                <ShieldCheck className="h-2.5 w-2.5" />
                Admin
              </span>
            )}
          </div>
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {acc.email || 'No email saved'}
            {acc.lastLoginAt ? ` · ${formatLastSeen(acc.lastLoginAt)}` : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 font-mono font-bold text-zinc-700 ring-1 ring-zinc-200 tabular-nums dark:bg-[#101018] dark:text-zinc-200 dark:ring-white/10">
          <Share2 className="h-3 w-3 text-sky-500" />
          {acc.signups} ref · {acc.clicks} clicks
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 font-mono font-extrabold text-amber-700 tabular-nums dark:text-amber-300">
          <Trophy className="h-3 w-3" />
          Lv {acc.level} · {acc.points} pts
        </span>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Real Account Totals */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-white/10 dark:bg-[#111118]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Real Accounts
          </p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-zinc-900 tabular-nums dark:text-white">
            {accounts.length}
          </p>
        </div>
        <div className="rounded-xl border border-orange-500/25 bg-orange-500/[0.06] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            Admin Accounts
          </p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-orange-600 tabular-nums dark:text-orange-300">
            {totalAdmins}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-white/10 dark:bg-[#111118]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Members
          </p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-zinc-900 tabular-nums dark:text-white">
            {totalMembers}
          </p>
        </div>
        <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.06] p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            Referral Points
          </p>
          <p className="mt-0.5 font-mono text-lg font-extrabold text-sky-600 tabular-nums dark:text-sky-300">
            {totalPoints}
          </p>
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-600 dark:text-red-300">
          {errorMsg}
        </p>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search account name, email, or referral code..."
          className="h-10 w-full rounded-xl border border-zinc-300 bg-white pr-3 pl-9 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/12 dark:bg-[#111118] dark:text-white"
        />
      </div>

      {/* Admin Accounts Section */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Admin Accounts ({adminAccounts.length})</span>
        </div>
        {adminAccounts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 py-4 text-center text-xs text-zinc-500 dark:border-white/12 dark:text-zinc-400">
            No matching admin accounts.
          </p>
        ) : (
          <div className="space-y-2">{adminAccounts.map(renderRow)}</div>
        )}
      </div>

      {/* Member Accounts Section */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
          <Users className="h-3.5 w-3.5" />
          <span>Member Accounts ({memberAccounts.length})</span>
        </div>
        {memberAccounts.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 py-6 text-center text-xs text-zinc-500 dark:border-white/12 dark:text-zinc-400">
            <UserIcon className="h-5 w-5 opacity-60" />
            <span>No member accounts synced yet. Accounts appear as users sign in.</span>
          </div>
        ) : (
          <div className="space-y-2">{memberAccounts.map(renderRow)}</div>
        )}
      </div>
    </div>
  );
}
