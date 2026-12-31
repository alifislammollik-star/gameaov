/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Gamepad2,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleGoogleRedirectResult,
  isAdminUser,
  isOwnerUser,
  sendVerificationEmail,
  signOutUser,
} from './lib/firebase';
import {
  DEFAULT_AUTOMATION_CONFIG,
  DEFAULT_VISITOR_CONFIG,
  loadAutomationConfig,
  runAutomationCatchUp,
  subscribeAdminMembers,
  subscribeAdminTasks,
  subscribeCurrentAdminMember,
  subscribeVisitorStatsConfig,
  type AdminMember,
  type AdminTask,
  type AutomationConfig,
  type VisitorStatsConfig,
} from './lib/team';
import {
  capturePendingReferralFromUrl,
  claimPendingReferralSignup,
  makeReferralCode,
  recordReferralVisitClick,
  subscribeAllReferrals,
  subscribeAllUsersDirectory,
  subscribeMyReferral,
  syncOwnReferralDoc,
  type DirectoryUser,
  type ReferralDoc,
} from './lib/referrals';
import {
  deleteGameReport,
  loadAllGameStatsSummary,
  loadAllReports,
  loadUserProfile,
  loadUserSavedIds,
  resolveEffectiveName,
  saveUserSavedIds,
  setReportStatus,
  type GameReport,
  type GameStats,
  type GameStatsSummary,
  type UserProfile,
} from './lib/community';
import {
  readCachedShowcaseConfig,
  saveShowcaseConfig,
  subscribeShowcaseConfig,
  type ShowcaseConfig,
} from './lib/showcase';
import { syncSitemapIndexDoc } from './lib/sitemapSync';
import {
  loadPaymentConfig,
  markAllNotificationsRead,
  markNotificationRead,
  savePaymentConfig,
  saveProtectedGameLinks,
  subscribeAllPaymentRequests,
  subscribeUserNotifications,
  subscribeUserUnlocks,
  type PaymentMethod,
  type PaymentRequest,
  type UserNotification,
} from './lib/payments';
import {
  getTranslations,
  LANG_STORAGE_KEY,
  readStoredLang,
  SUPPORTED_LANGUAGES,
  type LangCode,
} from './utils/i18n';
import {
  ACCENT_STORAGE_KEY,
  BG_ANIM_STORAGE_KEY,
  calculateSolarCycle,
  GEO_ASKED_STORAGE_KEY,
  GEO_COORDS_STORAGE_KEY,
  readStoredAccentTheme,
  readStoredBgAnimation,
  readStoredGeoCoords,
  readStoredSkyPrefs,
  readStoredThemeMode,
  SKY_PREFS_STORAGE_KEY,
  THEME_MODE_STORAGE_KEY,
  type AccentThemeId,
  type BgAnimationId,
  type GeoCoords,
  type SkyLayerPrefs,
  type ThemeMode,
} from './utils/theme';
import type {
  ActiveTab,
  BackupGameRecord,
  CollectionGroup,
  Game,
  GameDetails,
  GameRequest,
  SizeFilter,
  SortOption,
} from './types/game';
import {
  buildCollections,
  formatNumber,
  getTopGames,
  matchesSize,
  smartSearchGames,
  sortGames,
} from './utils/catalog';
import { buildCatalogDisplayItems, type CatalogDisplayItem } from './utils/series';
import { AnimatedBackground } from './components/AnimatedBackground';
import { Navbar } from './components/Navbar';
import { FeaturedHero } from './components/FeaturedHero';
import { GameCard } from './components/GameCard';
import { SeriesCard } from './components/SeriesCard';
import { GameModal } from './components/GameModal';
import { AdminModal, type AdminTab } from './components/AdminModal';
import { AuthModal } from './components/AuthModal';
import { ProfileModal } from './components/ProfileModal';
import { ThemeModal } from './components/ThemeModal';
import { CollectionsView } from './components/CollectionsView';
import { OnlineGamesView } from './components/OnlineGamesView';
import { RequestView } from './components/RequestView';
import { SearchModal } from './components/SearchModal';
import { IntroSplash } from './components/IntroSplash';
import { GameAovBrand } from './components/BrandLogos';

const INITIAL_VISIBLE = 36;
const LOAD_MORE_STEP = 24;
const SAVED_STORAGE_KEY = 'gv_saved_games_v1';
const REQUESTS_STORAGE_KEY = 'gv_game_requests_v1';
const CATALOG_CACHE_KEY = 'gv_catalog_cache_v2';

type FirestoreGameDoc = Game &
  Omit<Partial<BackupGameRecord>, 'isBackup'> & {
    isBackup?: boolean;
    deletedAt?: string;
    serial?: number;
    updatedAt?: string;
  };

function readStorageArray<T>(key: string, legacyKey?: string): T[] {
  try {
    const raw = localStorage.getItem(key) ?? (legacyKey ? localStorage.getItem(legacyKey) : null);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function hashDocIdToPositiveInt(docId: string): number {
  let hash = 0;
  for (let i = 0; i < docId.length; i++) {
    hash = (hash * 31 + docId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) + 100000;
}

function toGameRecord(docId: string, d: FirestoreGameDoc): Game | null {
  if (!d || !d.title) return null;
  const rawId: unknown = d.id;
  let id: number;
  if (typeof rawId === 'number' && !Number.isNaN(rawId)) {
    id = rawId;
  } else if (typeof rawId === 'string' && rawId.trim() !== '' && !Number.isNaN(Number(rawId))) {
    id = Number(rawId);
  } else if (docId.trim() !== '' && !Number.isNaN(Number(docId))) {
    id = Number(docId);
  } else {
    id = hashDocIdToPositiveInt(docId);
  }
  const links = Array.isArray(d.links)
    ? d.links.filter((l) => l && typeof l.url === 'string' && l.url.trim().length > 0)
    : [];
  const sizeStr = String(d.size || '');
  let sizeMB = typeof d.sizeMB === 'number' && !Number.isNaN(d.sizeMB) ? d.sizeMB : 0;
  if (sizeMB <= 0 && sizeStr) {
    const m = sizeStr.trim().toUpperCase().match(/([\d.]+)\s*(TB|GB|MB)?/);
    if (m) {
      const val = Number(m[1]);
      if (!Number.isNaN(val)) {
        const unit = m[2] || 'GB';
        sizeMB = unit === 'TB' ? Math.round(val * 1024 * 1024) : unit === 'MB' ? Math.round(val) : Math.round(val * 1024);
      }
    }
  }
  const isPremium = Boolean(d.isPremium);
  return {
    id,
    page: typeof d.page === 'number' ? d.page : 1,
    title: String(d.title),
    size: sizeStr,
    sizeMB,
    build: String(d.build || ''),
    pageUrl: String(d.pageUrl || ''),
    imageUrl: String(d.imageUrl || ''),
    links,
    isCustom: Boolean(d.isCustom),
    ...(isPremium ? { isPremium: true } : {}),
    ...(typeof d.price === 'number' && !Number.isNaN(d.price) && d.price > 0
      ? { price: d.price }
      : {}),
    ...(typeof d.currency === 'string' && d.currency.trim()
      ? { currency: d.currency.trim() }
      : {}),
    ...(typeof d.paymentNote === 'string' && d.paymentNote.trim()
      ? { paymentNote: d.paymentNote.trim() }
      : {}),
    ...(typeof d.mirrorCount === 'number' && !Number.isNaN(d.mirrorCount)
      ? { mirrorCount: d.mirrorCount }
      : {}),
  };
}

function extractEmbeddedDetails(d: FirestoreGameDoc): GameDetails | null {
  if (!d.description && !d.minSpecs && !d.recSpecs) return null;
  const fallbackSpecs = {
    os: 'Windows 10 64-bit',
    processor: 'Intel Core i5 / AMD Ryzen 5',
    memory: '8 GB RAM',
    graphics: 'DirectX 11 compatible GPU',
    directx: 'Version 11',
    storage: '20 GB available space',
  };
  return {
    description: String(d.description || ''),
    genre: String(d.genre || ''),
    developer: String(d.developer || ''),
    publisher: String(d.publisher || ''),
    releaseYear: String(d.releaseYear || ''),
    mode: String(d.mode || 'Single-player'),
    highlights: Array.isArray(d.highlights) ? d.highlights.map(String).filter(Boolean) : [],
    minSpecs: d.minSpecs ?? fallbackSpecs,
    recSpecs: d.recSpecs ?? fallbackSpecs,
    verifiedOnline: Boolean(d.verifiedOnline),
    sources: Array.isArray(d.sources) ? d.sources : [],
    updatedAt: d.updatedAt || d.backedUpAt,
  };
}

const QUICK_SIZE_FILTERS: { id: SizeFilter; label: string }[] = [
  { id: 'all', label: 'All Games' },
  { id: '50-plus', label: 'AAA · 50 GB+' },
  { id: '15-50', label: '15–50 GB' },
  { id: '2-15', label: '2–15 GB' },
  { id: 'under-2', label: 'Compact <2 GB' },
];

type ParsedRoute =
  | { type: 'tab'; tab: ActiveTab }
  | { type: 'collection'; slug: string }
  | { type: 'game'; gameId: number };

function slugifyRoute(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function buildBasePath(tab: ActiveTab, col: CollectionGroup | null): string {
  if (col) {
    const colSlug = slugifyRoute(col.name || col.id) || col.id;
    return `/collections/${colSlug}`;
  }
  if (tab === 'top') return '/top';
  if (tab === 'online') return '/online';
  if (tab === 'collections') return '/collections';
  if (tab === 'saved') return '/saved';
  if (tab === 'request') return '/request';
  return '/';
}

function buildGamePath(game: Game): string {
  const slug = slugifyRoute(game.title);
  return slug ? `/game/${game.id}-${slug}` : `/game/${game.id}`;
}

function parseRoute(pathname: string, search: string): ParsedRoute {
  const params = new URLSearchParams(search);
  const queryGame = params.get('game');
  if (queryGame && /^\d+$/.test(queryGame)) {
    return { type: 'game', gameId: Number(queryGame) };
  }

  const clean = pathname.replace(/\/+$/, '') || '/';
  const gameMatch = clean.match(/^\/game\/(\d+)(?:-[^/]*)?$/i);
  if (gameMatch) {
    return { type: 'game', gameId: Number(gameMatch[1]) };
  }

  const colMatch = clean.match(/^\/collections\/([^/]+)$/i);
  if (colMatch) {
    return { type: 'collection', slug: decodeURIComponent(colMatch[1]).toLowerCase() };
  }

  if (clean === '/top') return { type: 'tab', tab: 'top' };
  if (clean === '/online') return { type: 'tab', tab: 'online' };
  if (clean === '/collections') return { type: 'tab', tab: 'collections' };
  if (clean === '/saved') return { type: 'tab', tab: 'saved' };
  if (clean === '/request') return { type: 'tab', tab: 'request' };
  return { type: 'tab', tab: 'games' };
}

function writeHistoryPath(path: string, mode: 'push' | 'replace' = 'push', state?: Record<string, unknown>) {
  try {
    const current = window.location.pathname + window.location.search;
    if (mode === 'push' && current === path) return;
    if (mode === 'push') {
      window.history.pushState(state ?? { gvPath: path }, '', path);
    } else {
      window.history.replaceState(state ?? { gvPath: path }, '', path);
    }
  } catch {
    // Ignore restricted history contexts
  }
}

export default function App() {
  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') return { type: 'tab', tab: 'games' } as ParsedRoute;
    return parseRoute(window.location.pathname, window.location.search);
  }, []);
  const pendingDeepLinkRef = useRef<ParsedRoute | null>(
    initialRoute.type === 'game' || initialRoute.type === 'collection' ? initialRoute : null
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    initialRoute.type === 'tab' ? initialRoute.tab : 'games'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOption, setSortOption] = useState<SortOption>('latest');
  const [sizeFilter, setSizeFilter] = useState<SizeFilter>('all');
  const [groupSeries, setGroupSeries] = useState<boolean>(true);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE);
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);
  const [selectedCollection, setSelectedCollection] = useState<CollectionGroup | null>(null);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchModalQuery, setSearchModalQuery] = useState('');
  const [gameOpenedFromSearch, setGameOpenedFromSearch] = useState(false);
  const [showIntro, setShowIntro] = useState(true);

  // Firebase Auth & Live Firestore Library
  const [user, setUser] = useState<User | null>(null);
  const [gamesEntries, setGamesEntries] = useState<{ game: Game; serial: number }[]>([]);
  const [deletedEntries, setDeletedEntries] = useState<FirestoreGameDoc[]>([]);
  const [gamesLoading, setGamesLoading] = useState(true);
  const [gamesLoadError, setGamesLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [detailsCache, setDetailsCache] = useState<Record<number, GameDetails>>({});
  const [verifiedIdsSet, setVerifiedIdsSet] = useState<Set<number>>(() => new Set());
  const [statsMap, setStatsMap] = useState<Record<number, GameStatsSummary>>({});
  const [rankingStatsMap, setRankingStatsMap] = useState<Record<number, GameStatsSummary>>({});

  // Admin, Profile, Theme & Auth Modal state
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>('upload');
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [editingDetails, setEditingDetails] = useState<GameDetails | null>(null);
  const [reports, setReports] = useState<GameReport[]>([]);
  const [showcaseConfig, setShowcaseConfig] = useState<ShowcaseConfig>(() =>
    readCachedShowcaseConfig()
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [unlockedGameIds, setUnlockedGameIds] = useState<Set<number>>(() => new Set());
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [delegatedAdminAllowed, setDelegatedAdminAllowed] = useState(false);
  const [pendingAdminVerify, setPendingAdminVerify] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [adminMembers, setAdminMembers] = useState<AdminMember[]>([]);
  const [currentAdminMember, setCurrentAdminMember] = useState<AdminMember | null>(null);
  const [adminTasks, setAdminTasks] = useState<AdminTask[]>([]);
  const [adminTasksLoaded, setAdminTasksLoaded] = useState(false);
  const [automationConfig, setAutomationConfig] = useState<AutomationConfig>(() => ({
    ...DEFAULT_AUTOMATION_CONFIG,
  }));
  const [visitorConfig, setVisitorConfig] = useState<VisitorStatsConfig>(() => ({
    ...DEFAULT_VISITOR_CONFIG,
  }));
  const [myReferralDoc, setMyReferralDoc] = useState<ReferralDoc | null>(null);
  const [allReferrals, setAllReferrals] = useState<ReferralDoc[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const catchUpRanRef = useRef<string | null>(null);

  // Language Translator (English default)
  const [lang, setLang] = useState<LangCode>(() => readStoredLang());
  const t = useMemo(() => getTranslations(lang), [lang]);

  // Toast message
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const loadMoreRef = useRef<HTMLDivElement>(null);
  const prevUidRef = useRef<string | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const savedScrollYRef = useRef<number>(0);
  const restoringFromPopRef = useRef<boolean>(false);
  const tabScrollYRef = useRef<Record<string, number>>({});
  const tabVisibleCountRef = useRef<Record<string, number>>({});
  const pendingScrollRestoreRef = useRef<{ key: string; y: number } | null>(null);
  const preserveRevealRef = useRef<boolean>(false);
  const statsMapRef = useRef<Record<number, GameStatsSummary>>({});
  statsMapRef.current = statsMap;

  const isOwner = useMemo(() => isOwnerUser(user), [user]);
  const isAdmin = useMemo(
    () => isAdminUser(user, delegatedAdminAllowed),
    [user, delegatedAdminAllowed]
  );
  const myReferralCode = useMemo(() => (user ? makeReferralCode(user.uid) : ''), [user]);
  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
  );
  const pendingPaymentsCount = useMemo(
    () => paymentRequests.filter((r) => r.status === 'pending').length,
    [paymentRequests]
  );
  const pendingTasksCount = useMemo(() => {
    const cleanEmail = (user?.email || '').trim().toLowerCase();
    return adminTasks.filter(
      (t) =>
        t.status === 'pending' &&
        (isOwner || t.targetEmail === 'all' || (cleanEmail && t.targetEmail === cleanEmail))
    ).length;
  }, [adminTasks, isOwner, user?.email]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    const meta = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
    document.documentElement.lang = meta?.htmlLang ?? lang;
    document.documentElement.dir = meta?.dir ?? 'ltr';
  }, [lang]);

  const showToast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ text, kind });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3400);
  }, []);

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readStoredThemeMode());
  const [geoCoords, setGeoCoords] = useState<GeoCoords | null>(() => readStoredGeoCoords());
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoStatusMsg, setGeoStatusMsg] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [skyPrefs, setSkyPrefs] = useState<SkyLayerPrefs>(() => readStoredSkyPrefs());
  const [accentTheme, setAccentTheme] = useState<AccentThemeId>(() => readStoredAccentTheme());
  const [bgAnimation, setBgAnimation] = useState<BgAnimationId>(() => readStoredBgAnimation());

  const solarInfo = useMemo(() => calculateSolarCycle(nowTick, geoCoords), [nowTick, geoCoords]);
  const isDark = themeMode === 'auto' ? !solarInfo.isDaytime : themeMode === 'dark';

  const requestUserLocation = useCallback((silent = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (!silent) setGeoStatusMsg('Location not supported');
      return;
    }
    try {
      localStorage.setItem(GEO_ASKED_STORAGE_KEY, '1');
    } catch {
      // Ignore storage issues
    }
    setGeoBusy(true);
    if (!silent) setGeoStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: GeoCoords = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          updatedAt: Date.now(),
        };
        setGeoCoords(next);
        setNowTick(new Date());
        setGeoBusy(false);
        setGeoStatusMsg(silent ? null : 'Synced');
        try {
          localStorage.setItem(GEO_COORDS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage issues
        }
      },
      () => {
        setGeoBusy(false);
        if (!silent) setGeoStatusMsg('Permission denied — using device time');
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 3600000 }
    );
  }, []);

  const [savedIds, setSavedIds] = useState<number[]>(() =>
    readStorageArray<unknown>(SAVED_STORAGE_KEY, 'cc_saved_games_v1').filter(
      (n): n is number => typeof n === 'number'
    )
  );

  const [requests, setRequests] = useState<GameRequest[]>(() =>
    readStorageArray<GameRequest>(REQUESTS_STORAGE_KEY, 'cc_game_requests_v1')
  );

  // Listen to Firebase Auth state & complete any redirect sign-in
  useEffect(() => {
    handleGoogleRedirectResult().then((res) => {
      if (res?.user) {
        if (isAdminUser(res.user)) {
          showToast('Signed in as Admin.');
        } else {
          showToast(`Signed in as ${res.user.displayName || res.user.email}.`);
        }
      }
    });
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      const prevUid = prevUidRef.current;
      const nextUid = nextUser?.uid ?? null;
      prevUidRef.current = nextUid;
      setUser(nextUser);

      // Account signed out -> wipe profile & in-memory/local guest saves so they never leak
      if (!nextUser) {
        setUserProfile(null);
        setProfileOpen(false);
        if (prevUid) {
          setSavedIds([]);
          try {
            localStorage.removeItem(SAVED_STORAGE_KEY);
            localStorage.removeItem('cc_saved_games_v1');
          } catch {
            // Ignore storage errors
          }
        }
        return;
      }

      // Signed in (fresh login or restored session) -> load profile + sync guest saves into account
      if (prevUid !== nextUid) {
        loadUserProfile(nextUser.uid)
          .then((profile) => {
            setUserProfile(profile);
          })
          .catch(() => {
            setUserProfile(null);
          });

        const guestIds = readStorageArray<unknown>(SAVED_STORAGE_KEY, 'cc_saved_games_v1').filter(
          (n): n is number => typeof n === 'number' && !Number.isNaN(n)
        );
        try {
          const cloudIds = await loadUserSavedIds(nextUser.uid);
          const mergedSet = new Set<number>(cloudIds);
          let hasNewGuestItems = false;
          for (const gid of guestIds) {
            if (!mergedSet.has(gid)) {
              mergedSet.add(gid);
              hasNewGuestItems = true;
            }
          }
          const merged = Array.from(mergedSet);
          if (hasNewGuestItems) {
            await saveUserSavedIds(nextUser.uid, merged, nextUser.email);
            showToast('Saved games synced to your account.');
          }
          setSavedIds(merged);
          try {
            localStorage.removeItem(SAVED_STORAGE_KEY);
            localStorage.removeItem('cc_saved_games_v1');
          } catch {
            // Ignore storage errors
          }
        } catch {
          // Fallback to guest saves locally if Firestore rules aren't published yet
          if (guestIds.length > 0) setSavedIds(guestIds);
        }
      }
    });
    return () => unsub();
  }, [showToast]);

  // Capture any ?ref= referral code on landing and track one click per session
  useEffect(() => {
    const code = capturePendingReferralFromUrl();
    if (code) {
      recordReferralVisitClick(code).catch(() => {});
    }
  }, []);

  // Listen to signed-in user's own referral stats & keep referral metadata synced
  useEffect(() => {
    if (!user) {
      setMyReferralDoc(null);
      return;
    }
    const code = makeReferralCode(user.uid);
    const name = resolveEffectiveName(user, userProfile);
    syncOwnReferralDoc(user, name, isAdmin).catch(() => {});
    claimPendingReferralSignup(user).catch(() => {});
    const unsub = subscribeMyReferral(code, (docData) => {
      setMyReferralDoc(docData);
    });
    return () => {
      unsub();
    };
  }, [user, userProfile, isAdmin]);

  const writeCatalogCache = useCallback((entries: { game: Game; serial: number }[]) => {
    try {
      localStorage.setItem(
        CATALOG_CACHE_KEY,
        JSON.stringify({ savedAt: Date.now(), entries })
      );
    } catch {
      // Ignore quota errors on restricted devices
    }
  }, []);

  // Show cached entries immediately if available; skip redundant full-collection reads when cache is fresh
  useEffect(() => {
    let active = true;
    let hasCachedPlaceholder = false;
    let cacheIsFresh = false;
    const CATALOG_CACHE_TTL_MS = 30 * 60 * 1000;

    if (retryTick === 0) {
      try {
        const raw = localStorage.getItem(CATALOG_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            savedAt?: number;
            entries?: { game: Game; serial: number }[];
          };
          if (Array.isArray(parsed.entries) && parsed.entries.length > 0) {
            hasCachedPlaceholder = true;
            cacheIsFresh =
              typeof parsed.savedAt === 'number' &&
              Date.now() - parsed.savedAt < CATALOG_CACHE_TTL_MS;
            setGamesEntries(parsed.entries);
            setGamesLoading(false);
            setGamesLoadError(null);
          }
        }
      } catch {
        // Ignore corrupt cache and fetch live
      }
    }

    // Always sync live showcase photos (Owner + Admin) & payment config even when catalog cache is fresh
    const unsubShowcase = subscribeShowcaseConfig((cfg) => {
      if (active) setShowcaseConfig(cfg);
    });
    loadPaymentConfig()
      .then((cfg) => {
        if (active) setPaymentMethods(cfg.methods);
      })
      .catch(() => {});

    // Always load lightweight community stats (downloads/likes/ratings) even when catalog cache is fresh
    loadAllGameStatsSummary()
      .then((statsSummary) => {
        if (!active) return;
        setStatsMap(statsSummary);
        setRankingStatsMap(statsSummary);
      })
      .catch(() => {});

    if (cacheIsFresh) {
      return () => {
        active = false;
        unsubShowcase();
      };
    }

    const loadCatalog = async () => {
      if (!hasCachedPlaceholder) {
        setGamesLoading(true);
      }
      setGamesLoadError(null);
      try {
        const snap = await getDocs(collection(db, 'games'));
        if (!active) return;

        const nextEntries: { game: Game; serial: number }[] = [];
        const embeddedDetails: Record<number, GameDetails> = {};
        const nextVerified = new Set<number>();

        snap.forEach((docSnap) => {
          const data = docSnap.data() as FirestoreGameDoc;
          const game = toGameRecord(docSnap.id, data);
          if (!game) return;
          const serial =
            typeof data.serial === 'number' && !Number.isNaN(data.serial)
              ? data.serial
              : game.id;
          nextEntries.push({ game, serial });

          const details = extractEmbeddedDetails(data);
          if (details) {
            embeddedDetails[game.id] = details;
            if (details.verifiedOnline) nextVerified.add(game.id);
          }
        });

        nextEntries.sort((a, b) => {
          const aNew = a.game.isCustom && a.serial === a.game.id ? 1 : 0;
          const bNew = b.game.isCustom && b.serial === b.game.id ? 1 : 0;
          if (aNew !== bNew) return bNew - aNew;
          if (aNew && bNew) return b.game.id - a.game.id;
          if (a.serial !== b.serial) return a.serial - b.serial;
          return a.game.id - b.game.id;
        });

        setGamesEntries(nextEntries);
        writeCatalogCache(nextEntries);
        setDetailsCache((prev) => ({ ...embeddedDetails, ...prev }));
        if (nextVerified.size > 0) {
          setVerifiedIdsSet((prev) => {
            const merged = new Set(prev);
            nextVerified.forEach((id) => merged.add(id));
            return merged;
          });
        }
      } catch (err) {
        if (!active) return;
        if (!hasCachedPlaceholder) {
          setGamesLoadError(
            err instanceof Error ? err.message : 'Could not load games from Firestore.'
          );
        }
      } finally {
        if (active) setGamesLoading(false);
      }
    };

    loadCatalog();

    return () => {
      active = false;
      unsubShowcase();
    };
  }, [retryTick, writeCatalogCache]);

  // Real-time premium unlocks & notifications for signed-in users
  useEffect(() => {
    if (!user) {
      setUnlockedGameIds(new Set());
      setNotifications([]);
      seenNotifIdsRef.current = null;
      return;
    }
    const uid = user.uid;
    seenNotifIdsRef.current = null;

    const unsubUnlocks = subscribeUserUnlocks(uid, (ids) => {
      setUnlockedGameIds(ids);
    });
    const unsubNotifs = subscribeUserNotifications(uid, (items) => {
      setNotifications(items);
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(items.map((n) => n.id));
        return;
      }
      const seen = seenNotifIdsRef.current;
      for (const n of items) {
        if (!seen.has(n.id)) {
          seen.add(n.id);
          if (!n.read && n.type === 'payment_approved') {
            showToast(n.title || `Unlocked "${n.gameTitle}"!`, 'ok');
          }
        }
      }
    });

    return () => {
      unsubUnlocks();
      unsubNotifs();
    };
  }, [user, showToast]);

  // Real-time delegated admin access + live balance listener whenever a non-owner signs in
  useEffect(() => {
    if (!user || !user.email) {
      setDelegatedAdminAllowed(false);
      setPendingAdminVerify(false);
      setCurrentAdminMember(null);
      catchUpRanRef.current = null;
      return;
    }
    if (isOwnerUser(user)) {
      setDelegatedAdminAllowed(true);
      setPendingAdminVerify(false);
      setCurrentAdminMember(null);
      return;
    }
    let notifiedAllowed = false;
    let warnedUnverified = false;
    const unsub = subscribeCurrentAdminMember(
      user.email,
      (member) => {
        setCurrentAdminMember(member);
        const allowed = Boolean(member && member.enabled !== false);
        if (allowed && !user.emailVerified) {
          setDelegatedAdminAllowed(false);
          setPendingAdminVerify(true);
          if (!warnedUnverified) {
            warnedUnverified = true;
            showToast(
              'Admin access granted! Verify your email or sign in with Google to unlock Manage.',
              'ok'
            );
          }
          return;
        }
        setPendingAdminVerify(false);
        setDelegatedAdminAllowed(allowed);
        if (allowed && !notifiedAllowed) {
          notifiedAllowed = true;
          showToast('Admin access active! Click "Manage" in the top bar.', 'ok');
        }
        if (!allowed) {
          catchUpRanRef.current = null;
        }
      },
      (err) => {
        setPendingAdminVerify(false);
        setCurrentAdminMember(null);
        if (/permission|insufficient/i.test(err.message)) {
          showToast('Permission denied checking admin access. Please re-publish firestore.rules.', 'err');
        }
      }
    );
    return () => {
      unsub();
    };
  }, [user, showToast]);

  // Fetch deletedGames, gameReports, live paymentRequests & adminTasks for Owner or Delegated Admins
  useEffect(() => {
    if (!isAdmin) {
      setDeletedEntries([]);
      setReports([]);
      setPaymentRequests([]);
      setAdminTasks([]);
      setAdminTasksLoaded(false);
      setAdminMembers([]);
      return;
    }
    let active = true;
    getDocs(collection(db, 'deletedGames'))
      .then((snap) => {
        if (!active) return;
        const list: FirestoreGameDoc[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as FirestoreGameDoc;
          if (data && (typeof data.id === 'number' || !Number.isNaN(Number(docSnap.id)))) {
            list.push({
              ...data,
              id: typeof data.id === 'number' ? data.id : Number(docSnap.id),
            });
          }
        });
        setDeletedEntries(list);
      })
      .catch(() => {
        // Ignore gracefully if offline
      });

    loadAllReports()
      .then((list) => {
        if (active) setReports(list);
      })
      .catch(() => {
        // Ignore gracefully if rules are pending
      });

    loadAutomationConfig()
      .then((cfg) => {
        if (active) setAutomationConfig(cfg);
      })
      .catch(() => {});

    const unsubPayments = subscribeAllPaymentRequests((list) => {
      if (active) setPaymentRequests(list);
    });
    const unsubTasks = subscribeAdminTasks((list) => {
      if (active) {
        setAdminTasks(list);
        setAdminTasksLoaded(true);
      }
    });
    const unsubVisitors = subscribeVisitorStatsConfig((cfg) => {
      if (active) setVisitorConfig(cfg);
    });
    const unsubReferrals = subscribeAllReferrals(
      (list) => {
        if (active) setAllReferrals(list);
      },
      () => {}
    );
    const unsubUsers = subscribeAllUsersDirectory(
      (list) => {
        if (active) {
          setDirectoryUsers(list);
          setAccountsError(null);
        }
      },
      (err) => {
        if (!active) return;
        if (/permission|insufficient/i.test(err.message)) {
          setAccountsError(
            'Publish the updated firestore.rules in Firebase Console to view all logged-in accounts & referral totals live.'
          );
        }
      }
    );
    const unsubMembers = isOwner
      ? subscribeAdminMembers((list) => {
          if (active) setAdminMembers(list);
        })
      : () => {};

    return () => {
      active = false;
      unsubPayments();
      unsubTasks();
      unsubVisitors();
      unsubReferrals();
      unsubUsers();
      unsubMembers();
    };
  }, [isAdmin, isOwner]);

  const allGames = useMemo(() => gamesEntries.map((e) => e.game), [gamesEntries]);

  // Run realistic offline task catch-up once when an admin opens the app and automation is ON
  useEffect(() => {
    if (
      !isAdmin ||
      !adminTasksLoaded ||
      !user?.uid ||
      !automationConfig.enabled ||
      allGames.length === 0
    ) {
      return;
    }
    const runKey = `${user.uid}_${automationConfig.updatedAt || 'init'}`;
    if (catchUpRanRef.current === runKey) return;
    catchUpRanRef.current = runKey;

    runAutomationCatchUp(automationConfig, adminTasks, allGames)
      .then(({ generated, nextConfig }) => {
        setAutomationConfig(nextConfig);
        if (generated > 0) {
          showToast(
            `${generated} new review ${generated === 1 ? 'task' : 'tasks'} waiting in Tasks.`,
            'ok'
          );
        }
      })
      .catch(() => {});
  }, [isAdmin, adminTasksLoaded, user?.uid, automationConfig, adminTasks, allGames, showToast]);

  useEffect(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://gameaov.alifislam.top';
    const defaultImage = 'https://i.ibb.co.com/VpCgY2xr/photo-2026-12-30-23-34-24-Photoroom.png';
    const defaultDesc =
      'Game AOV — Discover and browse PC games with featured spotlights, smart search, size filters, franchise collections, saved lists, and direct download mirrors.';

    const setMeta = (selector: string, attrs: Record<string, string>, content: string) => {
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        for (const [k, v] of Object.entries(attrs)) {
          el.setAttribute(k, v);
        }
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const setCanonical = (href: string) => {
      let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        document.head.appendChild(link);
      }
      link.setAttribute('href', href);
    };

    let title = 'Game AOV';
    let desc = defaultDesc;
    let canonical = `${origin}/`;
    let image = defaultImage;
    let robots = 'index, follow';
    let ldJson: Record<string, unknown> | null = null;

    if (selectedGame) {
      const gamePath = buildGamePath(selectedGame);
      title = `${selectedGame.title} — Game AOV`;
      canonical = `${origin}${gamePath}`;
      const details = detailsCache[selectedGame.id];
      desc = details?.description
        ? details.description.replace(/\s+/g, ' ').trim().slice(0, 158)
        : `Download ${selectedGame.title}${selectedGame.size ? ` (${selectedGame.size})` : ''}${selectedGame.build ? ` Build ${selectedGame.build}` : ''} for PC on Game AOV — direct mirrors, requirements, and community ratings.`;
      image = selectedGame.imageUrl && /^https?:\/\//i.test(selectedGame.imageUrl)
        ? selectedGame.imageUrl
        : defaultImage;

      ldJson = {
        '@context': 'https://schema.org',
        '@type': 'VideoGame',
        name: selectedGame.title,
        url: canonical,
        image,
        description: desc,
        operatingSystem: 'Windows',
        applicationCategory: 'Game',
        publisher: { '@type': 'Organization', name: 'Game AOV' },
        ...(details?.genre ? { genre: details.genre } : {}),
        ...(details?.developer ? { author: { '@type': 'Organization', name: details.developer } } : {}),
        ...(details?.releaseYear && /^\d{4}$/.test(details.releaseYear)
          ? { datePublished: details.releaseYear }
          : {}),
        offers:
          selectedGame.isPremium && typeof selectedGame.price === 'number' && selectedGame.price > 0
            ? {
                '@type': 'Offer',
                price: String(selectedGame.price),
                priceCurrency: selectedGame.currency || 'BDT',
                url: canonical,
              }
            : {
                '@type': 'Offer',
                price: '0',
                priceCurrency: 'USD',
                url: canonical,
              },
      };
    } else if (selectedCollection) {
      const colSlug = slugifyRoute(selectedCollection.name || selectedCollection.id) || selectedCollection.id;
      title = `${selectedCollection.name} — Game AOV`;
      desc = `Browse every ${selectedCollection.name} PC game installment on Game AOV with direct download mirrors and file sizes.`;
      canonical = `${origin}/collections/${colSlug}`;
    } else if (activeTab === 'top') {
      title = 'Top Picks — Game AOV';
      desc = 'Most downloaded and highest-rated PC games on Game AOV.';
      canonical = `${origin}/top`;
    } else if (activeTab === 'online') {
      title = 'Online Games — Game AOV';
      desc = 'Play free instant HTML5 browser games on Game AOV with no download required — Space Blaster, Neon Snake, Sky Hopper, 2048, Memory Blitz, and Tic-Tac-Toe.';
      canonical = `${origin}/online`;
    } else if (activeTab === 'collections') {
      title = 'Collections — Game AOV';
      desc = 'Explore PC game franchises and series grouped cleanly on Game AOV.';
      canonical = `${origin}/collections`;
    } else if (activeTab === 'saved') {
      title = 'Saved — Game AOV';
      desc = 'Your saved PC games library on Game AOV.';
      canonical = `${origin}/saved`;
      robots = 'noindex, follow';
    } else if (activeTab === 'request') {
      title = 'Request — Game AOV';
      desc = 'Request PC games to be added to the Game AOV live catalogue.';
      canonical = `${origin}/request`;
    }

    document.title = title;
    setCanonical(canonical);
    setMeta('meta[name="description"]', { name: 'description' }, desc);
    setMeta('meta[name="robots"]', { name: 'robots' }, robots);
    setMeta('meta[property="og:url"]', { property: 'og:url' }, canonical);
    setMeta('meta[property="og:title"]', { property: 'og:title' }, title);
    setMeta('meta[property="og:description"]', { property: 'og:description' }, desc);
    setMeta('meta[property="og:image"]', { property: 'og:image' }, image);
    setMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
    setMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, desc);
    setMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, image);

    const existingLd = document.getElementById('gv-dynamic-jsonld');
    if (ldJson) {
      const script = existingLd ?? document.createElement('script');
      script.id = 'gv-dynamic-jsonld';
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(ldJson);
      if (!existingLd) document.head.appendChild(script);
    } else if (existingLd) {
      existingLd.remove();
    }
  }, [selectedGame, selectedCollection, activeTab, detailsCache]);

  const deletedGamesList = useMemo(
    () =>
      deletedEntries
        .map((d) => toGameRecord(String(d.id), d))
        .filter((g): g is Game => g !== null),
    [deletedEntries]
  );

  const nextGameId = useMemo(() => {
    let max = 0;
    for (const g of allGames) {
      if (g.id > max) max = g.id;
    }
    for (const g of deletedGamesList) {
      if (g.id > max) max = g.id;
    }
    return max + 1;
  }, [allGames, deletedGamesList]);

  // Update solar clock every 30s so Auto Day/Night and Moon/Sun arc track real time smoothly
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Automatically request location permission once when Auto mode is default and no coords exist yet
  useEffect(() => {
    if (themeMode !== 'auto' || geoCoords) return;
    try {
      if (localStorage.getItem(GEO_ASKED_STORAGE_KEY) === '1') return;
    } catch {
      // Ignore storage issues
    }
    requestUserLocation(true);
  }, [themeMode, geoCoords, requestUserLocation]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_MODE_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage quota issues
    }
  }, [themeMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SKY_PREFS_STORAGE_KEY, JSON.stringify(skyPrefs));
    } catch {
      // Ignore storage quota issues
    }
  }, [skyPrefs]);

  useEffect(() => {
    document.documentElement.dataset.accent = accentTheme;
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, accentTheme);
    } catch {
      // Ignore storage quota issues
    }
  }, [accentTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(BG_ANIM_STORAGE_KEY, bgAnimation);
    } catch {
      // Ignore storage quota issues
    }
  }, [bgAnimation]);

  // Persist guest saves only when logged out; signed-in saves live strictly in Firestore users/{uid}
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedIds, user]);

  useEffect(() => {
    try {
      localStorage.setItem(REQUESTS_STORAGE_KEY, JSON.stringify(requests));
    } catch {
      // Ignore storage quota issues
    }
  }, [requests]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const topGames = useMemo(() => getTopGames(allGames, rankingStatsMap), [allGames, rankingStatsMap]);
  const collections = useMemo(
    () => buildCollections(allGames, detailsCache),
    [allGames, detailsCache]
  );

  // Keep single-doc sitemap manifest synced automatically whenever an admin updates the catalogue
  useEffect(() => {
    if (!isAdmin || allGames.length === 0) return;
    const timer = window.setTimeout(() => {
      syncSitemapIndexDoc(allGames, collections, { detailsMap: detailsCache }).catch(() => {});
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [isAdmin, allGames, collections, detailsCache]);

  // Resolve deep-linked /game/<id> or /collections/<slug> once live catalog loads
  useEffect(() => {
    const pending = pendingDeepLinkRef.current;
    if (!pending || allGames.length === 0) return;
    if (pending.type === 'game') {
      const match = allGames.find((g) => g.id === pending.gameId);
      pendingDeepLinkRef.current = null;
      if (match) {
        setSelectedGame(match);
        writeHistoryPath(buildGamePath(match), 'replace', { gvOverlay: 'game', gameId: match.id });
      }
    } else if (pending.type === 'collection') {
      const matchCol = collections.find(
        (c) => slugifyRoute(c.name || c.id) === pending.slug || c.id.toLowerCase() === pending.slug
      );
      pendingDeepLinkRef.current = null;
      if (matchCol) {
        setSelectedCollection(matchCol);
        setActiveTab('games');
      }
    }
  }, [allGames, collections]);

  const featuredGames = useMemo(() => {
    const withArt = topGames.filter((g) => Boolean(g.imageUrl));
    const uniqueByPrefix: Game[] = [];
    const seenPrefixes = new Set<string>();
    for (const game of withArt) {
      const prefix = game.title.toLowerCase().split(/\s+/).slice(0, 2).join(' ');
      if (seenPrefixes.has(prefix)) continue;
      seenPrefixes.add(prefix);
      uniqueByPrefix.push(game);
      if (uniqueByPrefix.length >= 15) break;
    }
    return uniqueByPrefix.length > 0 ? uniqueByPrefix : allGames.slice(0, 15);
  }, [topGames, allGames]);

  const prevFilterRef = useRef({ searchQuery, sortOption, sizeFilter, groupSeries });
  useEffect(() => {
    const prev = prevFilterRef.current;
    if (
      prev.searchQuery !== searchQuery ||
      prev.sortOption !== sortOption ||
      prev.sizeFilter !== sizeFilter ||
      prev.groupSeries !== groupSeries
    ) {
      prevFilterRef.current = { searchQuery, sortOption, sizeFilter, groupSeries };
      setVisibleCount(INITIAL_VISIBLE);
    }
  }, [searchQuery, sortOption, sizeFilter, groupSeries]);

  const filteredGames = useMemo(() => {
    let base: Game[];
    if (activeTab === 'top') {
      base = topGames;
    } else if (activeTab === 'saved') {
      base = allGames.filter((g) => savedSet.has(g.id));
    } else if (selectedCollection) {
      base = selectedCollection.games;
    } else {
      base = allGames;
    }

    const sizeFiltered = base.filter((g) => matchesSize(g.sizeMB, sizeFilter));
    const q = searchQuery.trim();
    if (q) {
      const smartMatched = smartSearchGames(sizeFiltered, q);
      if (sortOption === 'latest') {
        return smartMatched; // Keep relevance ranking from smart search!
      }
      return sortGames(smartMatched, sortOption);
    }

    if (sortOption === 'latest') {
      return sizeFiltered;
    }
    return sortGames(sizeFiltered, sortOption);
  }, [activeTab, allGames, topGames, savedSet, selectedCollection, sizeFilter, searchQuery, sortOption]);

  const shouldGroupInGrid =
    activeTab === 'games' &&
    !selectedCollection &&
    groupSeries &&
    !searchQuery.trim() &&
    sizeFilter === 'all' &&
    sortOption === 'latest';

  const displayItems = useMemo<CatalogDisplayItem[]>(() => {
    if (shouldGroupInGrid) {
      return buildCatalogDisplayItems(filteredGames, collections);
    }
    return filteredGames.map((g) => ({
      type: 'game',
      key: `game:${g.id}`,
      game: g,
      imageUrl: g.imageUrl || '',
    }));
  }, [shouldGroupInGrid, filteredGames, collections]);

  const visibleItems = useMemo(
    () => displayItems.slice(0, visibleCount),
    [displayItems, visibleCount]
  );
  const hasMore = visibleItems.length < displayItems.length;

  // Strict sequential image-first card reveal queue (card i waits for image i AND cards 0..i-1)
  const [readyKeys, setReadyKeys] = useState<Set<string>>(() => new Set());
  const [revealedCount, setRevealedCount] = useState(0);
  const startedPreloadRef = useRef<Set<string>>(new Set());
  const filterKey = `${activeTab}|${searchQuery}|${sortOption}|${sizeFilter}|${selectedCollection?.id ?? ''}|${shouldGroupInGrid ? 'grp' : 'flat'}`;

  useEffect(() => {
    if (preserveRevealRef.current) {
      preserveRevealRef.current = false;
      setRevealedCount(visibleItems.length);
      return;
    }
    setRevealedCount(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const markReady = (key: string) => {
      if (!mountedRef.current) return;
      setReadyKeys((prev) => {
        if (prev.has(key)) return prev;
        const next = new Set(prev);
        next.add(key);
        return next;
      });
    };

    for (const item of visibleItems) {
      if (startedPreloadRef.current.has(item.key)) continue;
      startedPreloadRef.current.add(item.key);

      if (!item.imageUrl) {
        markReady(item.key);
        continue;
      }

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(fallbackTimer);
        markReady(item.key);
      };

      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      const fallbackTimer = window.setTimeout(done, 900);
      img.onload = done;
      img.onerror = done;
      img.src = item.imageUrl;
      if (img.complete) done();
    }
  }, [visibleItems]);

  useEffect(() => {
    const nextItem = visibleItems[revealedCount];
    if (!nextItem) return;
    if (!readyKeys.has(nextItem.key)) return;

    const timer = window.setTimeout(() => {
      setRevealedCount((c) => c + 1);
    }, 18);
    return () => window.clearTimeout(timer);
  }, [visibleItems, revealedCount, readyKeys]);

  const displayedItems = useMemo(
    () => visibleItems.slice(0, revealedCount),
    [visibleItems, revealedCount]
  );
  const isRevealing = revealedCount < visibleItems.length;

  // Lazy Firestore detail loader with local memory cache (already pre-filled from games doc!)
  const handleLoadDetails = useCallback(
    async (gameId: number): Promise<GameDetails | null> => {
      if (detailsCache[gameId]) return detailsCache[gameId];
      try {
        const snap = await getDoc(doc(db, 'gameDetails', String(gameId)));
        if (snap.exists()) {
          const data = snap.data() as GameDetails;
          setDetailsCache((prev) => ({ ...prev, [gameId]: data }));
          if (data.verifiedOnline) {
            setVerifiedIdsSet((prev) => {
              const next = new Set(prev);
              next.add(gameId);
              return next;
            });
          }
          return data;
        }
      } catch {
        // Ignore offline/rule errors
      }
      return null;
    },
    [detailsCache]
  );

  const handleSaveDetails = useCallback(async (gameId: number, details: GameDetails) => {
    setDetailsCache((prev) => ({ ...prev, [gameId]: details }));
    if (details.verifiedOnline) {
      setVerifiedIdsSet((prev) => {
        const next = new Set(prev);
        next.add(gameId);
        return next;
      });
    }
    await setDoc(doc(db, 'gameDetails', String(gameId)), details, { merge: true });
    await setDoc(doc(db, 'games', String(gameId)), details, { merge: true });
  }, []);

  const handleSaveGame = useCallback(
    async (game: Game, details: GameDetails) => {
      const isPremium = Boolean(game.isPremium);
      if (isPremium) {
        await saveProtectedGameLinks(game.id, game.links);
      }

      const publicGame: Game = {
        ...game,
        isPremium,
        links: isPremium ? [] : game.links,
        mirrorCount: game.links.length,
        price:
          isPremium && typeof game.price === 'number' && !Number.isNaN(game.price)
            ? game.price
            : 0,
        currency: isPremium ? game.currency || 'BDT' : '',
        paymentNote: isPremium ? game.paymentNote || '' : '',
      };

      const mergedRecord = {
        ...publicGame,
        ...details,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'games', String(game.id)), mergedRecord, { merge: true });
      await setDoc(doc(db, 'gameDetails', String(game.id)), details, { merge: true });
      await deleteDoc(doc(db, 'deletedGames', String(game.id))).catch(() => {});

      // Update local state + cache immediately (0 extra full-collection re-read)
      setGamesEntries((prev) => {
        const idx = prev.findIndex((e) => e.game.id === game.id);
        let next: { game: Game; serial: number }[];
        if (idx >= 0) {
          next = prev.map((e, i) => (i === idx ? { ...e, game: publicGame } : e));
        } else {
          next = [{ game: publicGame, serial: game.id }, ...prev];
        }
        writeCatalogCache(next);
        return next;
      });
      setDeletedEntries((prev) => prev.filter((d) => d.id !== game.id));
      setDetailsCache((prev) => ({ ...prev, [game.id]: details }));
      if (details.verifiedOnline) {
        setVerifiedIdsSet((prev) => {
          const next = new Set(prev);
          next.add(game.id);
          return next;
        });
      }
      showToast(
        isPremium
          ? `Saved premium game "${game.title}" with protected links.`
          : `Saved "${game.title}" to Firestore.`
      );
    },
    [showToast, writeCatalogCache]
  );

  const handleDeleteGame = useCallback(
    async (game: Game) => {
      if (!isAdmin) return;
      const savedDetails = detailsCache[game.id];
      const snapshot: FirestoreGameDoc = {
        ...game,
        ...(savedDetails ?? {}),
        deletedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'deletedGames', String(game.id)), snapshot);
      await deleteDoc(doc(db, 'games', String(game.id)));

      setGamesEntries((prev) => {
        const next = prev.filter((e) => e.game.id !== game.id);
        writeCatalogCache(next);
        return next;
      });
      setDeletedEntries((prev) => [snapshot, ...prev.filter((d) => d.id !== game.id)]);
      showToast(`Deleted "${game.title}".`);
    },
    [isAdmin, detailsCache, showToast, writeCatalogCache]
  );

  const handleRestoreGame = useCallback(
    async (gameId: number) => {
      if (!isAdmin) return;
      const entry = deletedEntries.find((d) => d.id === gameId);
      if (entry) {
        const cleanDoc = { ...entry };
        delete cleanDoc.deletedAt;
        await setDoc(doc(db, 'games', String(gameId)), cleanDoc, { merge: true });
        const restored = toGameRecord(String(gameId), cleanDoc);
        if (restored) {
          setGamesEntries((prev) => {
            const serial =
              typeof cleanDoc.serial === 'number' && !Number.isNaN(cleanDoc.serial)
                ? cleanDoc.serial
                : restored.id;
            const next = [{ game: restored, serial }, ...prev.filter((e) => e.game.id !== gameId)];
            writeCatalogCache(next);
            return next;
          });
        }
      }
      await deleteDoc(doc(db, 'deletedGames', String(gameId)));
      setDeletedEntries((prev) => prev.filter((d) => d.id !== gameId));
      showToast('Game restored to live catalogue.');
    },
    [isAdmin, deletedEntries, showToast, writeCatalogCache]
  );

  const handleLoadVerifiedIds = useCallback(async (): Promise<number[]> => {
    try {
      const snap = await getDocs(collection(db, 'gameDetails'));
      const ids = new Set<number>(verifiedIdsSet);
      snap.forEach((docSnap) => {
        const d = docSnap.data() as GameDetails;
        const id = Number(docSnap.id);
        if (!Number.isNaN(id) && d?.verifiedOnline) ids.add(id);
      });
      setVerifiedIdsSet(ids);
      return Array.from(ids);
    } catch {
      return Array.from(verifiedIdsSet);
    }
  }, [verifiedIdsSet]);

  const handleSignIn = () => {
    setAuthOpen(true);
  };

  const handleSignOut = async () => {
    await signOutUser();
    setAdminOpen(false);
    setProfileOpen(false);
    setUserProfile(null);
    setSavedIds([]);
    try {
      localStorage.removeItem(SAVED_STORAGE_KEY);
      localStorage.removeItem('cc_saved_games_v1');
    } catch {
      // Ignore storage errors
    }
    showToast('Signed out.');
  };

  const getCurrentViewKey = useCallback(
    () => (selectedCollection ? `col:${selectedCollection.id}` : activeTab),
    [activeTab, selectedCollection]
  );

  const handleTabChange = (tab: ActiveTab) => {
    const currentKey = getCurrentViewKey();
    if (tab === activeTab && !selectedCollection) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    tabScrollYRef.current[currentKey] = window.scrollY;
    tabVisibleCountRef.current[currentKey] = visibleCount;

    if (tab === 'top' || tab === 'games') {
      setRankingStatsMap(statsMapRef.current);
    }

    const nextKey = tab;
    const restoredVisible = tabVisibleCountRef.current[nextKey] ?? INITIAL_VISIBLE;
    const restoredScrollY = tabScrollYRef.current[nextKey] ?? 0;

    preserveRevealRef.current = true;
    pendingScrollRestoreRef.current = { key: nextKey, y: restoredScrollY };

    if (tab !== 'games' || selectedCollection) {
      setSelectedCollection(null);
    }
    setVisibleCount(restoredVisible);
    setRevealedCount(restoredVisible);
    setActiveTab(tab);
    writeHistoryPath(buildBasePath(tab, null), 'push', { gvTab: tab });
  };

  useLayoutEffect(() => {
    const pending = pendingScrollRestoreRef.current;
    if (!pending) return;
    const currentKey = selectedCollection ? `col:${selectedCollection.id}` : activeTab;
    if (pending.key !== currentKey) return;
    if (
      activeTab !== 'online' &&
      activeTab !== 'collections' &&
      activeTab !== 'request' &&
      displayedItems.length < visibleItems.length
    ) {
      return;
    }
    pendingScrollRestoreRef.current = null;
    const targetY = pending.y;
    window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    });
  }, [activeTab, selectedCollection, visibleItems.length, displayedItems.length]);

  const handleToggleSave = useCallback(
    (gameId: number) => {
      setSavedIds((prev) => {
        const next = prev.includes(gameId)
          ? prev.filter((id) => id !== gameId)
          : [gameId, ...prev];
        if (user) {
          saveUserSavedIds(user.uid, next, user.email).catch(() => {
            showToast('Could not sync save to cloud. Check Firestore rules.', 'err');
          });
        }
        return next;
      });
    },
    [user, showToast]
  );

  const handleClearSaved = useCallback(() => {
    setSavedIds([]);
    if (user) {
      saveUserSavedIds(user.uid, [], user.email).catch(() => {});
    } else {
      try {
        localStorage.removeItem(SAVED_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, [user]);

  const handleToggleReportStatus = useCallback(
    async (id: string, status: 'open' | 'resolved') => {
      await setReportStatus(id, status);
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      showToast(status === 'resolved' ? 'Report marked resolved.' : 'Report reopened.');
    },
    [showToast]
  );

  const handleDeleteReport = useCallback(
    async (id: string) => {
      await deleteGameReport(id);
      setReports((prev) => prev.filter((r) => r.id !== id));
      showToast('Report deleted.');
    },
    [showToast]
  );

  const handleOpenGame = useCallback((game: Game, mode: 'push' | 'replace' = 'push') => {
    setSelectedGame(game);
    writeHistoryPath(buildGamePath(game), mode, { gvOverlay: 'game', gameId: game.id });
  }, []);

  const handleRandomGame = useCallback(() => {
    const pool = filteredGames.length > 0 ? filteredGames : allGames;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) handleOpenGame(picked, 'push');
  }, [filteredGames, allGames, handleOpenGame]);

  const restoreScrollPosition = useCallback(() => {
    const y = savedScrollYRef.current;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: 'auto' });
    });
  }, []);

  // Open top Search popup WITHOUT scrolling away from user's current position
  const handleToggleSearch = useCallback(() => {
    if (!searchModalOpen && !selectedGame) {
      savedScrollYRef.current = window.scrollY;
    }
    setSearchModalOpen(true);
    try {
      if (window.history.state?.gvOverlay !== 'search') {
        window.history.pushState({ gvOverlay: 'search' }, '');
      }
    } catch {
      // Ignore restricted history contexts
    }
  }, [searchModalOpen, selectedGame]);

  const handleCloseSearchModal = useCallback(() => {
    setSearchModalOpen(false);
    setGameOpenedFromSearch(false);
    restoreScrollPosition();
    if (!restoringFromPopRef.current) {
      try {
        if (window.history.state?.gvOverlay === 'search') {
          restoringFromPopRef.current = true;
          window.history.back();
          window.setTimeout(() => {
            restoringFromPopRef.current = false;
          }, 50);
        }
      } catch {
        // Ignore restricted history contexts
      }
    }
  }, [restoreScrollPosition]);

  const handleSelectGameFromSearch = useCallback((game: Game) => {
    setGameOpenedFromSearch(true);
    setSearchModalOpen(false);
    setSelectedGame(game);
    writeHistoryPath(buildGamePath(game), 'push', { gvOverlay: 'game-from-search', gameId: game.id });
  }, []);

  const handleCloseGameModal = useCallback(() => {
    setSelectedGame(null);
    // Sync live download/rating stats into trending order once the modal closes
    setRankingStatsMap(statsMapRef.current);
    const backPath = buildBasePath(activeTab, selectedCollection);
    if (gameOpenedFromSearch) {
      // Sequential back: GameModal -> SearchModal (keeping query & saved scroll position)
      setGameOpenedFromSearch(false);
      setSearchModalOpen(true);
      if (!restoringFromPopRef.current) {
        try {
          if (window.history.state?.gvOverlay === 'game-from-search') {
            restoringFromPopRef.current = true;
            window.history.back();
            window.setTimeout(() => {
              restoringFromPopRef.current = false;
            }, 50);
            return;
          }
        } catch {
          // Ignore restricted history contexts
        }
      }
      writeHistoryPath(backPath, 'replace', { gvOverlay: 'search' });
      return;
    }

    if (!restoringFromPopRef.current) {
      try {
        if (window.history.state?.gvOverlay === 'game' && window.history.length > 1) {
          restoringFromPopRef.current = true;
          window.history.back();
          window.setTimeout(() => {
            restoringFromPopRef.current = false;
            if (/^\/game\//i.test(window.location.pathname)) {
              writeHistoryPath(backPath, 'replace');
            }
          }, 80);
          return;
        }
      } catch {
        // Ignore restricted history contexts
      }
      writeHistoryPath(backPath, 'replace');
    }
  }, [gameOpenedFromSearch, activeTab, selectedCollection]);

  const handleShowAllFromSearch = useCallback((query: string) => {
    setSearchModalOpen(false);
    setGameOpenedFromSearch(false);
    setSelectedCollection(null);
    setActiveTab('games');
    setSearchQuery(query);
    writeHistoryPath('/', 'push', { gvTab: 'games' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Browser / Mobile hardware Back & Forward follows tabs, collections, search & games
  useEffect(() => {
    const onPopState = () => {
      if (restoringFromPopRef.current) {
        restoringFromPopRef.current = false;
        return;
      }
      if (selectedGame && gameOpenedFromSearch) {
        setSelectedGame(null);
        setGameOpenedFromSearch(false);
        setSearchModalOpen(true);
        return;
      }
      if (searchModalOpen && window.history.state?.gvOverlay !== 'search') {
        setSearchModalOpen(false);
        setGameOpenedFromSearch(false);
        restoreScrollPosition();
        return;
      }

      const route = parseRoute(window.location.pathname, window.location.search);
      if (route.type === 'game') {
        const match = allGames.find((g) => g.id === route.gameId);
        if (match) {
          setSelectedGame(match);
          setSearchModalOpen(false);
        }
      } else if (route.type === 'collection') {
        setSelectedGame(null);
        const matchCol = collections.find(
          (c) => slugifyRoute(c.name || c.id) === route.slug || c.id.toLowerCase() === route.slug
        );
        if (matchCol) {
          setSelectedCollection(matchCol);
          setActiveTab('games');
        }
      } else {
        setSelectedGame(null);
        setSelectedCollection(null);
        setActiveTab(route.tab);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectedGame, gameOpenedFromSearch, searchModalOpen, restoreScrollPosition, allGames, collections]);

  // Global Ctrl+K / Cmd+K shortcut to open the Search popup anywhere
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleToggleSearch();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [handleToggleSearch]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSizeFilter('all');
    setSortOption('latest');
    setSelectedCollection(null);
  };

  const handleSelectCollection = (col: CollectionGroup) => {
    tabScrollYRef.current['collections'] = window.scrollY;
    preserveRevealRef.current = true;
    pendingScrollRestoreRef.current = { key: `col:${col.id}`, y: 0 };
    setVisibleCount(Math.max(INITIAL_VISIBLE, col.games.length));
    setSelectedCollection(col);
    setActiveTab('games');
    setSearchQuery('');
    setSizeFilter('all');
    setSortOption('latest');
    writeHistoryPath(buildBasePath('games', col), 'push', { gvCollection: col.id });
  };

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + LOAD_MORE_STEP, displayItems.length));
  }, [displayItems.length]);

  useEffect(() => {
    if (!hasMore || isRevealing || activeTab === 'online' || activeTab === 'collections' || activeTab === 'request') return;
    const target = loadMoreRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '160px 0px', threshold: 0.01 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, isRevealing, activeTab, handleLoadMore]);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 700);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavigateAdjacent = useCallback(
    (direction: -1 | 1) => {
      if (!selectedGame || filteredGames.length === 0) return;
      const idx = filteredGames.findIndex((g) => g.id === selectedGame.id);
      if (idx === -1) return;
      const nextIdx = (idx + direction + filteredGames.length) % filteredGames.length;
      handleOpenGame(filteredGames[nextIdx], 'replace');
    },
    [selectedGame, filteredGames, handleOpenGame]
  );

  const handleAddRequest = (req: Omit<GameRequest, 'id' | 'createdAt'>) => {
    const entry: GameRequest = {
      ...req,
      id: `${Date.now()}`,
      createdAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    };
    setRequests((prev) => [entry, ...prev]);
  };

  const handleDeleteRequest = (id: string) => {
    setRequests((prev) => prev.filter((r) => r.id !== id));
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' || sizeFilter !== 'all' || selectedCollection !== null;

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-clip text-zinc-900 dark:text-zinc-100">
      {/* Welcome Intro on Page Load */}
      {showIntro && (
        <IntroSplash
          photos={showcaseConfig.photos}
          musicUrl={showcaseConfig.musicUrl}
          onFinish={() => setShowIntro(false)}
        />
      )}

      {/* Animated Gaming Backdrop & Theme Engine */}
      <AnimatedBackground
        isDark={isDark}
        accentTheme={accentTheme}
        animationStyle={bgAnimation}
        skyPrefs={skyPrefs}
        dayProgress={solarInfo.dayProgress}
        nightProgress={solarInfo.nightProgress}
        paused={showIntro}
      />

      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onRandomGame={handleRandomGame}
        onToggleSearch={handleToggleSearch}
        isDark={isDark}
        onToggleTheme={() => setThemeMode(isDark ? 'light' : 'dark')}
        onOpenThemeStudio={() => setThemeOpen(true)}
        savedCount={savedIds.length}
        openReportsCount={openReportsCount}
        pendingPaymentsCount={pendingPaymentsCount + pendingTasksCount}
        notifications={notifications}
        onOpenNotification={(notif) => {
          if (!notif.read) {
            markNotificationRead(notif.id);
          }
          const match = allGames.find((g) => g.id === notif.gameId);
          if (match) {
            handleOpenGame(match, 'push');
          }
        }}
        onMarkAllRead={() => {
          markAllNotificationsRead(notifications);
        }}
        lang={lang}
        onLangChange={setLang}
        t={t}
        user={user}
        userProfile={userProfile}
        isAdmin={isAdmin}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenAdmin={() => {
          setEditingGame(null);
          setEditingDetails(null);
          setAdminTab(
            pendingPaymentsCount > 0
              ? 'payments'
              : pendingTasksCount > 0
              ? 'tasks'
              : openReportsCount > 0
              ? 'reports'
              : 'upload'
          );
          setAdminOpen(true);
        }}
      />

      <main className="relative z-10 flex-1 pb-16 md:pb-0">
        {pendingAdminVerify && user && (
          <div className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-500/45 bg-orange-500/12 px-4 py-3 text-xs text-zinc-900 dark:text-orange-100 sm:mx-5 lg:mx-7 xl:mx-8">
            <span className="font-semibold">
              Your email ({user.email}) has Admin access! Verify your email (or sign in with Google) to open the <strong>Manage</strong> panel.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={sendingVerify}
                onClick={async () => {
                  setSendingVerify(true);
                  try {
                    await sendVerificationEmail(user);
                    showToast('Verification email sent! Check your inbox/spam.', 'ok');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Could not send verification email.',
                      'err'
                    );
                  } finally {
                    setSendingVerify(false);
                  }
                }}
                className="rounded-lg bg-orange-500 px-3 py-1.5 font-bold text-white transition-colors hover:bg-orange-400 disabled:opacity-50"
              >
                {sendingVerify ? 'Sending...' : 'Send Verification Email'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await user.reload();
                    await user.getIdToken(true);
                    if (auth.currentUser?.emailVerified) {
                      setPendingAdminVerify(false);
                      setDelegatedAdminAllowed(true);
                      showToast('Email verified! Unlocking Manage...', 'ok');
                      window.setTimeout(() => window.location.reload(), 400);
                    } else {
                      showToast('Email not verified yet — check your inbox link first.', 'err');
                    }
                  } catch {
                    showToast('Could not refresh account status.', 'err');
                  }
                }}
                className="rounded-lg border border-orange-500/40 bg-white/80 px-3 py-1.5 font-bold text-orange-700 hover:bg-white dark:bg-white/10 dark:text-orange-200 dark:hover:bg-white/20"
              >
                I Verified · Refresh
              </button>
            </div>
          </div>
        )}
        {activeTab === 'online' ? (
          <OnlineGamesView />
        ) : activeTab === 'collections' ? (
          <CollectionsView
            collections={collections}
            onSelectCollection={handleSelectCollection}
          />
        ) : activeTab === 'request' ? (
          <RequestView
            requests={requests}
            onAddRequest={handleAddRequest}
            onDeleteRequest={handleDeleteRequest}
            onClearRequests={() => setRequests([])}
          />
        ) : (
          <div className="w-full px-3 pt-4 pb-12 sm:px-5 sm:pt-6 lg:px-7 xl:px-8">
            {activeTab === 'games' && !selectedCollection ? (
              featuredGames.length > 0 ? (
                <FeaturedHero
                  games={featuredGames}
                  creatorPhotos={showcaseConfig.photos}
                  adminPhotos={showcaseConfig.adminPhotos}
                  adminName={showcaseConfig.adminName}
                  savedSet={savedSet}
                  statsMap={statsMap}
                  t={t}
                  onSelect={(g) => handleOpenGame(g, 'push')}
                  onToggleSave={handleToggleSave}
                  onRandom={handleRandomGame}
                />
              ) : null
            ) : (
              <div className="mb-2">
                {selectedCollection && (
                  <button
                    type="button"
                    onClick={() => {
                      const savedColY = tabScrollYRef.current['collections'] ?? 0;
                      pendingScrollRestoreRef.current = { key: 'collections', y: savedColY };
                      setSelectedCollection(null);
                      setActiveTab('collections');
                      writeHistoryPath('/collections', 'push', { gvTab: 'collections' });
                    }}
                    className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 transition-colors hover:text-orange-500 dark:text-orange-400"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{t.backToCollections}</span>
                  </button>
                )}
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
                  {selectedCollection
                    ? selectedCollection.name
                    : activeTab === 'top'
                    ? t.topTitle
                    : t.savedTitle}
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
                  {selectedCollection
                    ? selectedCollection.description
                    : activeTab === 'top'
                    ? t.topSubtitle
                    : user
                    ? t.savedSubtitleAuth
                    : t.savedSubtitleGuest}
                </p>
              </div>
            )}

            {/* Sleek Filter & Sort Toolbar (Search lives strictly in Top Bar) */}
            <section
              className="relative z-30 mt-5 rounded-2xl border border-zinc-200/80 bg-white/88 p-3 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#0F0F14]/82 sm:mt-6 sm:px-4 sm:py-3.5"
              aria-label="Filter and sort games"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                  {QUICK_SIZE_FILTERS.map((filter) => {
                    const active = sizeFilter === filter.id;
                    return (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setSizeFilter(filter.id)}
                        className={`h-9 shrink-0 rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                          active
                            ? 'bg-orange-500 text-white shadow-[0_6px_16px_-6px_rgba(var(--gv-accent-rgb),0.75)]'
                            : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-orange-500/40 hover:text-zinc-900 dark:border-white/[0.07] dark:bg-[#17171E] dark:text-zinc-400 dark:hover:border-orange-500/40 dark:hover:text-white'
                        }`}
                      >
                        {filter.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      title="Clear search filter"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-500/12 px-2.5 text-xs font-semibold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white dark:text-white"
                    >
                      <Search className="h-3.5 w-3.5 shrink-0" />
                      <span className="max-w-[140px] truncate">{searchQuery.trim()}</span>
                      <X className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  )}

                  {activeTab === 'games' && !selectedCollection && !searchQuery.trim() && sizeFilter === 'all' && sortOption === 'latest' && (
                    <button
                      type="button"
                      onClick={() => setGroupSeries((prev) => !prev)}
                      title={groupSeries ? 'Showing series grouped into single cards' : 'Showing every game individually'}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-all whitespace-nowrap ${
                        groupSeries
                          ? 'border-orange-500/50 bg-orange-500/12 text-orange-600 dark:border-orange-500/45 dark:bg-orange-500/15 dark:text-orange-300'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-orange-500/40 dark:border-white/[0.08] dark:bg-[#17171E] dark:text-zinc-400'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      <span>{groupSeries ? 'Series Grouped' : 'All Flat'}</span>
                    </button>
                  )}

                  <div className="relative shrink-0">
                    <select
                      aria-label="Sort games"
                      value={sortOption}
                      onChange={(e) => setSortOption(e.target.value as SortOption)}
                      className="h-9 min-w-[144px] appearance-none rounded-lg border border-zinc-200 bg-zinc-50 pe-8 ps-3 text-xs font-semibold text-zinc-800 transition-colors hover:border-orange-500/50 focus:border-orange-500 focus:outline-none dark:border-white/[0.08] dark:bg-[#17171E] dark:text-zinc-200"
                    >
                      <option value="latest">{selectedCollection ? 'Series Order (#1→)' : t.sortLatest}</option>
                      <option value="mirrors-desc">{t.sortMostMirrors}</option>
                      <option value="size-desc">{t.sortSizeDesc}</option>
                      <option value="size-asc">{t.sortSizeAsc}</option>
                      <option value="title-asc">{t.sortTitleAsc}</option>
                      <option value="title-desc">{t.sortTitleDesc}</option>
                      <option value="oldest">{t.sortOldest}</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 end-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  </div>
                </div>
              </div>
            </section>

            {/* Result Header Row */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-white sm:text-xl">
                  {selectedCollection
                    ? `${selectedCollection.name} Titles`
                    : activeTab === 'top'
                    ? t.topHeading
                    : activeTab === 'saved'
                    ? t.savedHeading
                    : t.allGames}
                </h2>
                <span className="text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
                  · {gamesLoading
                    ? '...'
                    : shouldGroupInGrid && displayItems.length < filteredGames.length
                    ? `${formatNumber(displayItems.length)} items (${formatNumber(filteredGames.length)} games)`
                    : formatNumber(filteredGames.length)}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 transition-colors hover:text-orange-500 dark:text-orange-400"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t.reset}</span>
                  </button>
                )}

                {activeTab === 'saved' && savedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSaved}
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-red-500 dark:text-zinc-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{t.clearAll}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Responsive Poster Grid / Loading / Error */}
            {gamesLoading ? (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 min-[1800px]:grid-cols-8">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[3/4] animate-pulse rounded-xl border border-zinc-200/70 bg-zinc-200/60 dark:border-white/[0.06] dark:bg-white/[0.04]"
                  />
                ))}
              </div>
            ) : gamesLoadError ? (
              <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-red-400/50 bg-red-500/[0.05] px-6 py-16 text-center">
                <p className="font-display text-lg font-bold text-red-600 dark:text-red-400">
                  Failed to load games from Firestore
                </p>
                <p className="mt-1.5 max-w-md text-xs text-zinc-600 dark:text-zinc-400">
                  {gamesLoadError}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryTick((t) => t + 1)}
                  className="mt-5 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-bold text-white hover:bg-orange-400"
                >
                  Retry
                </button>
              </div>
            ) : visibleItems.length > 0 ? (
              <>
                {displayedItems.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 min-[1800px]:grid-cols-8">
                    {displayedItems.map((item, idx) =>
                      item.type === 'series' ? (
                        <SeriesCard
                          key={item.key}
                          collection={item.collection}
                          onSelect={handleSelectCollection}
                        />
                      ) : (
                        <GameCard
                          key={item.key}
                          game={item.game}
                          isSaved={savedSet.has(item.game.id)}
                          isUnlocked={isAdmin || unlockedGameIds.has(item.game.id)}
                          stats={statsMap[item.game.id]}
                          onSelect={(g) => handleOpenGame(g, 'push')}
                          onToggleSave={handleToggleSave}
                          highlightSize={item.game.sizeMB >= 30000}
                          isRevealed
                          serialBadge={
                            selectedCollection &&
                            sortOption === 'latest' &&
                            !searchQuery.trim() &&
                            sizeFilter === 'all'
                              ? `#${idx + 1}`
                              : undefined
                          }
                        />
                      )
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white/40 px-6 py-20 text-center dark:border-white/10 dark:bg-[#0F0F14]/50">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500">
                  <Gamepad2 className="h-6 w-6" />
                </div>
                <p className="font-display text-lg font-bold text-zinc-800 dark:text-zinc-200">
                  {activeTab === 'saved' ? t.noSavedTitle : t.noMatchTitle}
                </p>
                <p className="mt-1.5 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
                  {activeTab === 'saved' ? t.noSavedDesc : t.noMatchDesc}
                </p>
                <button
                  type="button"
                  onClick={
                    activeTab === 'saved' ? () => handleTabChange('games') : handleResetFilters
                  }
                  className="mt-5 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-orange-400"
                >
                  {activeTab === 'saved' ? 'Explore Games' : 'Reset Filters'}
                </button>
              </div>
            )}

            {/* Tight Sequential Load Sentinel (prevents empty dark scroll void) */}
            {!gamesLoading && !gamesLoadError && (
              <div ref={loadMoreRef} className="mt-8 flex flex-col items-center justify-center gap-3">
                {isRevealing ? (
                  <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-zinc-200/80 bg-white/80 px-4 py-2 text-xs font-medium text-zinc-600 tabular-nums shadow-sm backdrop-blur-sm dark:border-white/10 dark:bg-[#14141B]/90 dark:text-zinc-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-500" />
                    <span>
                      Loading cards ({formatNumber(displayedItems.length)} /{' '}
                      {formatNumber(displayItems.length)}
                      {filteredGames.length < allGames.length && activeTab === 'games'
                        ? ` · ${formatNumber(allGames.length)} total`
                        : ''}
                      )
                    </span>
                    {hasActiveFilters && activeTab === 'games' && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="ml-1 rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-bold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white dark:text-orange-400"
                      >
                        Show all {formatNumber(allGames.length)}
                      </button>
                    )}
                  </div>
                ) : hasMore ? (
                  <>
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-500" />
                      <span>
                        Loaded {formatNumber(displayedItems.length)} of{' '}
                        {formatNumber(displayItems.length)}
                        {filteredGames.length < allGames.length && activeTab === 'games'
                          ? ` (${formatNumber(allGames.length)} total)`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-5 py-2.5 text-xs font-semibold text-zinc-800 whitespace-nowrap transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-white/10 dark:bg-[#13131A] dark:text-zinc-200 dark:hover:border-orange-500/60 dark:hover:text-orange-400"
                    >
                      Load +{Math.min(LOAD_MORE_STEP, displayItems.length - displayedItems.length)} more
                    </button>
                  </>
                ) : displayItems.length > INITIAL_VISIBLE ? (
                  <div className="flex w-full max-w-lg flex-col items-center gap-2.5">
                    <div className="flex w-full items-center gap-3 text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-500">
                      <span className="h-px flex-1 bg-zinc-300/80 dark:bg-white/[0.08]" aria-hidden="true" />
                      <span>
                        All {formatNumber(displayItems.length)}
                        {shouldGroupInGrid
                          ? ` items shown (${formatNumber(filteredGames.length)} games)`
                          : filteredGames.length < allGames.length && activeTab === 'games'
                          ? ` matching games shown (${formatNumber(allGames.length)} total)`
                          : ' games loaded'}
                      </span>
                      <span className="h-px flex-1 bg-zinc-300/80 dark:bg-white/[0.08]" aria-hidden="true" />
                    </div>
                    {hasActiveFilters && activeTab === 'games' && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="rounded-lg border border-orange-500/40 bg-orange-500/10 px-4 py-1.5 text-xs font-bold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white dark:text-orange-400"
                      >
                        Show all {formatNumber(allGames.length)} games
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 mb-14 border-t border-zinc-200/80 py-6 dark:border-white/[0.06] md:mb-0">
        <div className="flex w-full flex-col items-center justify-between gap-3 px-4 text-xs text-zinc-500 sm:flex-row sm:px-5 lg:px-7 xl:px-8">
          <div className="flex items-center gap-2.5">
            <GameAovBrand size="sm" />
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatNumber(allGames.length)} {t.pcGamesCount}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <p>
              {t.createdBy}{' '}
              <span dir="ltr" className="alif-name-animated inline-block font-display font-extrabold tracking-[0.08em] uppercase">
                ALIF ISLAM
              </span>
            </p>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="font-semibold text-orange-600 transition-colors hover:text-orange-500 dark:text-orange-400 dark:hover:text-orange-300"
            >
              {t.replayIntro}
            </button>
          </div>
        </div>
      </footer>

      {/* Game Details Modal */}
      {selectedGame && (
        <GameModal
          game={selectedGame}
          allGames={allGames}
          isSaved={savedSet.has(selectedGame.id)}
          isAdmin={isAdmin}
          isUnlocked={unlockedGameIds.has(selectedGame.id)}
          paymentMethods={paymentMethods}
          user={user}
          userProfile={userProfile}
          referralCode={myReferralCode}
          t={t}
          cachedDetails={detailsCache[selectedGame.id]}
          initialDownloads={statsMap[selectedGame.id]?.downloads ?? 0}
          onLoadDetails={handleLoadDetails}
          onSaveDetails={handleSaveDetails}
          onEditGame={(g, d) => {
            setSelectedGame(null);
            setEditingGame(g);
            setEditingDetails(d);
            setAdminTab('upload');
            setAdminOpen(true);
          }}
          onDeleteGame={handleDeleteGame}
          onRequireAuth={() => setAuthOpen(true)}
          onStatsUpdated={(gid: number, nextStats: GameStats) => {
            setStatsMap((prev) => ({
              ...prev,
              [gid]: {
                downloads: nextStats.downloads,
                likesCount: nextStats.likesCount,
                ratingSum: nextStats.ratingSum,
                ratingCount: nextStats.ratingCount,
              },
            }));
          }}
          onToast={showToast}
          onClose={handleCloseGameModal}
          onSelectGame={(g) => handleOpenGame(g, 'replace')}
          onToggleSave={handleToggleSave}
          onNavigateAdjacent={handleNavigateAdjacent}
          collections={collections}
          onOpenCollection={(col) => {
            setSelectedGame(null);
            setSearchModalOpen(false);
            setGameOpenedFromSearch(false);
            handleSelectCollection(col);
          }}
        />
      )}

      {/* Floating Real-Time Search Popup (keeps exact page scroll position on close) */}
      {searchModalOpen && (
        <SearchModal
          query={searchModalQuery}
          onQueryChange={setSearchModalQuery}
          allGames={allGames}
          topGames={topGames}
          savedSet={savedSet}
          statsMap={statsMap}
          t={t}
          onSelectGame={handleSelectGameFromSearch}
          onShowAllInGrid={handleShowAllFromSearch}
          onClose={handleCloseSearchModal}
        />
      )}

      {/* Admin Console Modal */}
      {adminOpen && isAdmin && (
        <AdminModal
          initialTab={adminTab}
          editingGame={editingGame}
          editingDetails={editingDetails}
          allGames={allGames}
          deletedGames={deletedGamesList}
          verifiedIds={verifiedIdsSet}
          reports={reports}
          nextGameId={nextGameId}
          onClose={() => {
            setAdminOpen(false);
            setEditingGame(null);
            setEditingDetails(null);
          }}
          onSaveGame={handleSaveGame}
          onDeleteGame={handleDeleteGame}
          onRestoreGame={handleRestoreGame}
          onSaveVerifiedDetails={handleSaveDetails}
          onLoadVerifiedIds={handleLoadVerifiedIds}
          onOpenReportGame={(g) => {
            setAdminOpen(false);
            handleOpenGame(g, 'push');
          }}
          onToggleReportStatus={handleToggleReportStatus}
          onDeleteReport={handleDeleteReport}
          showcaseConfig={showcaseConfig}
          onSaveShowcase={async (nextCfg) => {
            const saved = await saveShowcaseConfig(nextCfg);
            setShowcaseConfig(saved);
            showToast('Showcase photos & intro music updated live!', 'ok');
          }}
          onPreviewIntro={() => setShowIntro(true)}
          paymentRequests={paymentRequests}
          paymentMethods={paymentMethods}
          adminEmail={user?.email || ''}
          adminDisplayName={resolveEffectiveName(user, userProfile)}
          isOwner={isOwner}
          adminMembers={adminMembers}
          currentAdminMember={currentAdminMember}
          onAdminMembersChange={setAdminMembers}
          adminTasks={adminTasks}
          automationConfig={automationConfig}
          visitorConfig={visitorConfig}
          onAutomationSaved={(cfg) => setAutomationConfig(cfg)}
          onVisitorConfigSaved={(cfg) => setVisitorConfig(cfg)}
          myReferralCode={myReferralCode}
          myReferralDoc={myReferralDoc}
          allReferrals={allReferrals}
          directoryUsers={directoryUsers}
          accountsError={accountsError}
          onSavePaymentMethods={async (methods) => {
            const saved = await savePaymentConfig(methods);
            setPaymentMethods(saved.methods);
            showToast('Payment methods saved!', 'ok');
          }}
          onToast={showToast}
        />
      )}

      {/* Login / Sign-Up Modal */}
      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onSuccess={(label, admin) => {
            if (auth.currentUser) {
              loadUserProfile(auth.currentUser.uid)
                .then((p) => {
                  if (p) setUserProfile(p);
                })
                .catch(() => {});
            }
            if (admin) {
              showToast('Signed in as Admin.');
            } else {
              showToast(`Signed in as ${label || 'user'}.`);
            }
          }}
        />
      )}

      {/* User Profile & Avatar Settings Modal */}
      {profileOpen && user && (
        <ProfileModal
          user={user}
          userProfile={userProfile}
          referralDoc={myReferralDoc}
          onProfileUpdated={(updated) => setUserProfile(updated)}
          onClose={() => setProfileOpen(false)}
          onToast={showToast}
        />
      )}

      {/* Theme & Sky Studio Modal */}
      {themeOpen && (
        <ThemeModal
          themeMode={themeMode}
          onSelectThemeMode={setThemeMode}
          isDark={isDark}
          solarInfo={solarInfo}
          geoCoords={geoCoords}
          geoBusy={geoBusy}
          geoStatusMsg={geoStatusMsg}
          onRequestLocation={() => requestUserLocation(false)}
          skyPrefs={skyPrefs}
          onUpdateSkyPrefs={(patch) => setSkyPrefs((prev) => ({ ...prev, ...patch }))}
          accentTheme={accentTheme}
          onSelectAccent={setAccentTheme}
          bgAnimation={bgAnimation}
          onSelectAnimation={setBgAnimation}
          onClose={() => setThemeOpen(false)}
        />
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed top-20 right-4 z-[70] rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-xl backdrop-blur-md ${
            toast.kind === 'err'
              ? 'border-red-500/40 bg-red-950/90 text-red-100'
              : 'border-orange-500/40 bg-zinc-900/92 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Floating Back-to-Top Button */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className="fixed right-4 bottom-20 z-40 inline-flex h-10 items-center gap-1.5 rounded-full border border-orange-500/40 bg-zinc-900/92 px-3.5 text-xs font-semibold text-white whitespace-nowrap shadow-[0_10px_30px_-8px_rgba(var(--gv-accent-rgb),0.55)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-orange-500 md:right-6 md:bottom-6"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Top</span>
        </button>
      )}
    </div>
  );
}
