import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, OWNER_EMAIL } from './firebase';
import type { Game } from '../types/game';

export interface AdminMember {
  email: string;
  label: string;
  enabled: boolean;
  addedBy: string;
  addedAt: string;
  balanceBase: number;
  balanceUpdatedAt: number;
  balanceRatePerHour: number;
  taskReward: number;
}

export const DEFAULT_ADMIN_RATE_PER_HOUR = 0.002;
export const DEFAULT_TASK_REWARD = 0.01;

export interface VisitorStatsConfig {
  enabled: boolean;
  dailyMin: number;
  dailyMax: number;
  monthlyMin: number;
  monthlyMax: number;
  liveMin: number;
  liveMax: number;
  updatedAt: string;
}

export const DEFAULT_VISITOR_CONFIG: VisitorStatsConfig = {
  enabled: true,
  dailyMin: 15000,
  dailyMax: 20000,
  monthlyMin: 60000,
  monthlyMax: 100000,
  liveMin: 35,
  liveMax: 290,
  updatedAt: '',
};

export interface VisitorSnapshot {
  monthly: number;
  daily: number;
  live: number;
}

export type AdminTaskType =
  | 'mirror_check'
  | 'speed_review'
  | 'cover_audit'
  | 'specs_check'
  | 'pricing_review'
  | 'feedback_check'
  | 'custom';

export type AdminTaskPriority = 'low' | 'normal' | 'high';
export type AdminTaskStatus = 'pending' | 'accepted' | 'dismissed';

export interface AdminTask {
  id: string;
  type: AdminTaskType;
  title: string;
  description: string;
  priority: AdminTaskPriority;
  status: AdminTaskStatus;
  gameId?: number;
  gameTitle?: string;
  targetEmail: string; // 'all' or specific lowercase email
  source: 'auto' | 'manual';
  createdAt: string;
  handledBy?: string;
  handledAt?: string;
  resolutionNote?: string;
}

export interface AutomationConfig {
  enabled: boolean;
  minIntervalMins: number;
  maxIntervalMins: number;
  maxPending: number;
  targetEmail: string; // 'all' or specific lowercase email
  lastGeneratedAt: string;
  nextDueAt: number;
  updatedAt: string;
}

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  enabled: false,
  minIntervalMins: 90,
  maxIntervalMins: 210,
  maxPending: 6,
  targetEmail: 'all',
  lastGeneratedAt: '',
  nextDueAt: 0,
  updatedAt: '',
};

const AUTOMATION_DOC_REF = () => doc(db, 'automationConfig', 'main');
const VISITORS_DOC_REF = () => doc(db, 'automationConfig', 'visitors');

function parseMemberDoc(docId: string, d: Record<string, unknown>): AdminMember {
  const email = normalizeEmail(typeof d.email === 'string' ? d.email : docId);
  const rawBase = typeof d.balanceBase === 'number' && Number.isFinite(d.balanceBase)
    ? Math.max(0, d.balanceBase)
    : 0;
  const rawUpdated = typeof d.balanceUpdatedAt === 'number' && Number.isFinite(d.balanceUpdatedAt) && d.balanceUpdatedAt > 0
    ? d.balanceUpdatedAt
    : 0;
  const rawRate = typeof d.balanceRatePerHour === 'number' && Number.isFinite(d.balanceRatePerHour)
    ? Math.max(0, d.balanceRatePerHour)
    : DEFAULT_ADMIN_RATE_PER_HOUR;
  const rawTaskReward = typeof d.taskReward === 'number' && Number.isFinite(d.taskReward)
    ? Math.max(0, d.taskReward)
    : DEFAULT_TASK_REWARD;
  return {
    email,
    label: typeof d.label === 'string' ? d.label : 'Admin',
    enabled: d.enabled !== false,
    addedBy: typeof d.addedBy === 'string' ? d.addedBy : OWNER_EMAIL,
    addedAt: typeof d.addedAt === 'string' ? d.addedAt : '',
    balanceBase: rawBase,
    balanceUpdatedAt: rawUpdated,
    balanceRatePerHour: rawRate,
    taskReward: rawTaskReward,
  };
}

export function countCompletedTasksSince(
  tasks: AdminTask[] | undefined,
  rawEmail: string,
  sinceMs = 0
): number {
  if (!tasks || tasks.length === 0) return 0;
  const cleanEmail = normalizeEmail(rawEmail);
  if (!cleanEmail) return 0;
  let count = 0;
  for (const t of tasks) {
    if (t.status !== 'accepted') continue;
    if (normalizeEmail(t.handledBy || '') !== cleanEmail) continue;
    const handledMs = t.handledAt ? Date.parse(t.handledAt) : 0;
    if (sinceMs > 0 && (!handledMs || Number.isNaN(handledMs) || handledMs <= sinceMs)) {
      continue;
    }
    count++;
  }
  return count;
}

export function computeLiveBalance(
  member: Pick<
    AdminMember,
    'email' | 'balanceBase' | 'balanceUpdatedAt' | 'balanceRatePerHour' | 'taskReward' | 'enabled'
  >,
  tasks?: AdminTask[],
  nowMs = Date.now()
): number {
  const base = Number.isFinite(member.balanceBase) ? Math.max(0, member.balanceBase) : 0;
  if (!member.enabled) return base;

  const rate = Number.isFinite(member.balanceRatePerHour) ? Math.max(0, member.balanceRatePerHour) : 0;
  let timeBonus = 0;
  if (rate > 0 && Number.isFinite(member.balanceUpdatedAt) && member.balanceUpdatedAt > 0) {
    const elapsedHours = Math.max(0, (nowMs - member.balanceUpdatedAt) / 3600000);
    // Cap single un-synced stretch at 90 days so legacy docs never jump wildly
    timeBonus = Math.min(elapsedHours, 24 * 90) * rate;
  }

  const reward = Number.isFinite(member.taskReward) ? Math.max(0, member.taskReward) : 0;
  const completedCount =
    reward > 0 ? countCompletedTasksSince(tasks, member.email, member.balanceUpdatedAt) : 0;
  const taskBonus = completedCount * reward;

  return base + timeBonus + taskBonus;
}

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return `$${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSmallUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (safe === 0) return '$0.00';
  if (safe < 0.01) {
    return `$${safe.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')}`;
  }
  return `$${safe.toFixed(3).replace(/0$/, '')}`;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailFormat(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Checks if the signed-in non-owner user has an active delegated admin entry.
 */
export async function checkCurrentUserAdminAccess(rawEmail: string): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  if (!email) return false;
  if (email === OWNER_EMAIL.toLowerCase()) return true;
  try {
    const snap = await getDoc(doc(db, 'adminEmails', email));
    if (!snap.exists()) return false;
    return snap.data()?.enabled !== false;
  } catch {
    return false;
  }
}

/**
 * Real-time listener for a signed-in user's own delegated admin status (adminEmails/{email}).
 * Instantly grants or revokes the Manage button without requiring a page refresh.
 */
export function subscribeCurrentUserAdminAccess(
  rawEmail: string,
  onChange: (allowed: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const email = normalizeEmail(rawEmail);
  if (!email) {
    onChange(false);
    return () => {};
  }
  if (email === OWNER_EMAIL.toLowerCase()) {
    onChange(true);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'adminEmails', email),
    (snap) => {
      onChange(snap.exists() && snap.data()?.enabled !== false);
    },
    (err) => {
      console.warn('Could not check adminEmails access:', err);
      onError?.(err instanceof Error ? err : new Error(String(err)));
      onChange(false);
    }
  );
}

/**
 * Real-time listener for the signed-in user's own adminEmails/{email} record
 * (access status + live accumulating balance config).
 */
export function subscribeCurrentAdminMember(
  rawEmail: string,
  onChange: (member: AdminMember | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const email = normalizeEmail(rawEmail);
  if (!email || email === OWNER_EMAIL.toLowerCase()) {
    onChange(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'adminEmails', email),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(parseMemberDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('Could not read adminEmails doc:', err);
      onError?.(err instanceof Error ? err : new Error(String(err)));
      onChange(null);
    }
  );
}

function mapAdminMembersSnapshot(
  forEach: (cb: (id: string, data: Record<string, unknown>) => void) => void
): AdminMember[] {
  const byEmail = new Map<string, { member: AdminMember; canonical: boolean }>();
  forEach((docId, d) => {
    const member = parseMemberDoc(docId, d);
    if (!member.email || member.email === OWNER_EMAIL.toLowerCase()) return;
    const canonical = docId === member.email;
    const prev = byEmail.get(member.email);
    if (!prev || (canonical && !prev.canonical)) {
      byEmail.set(member.email, { member, canonical });
    }
  });
  const list = Array.from(byEmail.values()).map((entry) => entry.member);
  list.sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
  return list;
}

export function subscribeAdminMembers(
  onChange: (members: AdminMember[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'adminEmails'),
    (snap) => {
      onChange(
        mapAdminMembersSnapshot((cb) => {
          snap.forEach((docSnap) => cb(docSnap.id, docSnap.data() as Record<string, unknown>));
        })
      );
    },
    () => {
      // Ignore quietly if rules haven't been deployed yet
    }
  );
}

export async function loadAllAdminMembers(): Promise<AdminMember[]> {
  const snap = await getDocs(collection(db, 'adminEmails'));
  return mapAdminMembersSnapshot((cb) => {
    snap.forEach((docSnap) => cb(docSnap.id, docSnap.data() as Record<string, unknown>));
  });
}

export async function addAdminMember(
  rawEmail: string,
  label: string,
  addedBy: string
): Promise<AdminMember> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmailFormat(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (email === OWNER_EMAIL.toLowerCase()) {
    throw new Error('This is already the permanent Owner account.');
  }
  const member: AdminMember = {
    email,
    label: label.trim() || 'Admin',
    enabled: true,
    addedBy: normalizeEmail(addedBy) || OWNER_EMAIL,
    addedAt: new Date().toISOString(),
    balanceBase: 0,
    balanceUpdatedAt: Date.now(),
    balanceRatePerHour: DEFAULT_ADMIN_RATE_PER_HOUR,
    taskReward: DEFAULT_TASK_REWARD,
  };
  await setDoc(doc(db, 'adminEmails', email), member);
  return member;
}

export async function toggleAdminMember(email: string, enabled: boolean): Promise<void> {
  const clean = normalizeEmail(email);
  if (!clean || clean === OWNER_EMAIL.toLowerCase()) {
    throw new Error('Owner account cannot be modified.');
  }
  await setDoc(
    doc(db, 'adminEmails', clean),
    { email: clean, enabled },
    { merge: true }
  );
}

export async function updateAdminBalance(
  email: string,
  nextBalanceBase: number,
  nextRatePerHour: number,
  nextTaskReward = DEFAULT_TASK_REWARD
): Promise<{
  balanceBase: number;
  balanceUpdatedAt: number;
  balanceRatePerHour: number;
  taskReward: number;
}> {
  const clean = normalizeEmail(email);
  if (!clean || clean === OWNER_EMAIL.toLowerCase()) {
    throw new Error('Owner account cannot be modified.');
  }
  const balanceBase = Math.max(0, Math.round(nextBalanceBase * 100) / 100);
  const balanceRatePerHour = Math.max(0, Math.round(nextRatePerHour * 10000) / 10000);
  const taskReward = Math.max(0, Math.round(nextTaskReward * 10000) / 10000);
  const balanceUpdatedAt = Date.now();
  await setDoc(
    doc(db, 'adminEmails', clean),
    {
      email: clean,
      balanceBase,
      balanceUpdatedAt,
      balanceRatePerHour,
      taskReward,
    },
    { merge: true }
  );
  return { balanceBase, balanceUpdatedAt, balanceRatePerHour, taskReward };
}

export async function removeAdminMember(email: string): Promise<void> {
  const clean = normalizeEmail(email);
  if (!clean || clean === OWNER_EMAIL.toLowerCase()) {
    throw new Error('Owner account cannot be removed.');
  }
  await deleteDoc(doc(db, 'adminEmails', clean));
}

function sanitizeVisitorConfig(raw: unknown): VisitorStatsConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_VISITOR_CONFIG };
  const d = raw as Record<string, unknown>;
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(min, Math.min(max, Math.round(v)))
      : fallback;

  const dailyMin = num(d.dailyMin, DEFAULT_VISITOR_CONFIG.dailyMin, 100, 5000000);
  const dailyMax = Math.max(dailyMin, num(d.dailyMax, DEFAULT_VISITOR_CONFIG.dailyMax, dailyMin, 10000000));
  const monthlyMin = num(d.monthlyMin, DEFAULT_VISITOR_CONFIG.monthlyMin, 500, 50000000);
  const monthlyMax = Math.max(monthlyMin, num(d.monthlyMax, DEFAULT_VISITOR_CONFIG.monthlyMax, monthlyMin, 100000000));
  const liveMin = num(d.liveMin, DEFAULT_VISITOR_CONFIG.liveMin, 1, 50000);
  const liveMax = Math.max(liveMin, num(d.liveMax, DEFAULT_VISITOR_CONFIG.liveMax, liveMin, 100000));

  return {
    enabled: d.enabled !== false,
    dailyMin,
    dailyMax,
    monthlyMin,
    monthlyMax,
    liveMin,
    liveMax,
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
  };
}

export function subscribeVisitorStatsConfig(
  onChange: (cfg: VisitorStatsConfig) => void
): Unsubscribe {
  return onSnapshot(
    VISITORS_DOC_REF(),
    (snap) => {
      onChange(snap.exists() ? sanitizeVisitorConfig(snap.data()) : { ...DEFAULT_VISITOR_CONFIG });
    },
    () => {
      // Fall back to defaults silently if unavailable
    }
  );
}

export async function saveVisitorStatsConfig(
  cfg: Omit<VisitorStatsConfig, 'updatedAt'>
): Promise<VisitorStatsConfig> {
  const next: VisitorStatsConfig = {
    ...sanitizeVisitorConfig(cfg),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(VISITORS_DOC_REF(), next, { merge: true });
  return next;
}

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Asia/Dhaka (UTC+6) realistic traffic curve multiplier in [0.06, 1.0]:
 * - Deep night (01:00–06:00): drops very low
 * - Morning (06:00–12:00): climbs steadily
 * - Afternoon (12:00–18:00): solid daytime level
 * - Prime evening (18:00–23:30): rises near peak (occasionally hitting max)
 * - Late night (23:30–01:00): drops steeply
 */
function getAsiaActivityCurve(asiaHourFloat: number): number {
  const h = ((asiaHourFloat % 24) + 24) % 24;
  // Keyframe curve [hour, level 0..1]
  const pts: [number, number][] = [
    [0, 0.28],
    [1.5, 0.14],
    [3.5, 0.06],
    [5.5, 0.1],
    [7.5, 0.28],
    [10, 0.52],
    [13, 0.68],
    [16, 0.64],
    [19, 0.84],
    [21.25, 0.98],
    [22.75, 0.72],
    [24, 0.28],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const [h0, v0] = pts[i];
    const [h1, v1] = pts[i + 1];
    if (h >= h0 && h <= h1) {
      const t = (h - h0) / (h1 - h0);
      // Smoothstep easing between keyframes
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return 0.4;
}

/**
 * Computes consistent, smooth visitor counts shared across all admin browsers
 * anchored to Asia/Dhaka (UTC+6) day/night traffic patterns.
 */
export function computeVisitorSnapshot(
  cfg: VisitorStatsConfig,
  nowMs = Date.now()
): VisitorSnapshot {
  // Shift epoch by UTC+6 so Asia day/night cycle is identical from every device worldwide
  const ASIA_OFFSET_MS = 6 * 60 * 60 * 1000;
  const asiaDate = new Date(nowMs + ASIA_OFFSET_MS);
  const year = asiaDate.getUTCFullYear();
  const month = asiaDate.getUTCMonth() + 1;
  const day = asiaDate.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const asiaHourFloat =
    asiaDate.getUTCHours() + asiaDate.getUTCMinutes() / 60 + asiaDate.getUTCSeconds() / 3600;
  const dayFraction = asiaHourFloat / 24;

  const asiaCurve = getAsiaActivityCurve(asiaHourFloat);

  // Daily count stays smoothly within [dailyMin, dailyMax], quieter at night & peaking during day/evening
  const daySeed = year * 10000 + month * 100 + day;
  const dayBias = seededUnit(daySeed);
  const dailyRange = Math.max(0, cfg.dailyMax - cfg.dailyMin);
  // Subtle occasional peak spike when prime evening aligns with a busy day seed
  const spike = asiaCurve > 0.85 && seededUnit(Math.floor(nowMs / 180000)) > 0.72 ? 0.14 : 0;
  const dailyFactor = Math.min(1, Math.max(0, asiaCurve * 0.65 + dayBias * 0.35 + spike));
  const daily = Math.round(cfg.dailyMin + dailyRange * dailyFactor);

  // Monthly count climbs realistically from monthlyMin toward monthlyMax across the month
  const monthSeed = year * 100 + month;
  const monthProgress = Math.min(1, (day - 1 + dayFraction) / Math.max(1, daysInMonth));
  const monthJitter = (seededUnit(monthSeed * 31 + day) - 0.5) * 0.06;
  const monthRange = Math.max(0, cfg.monthlyMax - cfg.monthlyMin);
  const monthly = Math.round(
    cfg.monthlyMin +
      monthRange * Math.min(1, Math.max(0.06, monthProgress * 0.9 + 0.06 + monthJitter))
  );

  // Live active visitors strongly follows Asia day/night wave + gentle 15-second breathing jitter
  const liveBucket = Math.floor(nowMs / 15000);
  const liveNoise = seededUnit(liveBucket) * 0.65 + seededUnit(liveBucket - 1) * 0.35;
  const liveRange = Math.max(0, cfg.liveMax - cfg.liveMin);
  const liveWave = Math.min(
    1,
    Math.max(0, asiaCurve * 0.82 + liveNoise * 0.24 - 0.06 + (asiaCurve > 0.9 ? 0.06 * liveNoise : 0))
  );
  const live = Math.round(cfg.liveMin + liveRange * liveWave);

  return {
    monthly: Math.max(0, monthly),
    daily: Math.max(0, daily),
    live: Math.max(1, live),
  };
}

export async function loadAutomationConfig(): Promise<AutomationConfig> {
  try {
    const snap = await getDoc(AUTOMATION_DOC_REF());
    if (!snap.exists()) return { ...DEFAULT_AUTOMATION_CONFIG };
    const d = snap.data() as Record<string, unknown>;
    return {
      enabled: Boolean(d.enabled),
      minIntervalMins:
        typeof d.minIntervalMins === 'number' && d.minIntervalMins >= 15
          ? d.minIntervalMins
          : DEFAULT_AUTOMATION_CONFIG.minIntervalMins,
      maxIntervalMins:
        typeof d.maxIntervalMins === 'number' && d.maxIntervalMins >= 30
          ? d.maxIntervalMins
          : DEFAULT_AUTOMATION_CONFIG.maxIntervalMins,
      maxPending:
        typeof d.maxPending === 'number' && d.maxPending >= 1 && d.maxPending <= 20
          ? Math.round(d.maxPending)
          : DEFAULT_AUTOMATION_CONFIG.maxPending,
      targetEmail:
        typeof d.targetEmail === 'string' && d.targetEmail.trim()
          ? normalizeEmail(d.targetEmail)
          : 'all',
      lastGeneratedAt: typeof d.lastGeneratedAt === 'string' ? d.lastGeneratedAt : '',
      nextDueAt: typeof d.nextDueAt === 'number' ? d.nextDueAt : 0,
      updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
    };
  } catch {
    return { ...DEFAULT_AUTOMATION_CONFIG };
  }
}

export function pickNextIntervalMs(minMins: number, maxMins: number): number {
  const lo = Math.max(15, Math.min(minMins, maxMins));
  const hi = Math.max(lo, maxMins);
  const mins = lo + Math.random() * (hi - lo);
  // Add small organic jitter so intervals feel natural
  return Math.round(mins * 60 * 1000);
}

export async function saveAutomationConfig(
  cfg: Partial<AutomationConfig> & { enabled: boolean }
): Promise<AutomationConfig> {
  const minMins = Math.max(15, Math.round(cfg.minIntervalMins ?? DEFAULT_AUTOMATION_CONFIG.minIntervalMins));
  const maxMins = Math.max(minMins, Math.round(cfg.maxIntervalMins ?? DEFAULT_AUTOMATION_CONFIG.maxIntervalMins));
  const next: AutomationConfig = {
    enabled: cfg.enabled,
    minIntervalMins: minMins,
    maxIntervalMins: maxMins,
    maxPending: Math.max(1, Math.min(20, Math.round(cfg.maxPending ?? DEFAULT_AUTOMATION_CONFIG.maxPending))),
    targetEmail: cfg.targetEmail ? normalizeEmail(cfg.targetEmail) : 'all',
    lastGeneratedAt: cfg.lastGeneratedAt ?? '',
    nextDueAt: cfg.enabled
      ? cfg.nextDueAt && cfg.nextDueAt > Date.now()
        ? cfg.nextDueAt
        : Date.now() + pickNextIntervalMs(minMins, maxMins)
      : 0,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(AUTOMATION_DOC_REF(), next, { merge: true });
  return next;
}

export function subscribeAdminTasks(
  onChange: (tasks: AdminTask[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'adminTasks'),
    (snap) => {
      const list: AdminTask[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const status: AdminTaskStatus =
          d.status === 'accepted'
            ? 'accepted'
            : d.status === 'dismissed'
            ? 'dismissed'
            : 'pending';
        const priority: AdminTaskPriority =
          d.priority === 'high' ? 'high' : d.priority === 'low' ? 'low' : 'normal';
        list.push({
          id: docSnap.id,
          type: (typeof d.type === 'string' ? d.type : 'custom') as AdminTaskType,
          title: typeof d.title === 'string' ? d.title : 'Review task',
          description: typeof d.description === 'string' ? d.description : '',
          priority,
          status,
          ...(typeof d.gameId === 'number' ? { gameId: d.gameId } : {}),
          ...(typeof d.gameTitle === 'string' && d.gameTitle ? { gameTitle: d.gameTitle } : {}),
          targetEmail:
            typeof d.targetEmail === 'string' && d.targetEmail.trim()
              ? normalizeEmail(d.targetEmail)
              : 'all',
          source: d.source === 'auto' ? 'auto' : 'manual',
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
          ...(typeof d.handledBy === 'string' && d.handledBy ? { handledBy: d.handledBy } : {}),
          ...(typeof d.handledAt === 'string' && d.handledAt ? { handledAt: d.handledAt } : {}),
          ...(typeof d.resolutionNote === 'string' && d.resolutionNote
            ? { resolutionNote: d.resolutionNote }
            : {}),
        });
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onChange(list);
    },
    () => {
      // Ignore quietly if rules haven't been deployed yet
    }
  );
}

interface TaskTemplate {
  type: AdminTaskType;
  priority: AdminTaskPriority;
  build: (gameTitle: string, sizeText?: string, buildText?: string) => {
    title: string;
    description: string;
  };
}

const REALISTIC_TASK_TEMPLATES: TaskTemplate[] = [
  {
    type: 'mirror_check',
    priority: 'normal',
    build: (title) => ({
      title: `Verify download mirror for ${title}`,
      description: `Confirm the primary download link for ${title} responds cleanly without redirect errors and approve once checked.`,
    }),
  },
  {
    type: 'speed_review',
    priority: 'high',
    build: (title) => ({
      title: `Check mirror speed alert — ${title}`,
      description: `Multiple recent visitors experienced slower download handshake times on ${title}. Verify mirror availability and mark reviewed.`,
    }),
  },
  {
    type: 'cover_audit',
    priority: 'low',
    build: (title) => ({
      title: `Review cover & card layout for ${title}`,
      description: `Ensure the poster art for ${title} loads sharply across mobile and desktop grids with no cropping issues.`,
    }),
  },
  {
    type: 'specs_check',
    priority: 'normal',
    build: (title, sizeText, buildText) => ({
      title: `Confirm PC requirements — ${title}`,
      description: `Cross-check the listed package size${sizeText ? ` (${sizeText})` : ''}${buildText ? ` and build ${buildText}` : ''} against the details tab before accepting.`,
    }),
  },
  {
    type: 'pricing_review',
    priority: 'normal',
    build: (title) => ({
      title: `Audit catalogue tag & visibility — ${title}`,
      description: `Confirm ${title} appears in the correct size tier, franchise collection, and search results, then accept to clear.`,
    }),
  },
  {
    type: 'feedback_check',
    priority: 'low',
    build: (title) => ({
      title: `Review recent visitor feedback — ${title}`,
      description: `Do a quick spot-check on comments and ratings for ${title} to ensure everything looks healthy and accurate.`,
    }),
  },
];

function makeTaskId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildRealisticTaskDoc(
  games: Game[],
  targetEmail: string,
  createdAtIso: string,
  usedGameIds: Set<number>,
  usedTemplateIdx: Set<number>,
  source: 'auto' | 'manual'
): AdminTask {
  let game: Game | undefined;
  if (games.length > 0) {
    const candidates = games.filter((g) => !usedGameIds.has(g.id));
    const pool = candidates.length > 0 ? candidates : games;
    game = pool[Math.floor(Math.random() * pool.length)];
    usedGameIds.add(game.id);
  }

  const tplPool = REALISTIC_TASK_TEMPLATES.map((tpl, i) => ({ tpl, i })).filter(
    (x) => !usedTemplateIdx.has(x.i)
  );
  const chosen =
    tplPool.length > 0
      ? tplPool[Math.floor(Math.random() * tplPool.length)]
      : {
          tpl: REALISTIC_TASK_TEMPLATES[
            Math.floor(Math.random() * REALISTIC_TASK_TEMPLATES.length)
          ],
          i: 0,
        };
  usedTemplateIdx.add(chosen.i);

  const gameTitle = game?.title || 'Featured PC Release';
  const copy = chosen.tpl.build(gameTitle, game?.size, game?.build);
  const id = makeTaskId(source === 'auto' ? 'atask' : 'mtask');

  return {
    id,
    type: chosen.tpl.type,
    title: copy.title,
    description: copy.description,
    priority: chosen.tpl.priority,
    status: 'pending',
    ...(game ? { gameId: game.id, gameTitle: game.title } : {}),
    targetEmail: targetEmail ? normalizeEmail(targetEmail) : 'all',
    source,
    createdAt: createdAtIso,
  };
}

export async function generateTasksBatch(
  games: Game[],
  count: number,
  targetEmail: string,
  spreadHours: number,
  source: 'auto' | 'manual'
): Promise<AdminTask[]> {
  const safeCount = Math.max(1, Math.min(6, Math.round(count)));
  const usedGameIds = new Set<number>();
  const usedTplIdx = new Set<number>();
  const now = Date.now();
  const created: AdminTask[] = [];

  for (let i = 0; i < safeCount; i++) {
    const offsetMs =
      spreadHours > 0
        ? Math.round(
            ((spreadHours * 60 * 60 * 1000) / safeCount) * (i + Math.random() * 0.65)
          )
        : i * 180000;
    const ts = new Date(Math.max(0, now - offsetMs)).toISOString();
    const task = buildRealisticTaskDoc(
      games,
      targetEmail,
      ts,
      usedGameIds,
      usedTplIdx,
      source
    );
    await setDoc(doc(db, 'adminTasks', task.id), task);
    created.push(task);
  }
  return created;
}

export async function createCustomTask(input: {
  title: string;
  description: string;
  priority: AdminTaskPriority;
  targetEmail: string;
  game?: Game | null;
}): Promise<AdminTask> {
  const title = input.title.trim();
  if (!title) throw new Error('Task title is required.');
  const id = makeTaskId('ctask');
  const task: AdminTask = {
    id,
    type: 'custom',
    title,
    description: input.description.trim(),
    priority: input.priority,
    status: 'pending',
    ...(input.game ? { gameId: input.game.id, gameTitle: input.game.title } : {}),
    targetEmail: input.targetEmail ? normalizeEmail(input.targetEmail) : 'all',
    source: 'manual',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'adminTasks', id), task);
  return task;
}

/**
 * Checks whether automated tasks fell due while admins were away and generates a natural
 * backlog (capped at maxPending so it always looks authentic and never spams).
 */
export async function runAutomationCatchUp(
  config: AutomationConfig,
  existingTasks: AdminTask[],
  games: Game[]
): Promise<{ generated: number; nextConfig: AutomationConfig }> {
  if (!config.enabled || games.length === 0) {
    return { generated: 0, nextConfig: config };
  }
  const now = Date.now();
  const dueAt = config.nextDueAt || now;
  if (now < dueAt) {
    return { generated: 0, nextConfig: config };
  }

  const pendingCount = existingTasks.filter(
    (t) =>
      t.status === 'pending' &&
      (config.targetEmail === 'all' || t.targetEmail === config.targetEmail)
  ).length;

  const capacity = Math.max(0, config.maxPending - pendingCount);
  const avgIntervalMs = Math.max(
    15 * 60 * 1000,
    ((config.minIntervalMins + config.maxIntervalMins) / 2) * 60 * 1000
  );
  const elapsedIntervals = Math.max(1, Math.floor((now - dueAt) / avgIntervalMs) + 1);
  const toCreate = Math.min(capacity, Math.min(5, elapsedIntervals));

  if (toCreate > 0) {
    const spreadHours = Math.max(
      0.5,
      Math.min(36, (now - dueAt) / (60 * 60 * 1000) + toCreate * 0.45)
    );
    await generateTasksBatch(games, toCreate, config.targetEmail, spreadHours, 'auto');
  }

  const nextDueAt = now + pickNextIntervalMs(config.minIntervalMins, config.maxIntervalMins);
  const lastGeneratedAt = toCreate > 0 ? new Date().toISOString() : config.lastGeneratedAt;
  try {
    await updateDoc(AUTOMATION_DOC_REF(), {
      lastGeneratedAt,
      nextDueAt,
    });
  } catch {
    // Ignore silently if rules not updated yet
  }

  return {
    generated: toCreate,
    nextConfig: {
      ...config,
      lastGeneratedAt,
      nextDueAt,
    },
  };
}

export async function resolveAdminTask(
  taskId: string,
  status: 'accepted' | 'dismissed',
  handlerEmail: string,
  resolutionNote?: string
): Promise<void> {
  await updateDoc(doc(db, 'adminTasks', taskId), {
    status,
    handledBy: normalizeEmail(handlerEmail),
    handledAt: new Date().toISOString(),
    ...(resolutionNote?.trim() ? { resolutionNote: resolutionNote.trim() } : {}),
  });
}

export async function deleteAdminTask(taskId: string): Promise<void> {
  await deleteDoc(doc(db, 'adminTasks', taskId));
}
