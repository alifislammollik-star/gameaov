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

function mapAdminMembersSnapshot(
  forEach: (cb: (id: string, data: Record<string, unknown>) => void) => void
): AdminMember[] {
  const byEmail = new Map<string, { member: AdminMember; canonical: boolean }>();
  forEach((docId, d) => {
    const email = normalizeEmail(typeof d.email === 'string' ? d.email : docId);
    if (!email || email === OWNER_EMAIL.toLowerCase()) return;
    const canonical = docId === email;
    const member: AdminMember = {
      email,
      label: typeof d.label === 'string' ? d.label : 'Admin',
      enabled: d.enabled !== false,
      addedBy: typeof d.addedBy === 'string' ? d.addedBy : OWNER_EMAIL,
      addedAt: typeof d.addedAt === 'string' ? d.addedAt : '',
    };
    const prev = byEmail.get(email);
    if (!prev || (canonical && !prev.canonical)) {
      byEmail.set(email, { member, canonical });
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

export async function removeAdminMember(email: string): Promise<void> {
  const clean = normalizeEmail(email);
  if (!clean || clean === OWNER_EMAIL.toLowerCase()) {
    throw new Error('Owner account cannot be removed.');
  }
  await deleteDoc(doc(db, 'adminEmails', clean));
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
