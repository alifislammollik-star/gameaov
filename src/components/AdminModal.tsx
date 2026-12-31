import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  HardDrive,
  ImagePlus,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import type { DownloadMirror, Game, GameDetails, SystemSpecs } from '../types/game';
import type { GameReport } from '../lib/community';
import type { ShowcaseConfig } from '../lib/showcase';
import {
  loadProtectedGameLinks,
  type PaymentMethod,
  type PaymentRequest,
} from '../lib/payments';
import {
  EMPTY_ADMIN_KEYS,
  loadAdminIntegrationKeys,
  saveAdminIntegrationKeys,
  type AdminIntegrationKeys,
} from '../lib/adminSecrets';
import { buildBaselineDetails } from '../utils/gameSpecs';
import { lockBodyScroll } from '../utils/scrollLock';
import { AdminAccountsTab } from './AdminAccountsTab';
import { AdminPaymentsTab } from './AdminPaymentsTab';
import { AdminTasksTab } from './AdminTasksTab';
import { AdminTeamTab } from './AdminTeamTab';
import {
  buildReferralUrl,
  computeReferralStats,
  type DirectoryUser,
  type ReferralDoc,
} from '../lib/referrals';
import {
  computeLiveBalance,
  computeVisitorSnapshot,
  formatSmallUsd,
  formatUsd,
  type AdminMember,
  type AdminTask,
  type AutomationConfig,
  type VisitorStatsConfig,
} from '../lib/team';

export type AdminTab =
  | 'upload'
  | 'tasks'
  | 'payments'
  | 'accounts'
  | 'showcase'
  | 'verify'
  | 'reports'
  | 'deleted'
  | 'team'
  | 'vault';

type LinkStatus = 'working' | 'dead' | 'policy' | 'protected' | 'error';

interface CheckedMirrorResult {
  game: Game;
  mirrorLabel: string;
  url: string;
  status: LinkStatus;
  httpCode: number;
  reason: string;
}

interface AdminModalProps {
  initialTab?: AdminTab;
  editingGame?: Game | null;
  editingDetails?: GameDetails | null;
  allGames: Game[];
  deletedGames: Game[];
  verifiedIds: Set<number>;
  reports: GameReport[];
  onClose: () => void;
  onSaveGame: (game: Game, details: GameDetails) => Promise<void>;
  onDeleteGame: (game: Game) => Promise<void>;
  onRestoreGame: (gameId: number) => Promise<void>;
  onSaveVerifiedDetails: (gameId: number, details: GameDetails) => Promise<void>;
  onLoadVerifiedIds: () => Promise<number[]>;
  onOpenReportGame: (game: Game) => void;
  onToggleReportStatus: (id: string, status: 'open' | 'resolved') => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
  nextGameId: number;
  showcaseConfig: ShowcaseConfig;
  onSaveShowcase: (cfg: ShowcaseConfig) => Promise<void>;
  onPreviewIntro: () => void;
  paymentRequests: PaymentRequest[];
  paymentMethods: PaymentMethod[];
  adminEmail: string;
  adminDisplayName?: string;
  isOwner: boolean;
  adminMembers: AdminMember[];
  currentAdminMember?: AdminMember | null;
  onAdminMembersChange?: (next: AdminMember[]) => void;
  adminTasks: AdminTask[];
  automationConfig: AutomationConfig;
  visitorConfig: VisitorStatsConfig;
  onAutomationSaved: (cfg: AutomationConfig) => void;
  onVisitorConfigSaved: (cfg: VisitorStatsConfig) => void;
  myReferralCode?: string;
  myReferralDoc?: ReferralDoc | null;
  allReferrals?: ReferralDoc[];
  directoryUsers?: DirectoryUser[];
  accountsError?: string | null;
  onSavePaymentMethods: (methods: PaymentMethod[]) => Promise<void>;
  onToast?: (msg: string, kind?: 'ok' | 'err') => void;
}

const EMPTY_SPECS: SystemSpecs = {
  os: 'Windows 10 64-bit',
  processor: '',
  memory: '8 GB RAM',
  graphics: '',
  directx: 'Version 11',
  storage: '',
};

function parseSizeToMB(sizeStr: string): number {
  const clean = sizeStr.trim().toUpperCase();
  const match = clean.match(/([\d.]+)\s*(TB|GB|MB)?/);
  if (!match) return 0;
  const value = Number(match[1]);
  if (Number.isNaN(value)) return 0;
  const unit = match[2] || 'GB';
  if (unit === 'TB') return Math.round(value * 1024 * 1024);
  if (unit === 'MB') return Math.round(value);
  return Math.round(value * 1024);
}

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace(/\.?0+$/, '')} GB`;
  }
  return `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;
}

function buildArchiveBucketSlug(gameTitle: string, id: number): string {
  const base = gameTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const slug = base ? `gameaov-${base}-${id}` : `gameaov-upload-${id}`;
  return slug.length >= 5 ? slug : `gameaov-${id}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read selected image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function compressPortraitFile(file: File, maxDim = 620): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Could not compress image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode selected image.'));
    };
    img.src = objectUrl;
  });
}

export function AdminModal({
  initialTab = 'upload',
  editingGame = null,
  editingDetails = null,
  allGames,
  deletedGames,
  verifiedIds: _verifiedIds,
  reports,
  onClose,
  onSaveGame,
  onDeleteGame,
  onRestoreGame,
  onSaveVerifiedDetails: _onSaveVerifiedDetails,
  onLoadVerifiedIds: _onLoadVerifiedIds,
  onOpenReportGame,
  onToggleReportStatus,
  onDeleteReport,
  nextGameId,
  showcaseConfig,
  onSaveShowcase,
  onPreviewIntro,
  paymentRequests,
  paymentMethods,
  adminEmail,
  adminDisplayName = '',
  isOwner,
  adminMembers,
  currentAdminMember = null,
  onAdminMembersChange,
  adminTasks,
  automationConfig,
  visitorConfig,
  onAutomationSaved,
  onVisitorConfigSaved,
  myReferralCode = '',
  myReferralDoc = null,
  allReferrals = [],
  directoryUsers = [],
  accountsError = null,
  onSavePaymentMethods,
  onToast,
}: AdminModalProps) {
  const safeInitialTab: AdminTab =
    !isOwner && (initialTab === 'team' || initialTab === 'vault') ? 'upload' : initialTab;
  const [tab, setTab] = useState<AdminTab>(editingGame ? 'upload' : safeInitialTab);
  const [liveTick, setLiveTick] = useState(() => Date.now());
  const [copiedAdminRef, setCopiedAdminRef] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setLiveTick(Date.now()), 2000);
    return () => window.clearInterval(id);
  }, []);

  const adminRefUrl = myReferralCode ? buildReferralUrl('/', myReferralCode) : '';
  const adminRefSignups = myReferralDoc?.signups ?? 0;
  const adminRefClicks = myReferralDoc?.clicks ?? 0;
  const adminRefStats = computeReferralStats(adminRefSignups, adminRefClicks);

  const visitorSnapshot = computeVisitorSnapshot(visitorConfig, liveTick);
  const myLiveBalance = currentAdminMember
    ? computeLiveBalance(currentAdminMember, adminTasks, liveTick)
    : 0;
  const totalTeamBalance = adminMembers.reduce(
    (sum, m) => sum + computeLiveBalance(m, adminTasks, liveTick),
    0
  );
  const pendingPaymentsCount = paymentRequests.filter((r) => r.status === 'pending').length;
  const cleanEmail = adminEmail.trim().toLowerCase();
  const pendingTasksCount = adminTasks.filter(
    (t) =>
      t.status === 'pending' &&
      (isOwner || t.targetEmail === 'all' || (cleanEmail && t.targetEmail === cleanEmail))
  ).length;
  const [activeEditGame, setActiveEditGame] = useState<Game | null>(editingGame);

  // Form states for Add / Edit Game
  const [title, setTitle] = useState('');
  const [size, setSize] = useState('');
  const [build, setBuild] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [links, setLinks] = useState<DownloadMirror[]>([{ label: 'Fast Download', url: '' }]);
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('');
  const [developer, setDeveloper] = useState('');
  const [publisher, setPublisher] = useState('');
  const [releaseYear, setReleaseYear] = useState('');
  const [mode, setMode] = useState('Single-player');
  const [highlightsText, setHighlightsText] = useState('');
  const [minSpecs, setMinSpecs] = useState<SystemSpecs>(EMPTY_SPECS);
  const [recSpecs, setRecSpecs] = useState<SystemSpecs>(EMPTY_SPECS);
  const [verifiedOnline, setVerifiedOnline] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('৳');
  const [paymentNote, setPaymentNote] = useState('');

  const [smartPasteText, setSmartPasteText] = useState('');
  const [parsingAI, setParsingAI] = useState(false);
  const [smartMsg, setSmartMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [fetchingOnline, setFetchingOnline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Ephemeral Firestore API Vault state (loaded only for active admin session, cleared on unmount)
  const [vaultKeys, setVaultKeys] = useState<AdminIntegrationKeys>(() => ({ ...EMPTY_ADMIN_KEYS }));
  const [vaultLoading, setVaultLoading] = useState(true);
  const [vaultSaving, setVaultSaving] = useState(false);
  const [vaultMsg, setVaultMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showVaultSecrets, setShowVaultSecrets] = useState(false);

  // ImgBB direct cover photo upload state
  const [uploadingImgbb, setUploadingImgbb] = useState(false);
  const [imgbbStatus, setImgbbStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const imgbbInputRef = useRef<HTMLInputElement>(null);

  // Internet Archive large file direct upload state
  const [archiveBucketInput, setArchiveBucketInput] = useState('');
  const [archiveUploading, setArchiveUploading] = useState(false);
  const [archiveProgressPct, setArchiveProgressPct] = useState(0);
  const [archiveUploadedBytes, setArchiveUploadedBytes] = useState(0);
  const [archiveTotalBytes, setArchiveTotalBytes] = useState(0);
  const [archiveStatus, setArchiveStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const archiveInputRef = useRef<HTMLInputElement>(null);
  const archiveXhrRef = useRef<XMLHttpRequest | null>(null);

  // Download link checker state (defaults to full catalog scan)
  const [scanLimit, setScanLimit] = useState(999999);
  const [scanRunning, setScanRunning] = useState(false);
  const [scanCurrent, setScanCurrent] = useState('');
  const [scanCheckedCount, setScanCheckedCount] = useState(0);
  const [scanTotalCount, setScanTotalCount] = useState(0);
  const [linkResults, setLinkResults] = useState<CheckedMirrorResult[]>([]);
  const [checkedUrls, setCheckedUrls] = useState<Set<string>>(() => new Set());
  const [linkFilter, setLinkFilter] = useState<'all' | 'issues' | LinkStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [reportFilter, setReportFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  // Showcase & Intro studio state (Owner + separate Admin photos + direct music link)
  const [scPhotos, setScPhotos] = useState<string[]>(showcaseConfig.photos);
  const [scAdminPhotos, setScAdminPhotos] = useState<string[]>(showcaseConfig.adminPhotos ?? []);
  const [scAdminName, setScAdminName] = useState<string>(
    showcaseConfig.adminName || (!isOwner ? adminDisplayName : '')
  );
  const [scMusicUrl, setScMusicUrl] = useState<string>(showcaseConfig.musicUrl);
  const [scPhotoUrlInput, setScPhotoUrlInput] = useState('');
  const [scAdminUrlInput, setScAdminUrlInput] = useState('');
  const [scUploading, setScUploading] = useState(false);
  const [scAdminUploading, setScAdminUploading] = useState(false);
  const [scSaving, setScSaving] = useState(false);
  const [scMsg, setScMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [scAudioPlaying, setScAudioPlaying] = useState(false);
  const scPhotoInputRef = useRef<HTMLInputElement>(null);
  const scAdminPhotoInputRef = useRef<HTMLInputElement>(null);
  const scAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopScanRef = useRef(false);
  const runningRef = useRef(false);
  runningRef.current = scanRunning || archiveUploading;

  useEffect(() => {
    setScPhotos(showcaseConfig.photos);
    setScAdminPhotos(showcaseConfig.adminPhotos ?? []);
    setScAdminName(showcaseConfig.adminName || (!isOwner ? adminDisplayName : ''));
    setScMusicUrl(showcaseConfig.musicUrl);
  }, [showcaseConfig, isOwner, adminDisplayName]);

  // Populate fields when opening for Edit vs Add
  useEffect(() => {
    setActiveEditGame(editingGame);
  }, [editingGame]);

  useEffect(() => {
    if (activeEditGame) {
      const matchingDetails =
        editingGame && activeEditGame.id === editingGame.id ? editingDetails : null;
      const base = matchingDetails ?? buildBaselineDetails(activeEditGame);
      setTitle(activeEditGame.title);
      setSize(activeEditGame.size);
      setBuild(activeEditGame.build);
      setImageUrl(activeEditGame.imageUrl);
      setLinks(activeEditGame.links.length > 0 ? activeEditGame.links : [{ label: 'Fast Download', url: '' }]);
      setDescription(base.description);
      setGenre(base.genre);
      setDeveloper(base.developer);
      setPublisher(base.publisher || '');
      setReleaseYear(base.releaseYear);
      setMode(base.mode);
      setHighlightsText(base.highlights.join('\n'));
      setMinSpecs(base.minSpecs);
      setRecSpecs(base.recSpecs);
      setVerifiedOnline(base.verifiedOnline);
      setIsPremium(Boolean(activeEditGame.isPremium));
      setPrice(activeEditGame.price ? String(activeEditGame.price) : '');
      setCurrency(activeEditGame.currency || '৳');
      setPaymentNote(activeEditGame.paymentNote || '');
      if (activeEditGame.isPremium && activeEditGame.links.length === 0) {
        loadProtectedGameLinks(activeEditGame.id).then((protectedLinks) => {
          if (protectedLinks.length > 0) setLinks(protectedLinks);
        });
      }
    } else {
      setTitle('');
      setSize('');
      setBuild('');
      setImageUrl('');
      setLinks([{ label: 'Fast Download', url: '' }]);
      setDescription('');
      setGenre('');
      setDeveloper('');
      setPublisher('');
      setReleaseYear('');
      setMode('Single-player');
      setHighlightsText('');
      setMinSpecs(EMPTY_SPECS);
      setRecSpecs(EMPTY_SPECS);
      setVerifiedOnline(false);
      setIsPremium(false);
      setPrice('');
      setCurrency('৳');
      setPaymentNote('');
    }
    setFormMsg(null);
  }, [activeEditGame, editingGame, editingDetails]);

  useEffect(() => lockBodyScroll(), []);

  // Sync keyboard escape listener
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !runningRef.current) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // Load admin API vault keys from Firestore server only while Admin Console is open
  useEffect(() => {
    let active = true;
    setVaultLoading(true);
    loadAdminIntegrationKeys()
      .then((keys) => {
        if (active) {
          setVaultKeys(keys);
          setVaultLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setVaultLoading(false);
          setVaultMsg({
            type: 'err',
            text:
              err instanceof Error
                ? `Could not load API Vault from Firestore: ${err.message}`
                : 'Could not load API Vault from Firestore.',
          });
        }
      });

    return () => {
      active = false;
      stopScanRef.current = true;
      archiveXhrRef.current?.abort();
      scAudioRef.current?.pause();
      setVaultKeys({ ...EMPTY_ADMIN_KEYS });
    };
  }, []);

  const handleSaveVaultKeys = async (e: FormEvent) => {
    e.preventDefault();
    setVaultSaving(true);
    setVaultMsg(null);
    try {
      const saved = await saveAdminIntegrationKeys(vaultKeys);
      setVaultKeys(saved);
      setVaultMsg({
        type: 'ok',
        text: 'API keys saved securely in Firestore (adminSecrets/integrations).',
      });
    } catch (err) {
      setVaultMsg({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to save API keys. Make sure updated firestore.rules are published.',
      });
    } finally {
      setVaultSaving(false);
    }
  };

  const uploadViaImgbb = async (rawDataUrl: string, name: string): Promise<string> => {
    const apiKey = vaultKeys.imgbbApiKey.trim();
    if (!apiKey) {
      throw new Error('ImgBB API key is missing. Add it inside API Vault first.');
    }
    const resp = await fetch('/api/upload-imgbb', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-imgbb-api-key': apiKey,
      },
      body: JSON.stringify({
        imageBase64: rawDataUrl,
        name,
      }),
    });
    const data = (await resp.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (!resp.ok || !data?.url) {
      throw new Error(data?.error || `ImgBB upload failed (HTTP ${resp.status}).`);
    }
    return String(data.url);
  };

  const handleShowcaseFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const validImages = files.filter((f) => f.type.startsWith('image/'));
    if (validImages.length === 0) {
      setScMsg({ type: 'err', text: 'Please select valid image files (JPG, PNG, WebP).' });
      return;
    }

    const remainingSlots = Math.max(0, 8 - scPhotos.length);
    if (remainingSlots === 0) {
      setScMsg({ type: 'err', text: 'Maximum 8 showcase photos allowed. Delete one before adding more.' });
      return;
    }

    const chosen = validImages.slice(0, remainingSlots);
    const hasImgbb = Boolean(vaultKeys.imgbbApiKey.trim());
    setScUploading(true);
    setScMsg(null);
    const added: string[] = [];

    try {
      for (const file of chosen) {
        if (hasImgbb) {
          const rawDataUrl = await readFileAsDataUrl(file);
          const hostedUrl = await uploadViaImgbb(rawDataUrl, `showcase-${Date.now()}`);
          added.push(hostedUrl);
        } else {
          const compressed = await compressPortraitFile(file, 620);
          added.push(compressed);
        }
      }

      if (added.length > 0) {
        setScPhotos((prev) => [...prev, ...added].slice(0, 8));
        setScMsg({
          type: 'ok',
          text: hasImgbb
            ? `${added.length} photo${added.length > 1 ? 's' : ''} uploaded to ImgBB! Click "Save Showcase" to publish live.`
            : `${added.length} photo${added.length > 1 ? 's' : ''} prepared locally. Save an ImgBB key in API Vault for direct hosting, then click "Save Showcase".`,
        });
      }
    } catch (err) {
      if (added.length > 0) {
        setScPhotos((prev) => [...prev, ...added].slice(0, 8));
      }
      setScMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to upload selected photos.',
      });
    } finally {
      setScUploading(false);
    }
  };

  const handleAddShowcaseUrl = () => {
    const clean = scPhotoUrlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\//i.test(clean) && !clean.startsWith('data:image/')) {
      setScMsg({ type: 'err', text: 'Enter a valid http/https image URL.' });
      return;
    }
    if (scPhotos.length >= 8) {
      setScMsg({ type: 'err', text: 'Maximum 8 showcase photos allowed.' });
      return;
    }
    if (scPhotos.includes(clean)) {
      setScMsg({ type: 'err', text: 'This image is already added.' });
      return;
    }
    setScPhotos((prev) => [...prev, clean]);
    setScPhotoUrlInput('');
    setScMsg({ type: 'ok', text: 'Photo added to list. Click "Save Showcase" to apply.' });
  };

  const handleMoveShowcasePhoto = (idx: number, dir: -1 | 1) => {
    setScPhotos((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleToggleMusicTest = () => {
    const audio = scAudioRef.current;
    if (!audio) return;
    const url = scMusicUrl.trim();
    if (!url) {
      setScMsg({ type: 'err', text: 'Paste a direct MP3 / audio link first to test it.' });
      return;
    }
    if (scAudioPlaying) {
      audio.pause();
      setScAudioPlaying(false);
      return;
    }
    audio.src = url;
    audio.volume = 0.72;
    audio
      .play()
      .then(() => {
        setScAudioPlaying(true);
        setScMsg(null);
      })
      .catch(() => {
        setScAudioPlaying(false);
        setScMsg({
          type: 'err',
          text: 'Could not play this link. Make sure it is a direct .mp3/.wav/.ogg/.m4a audio URL.',
        });
      });
  };

  const handleAdminFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const validImages = files.filter((f) => f.type.startsWith('image/'));
    if (validImages.length === 0) {
      setScMsg({ type: 'err', text: 'Please select valid image files (JPG, PNG, WebP).' });
      return;
    }

    const remainingSlots = Math.max(0, 8 - scAdminPhotos.length);
    if (remainingSlots === 0) {
      setScMsg({ type: 'err', text: 'Maximum 8 admin photos allowed. Delete one before adding more.' });
      return;
    }

    const chosen = validImages.slice(0, remainingSlots);
    const hasImgbb = Boolean(vaultKeys.imgbbApiKey.trim());
    setScAdminUploading(true);
    setScMsg(null);
    const added: string[] = [];

    try {
      for (const file of chosen) {
        if (hasImgbb) {
          const rawDataUrl = await readFileAsDataUrl(file);
          const hostedUrl = await uploadViaImgbb(rawDataUrl, `admin-showcase-${Date.now()}`);
          added.push(hostedUrl);
        } else {
          const compressed = await compressPortraitFile(file, 620);
          added.push(compressed);
        }
      }

      if (added.length > 0) {
        setScAdminPhotos((prev) => [...prev, ...added].slice(0, 8));
        if (!scAdminName.trim() && adminDisplayName.trim() && !isOwner) {
          setScAdminName(adminDisplayName.trim());
        }
        setScMsg({
          type: 'ok',
          text: `${added.length} admin photo${added.length > 1 ? 's' : ''} ready! Click "Save Showcase" to publish live.`,
        });
      }
    } catch (err) {
      if (added.length > 0) {
        setScAdminPhotos((prev) => [...prev, ...added].slice(0, 8));
      }
      setScMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to upload admin photos.',
      });
    } finally {
      setScAdminUploading(false);
    }
  };

  const handleAddAdminPhotoUrl = () => {
    const clean = scAdminUrlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\//i.test(clean) && !clean.startsWith('data:image/')) {
      setScMsg({ type: 'err', text: 'Enter a valid http/https image URL.' });
      return;
    }
    if (scAdminPhotos.length >= 8) {
      setScMsg({ type: 'err', text: 'Maximum 8 admin photos allowed.' });
      return;
    }
    if (scAdminPhotos.includes(clean)) {
      setScMsg({ type: 'err', text: 'This admin photo is already added.' });
      return;
    }
    setScAdminPhotos((prev) => [...prev, clean]);
    if (!scAdminName.trim() && adminDisplayName.trim() && !isOwner) {
      setScAdminName(adminDisplayName.trim());
    }
    setScAdminUrlInput('');
    setScMsg({ type: 'ok', text: 'Admin photo added to list. Click "Save Showcase" to apply.' });
  };

  const handleMoveAdminPhoto = (idx: number, dir: -1 | 1) => {
    setScAdminPhotos((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleSaveShowcaseSubmit = async () => {
    setScSaving(true);
    setScMsg(null);
    try {
      const hasImgbb = Boolean(vaultKeys.imgbbApiKey.trim());
      let finalPhotos = [...scPhotos];
      let finalAdminPhotos = [...scAdminPhotos];

      if (hasImgbb && finalPhotos.some((p) => p.startsWith('data:image/'))) {
        const uploadedList: string[] = [];
        for (let i = 0; i < finalPhotos.length; i++) {
          const item = finalPhotos[i];
          if (item.startsWith('data:image/')) {
            const url = await uploadViaImgbb(item, `showcase-${Date.now()}-${i + 1}`);
            uploadedList.push(url);
          } else {
            uploadedList.push(item);
          }
        }
        finalPhotos = uploadedList;
        setScPhotos(finalPhotos);
      }

      if (hasImgbb && finalAdminPhotos.some((p) => p.startsWith('data:image/'))) {
        const uploadedAdminList: string[] = [];
        for (let i = 0; i < finalAdminPhotos.length; i++) {
          const item = finalAdminPhotos[i];
          if (item.startsWith('data:image/')) {
            const url = await uploadViaImgbb(item, `admin-showcase-${Date.now()}-${i + 1}`);
            uploadedAdminList.push(url);
          } else {
            uploadedAdminList.push(item);
          }
        }
        finalAdminPhotos = uploadedAdminList;
        setScAdminPhotos(finalAdminPhotos);
      }

      const resolvedAdminName =
        scAdminName.trim() || (!isOwner && adminDisplayName.trim() ? adminDisplayName.trim() : '');

      await onSaveShowcase({
        photos: finalPhotos,
        adminPhotos: finalAdminPhotos,
        adminName: resolvedAdminName,
        musicUrl: scMusicUrl.trim(),
      });
      setScAdminName(resolvedAdminName);
      setScMsg({
        type: 'ok',
        text: 'Showcase photos saved live to Firestore!',
      });
    } catch (err) {
      setScMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save showcase settings.',
      });
    } finally {
      setScSaving(false);
    }
  };

  const handleImgbbFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setImgbbStatus({ type: 'err', text: 'Select a valid image file (PNG, JPG, WebP, GIF).' });
      return;
    }
    if (file.size > 32 * 1024 * 1024) {
      setImgbbStatus({ type: 'err', text: 'ImgBB supports images up to 32 MB.' });
      return;
    }
    if (!vaultKeys.imgbbApiKey.trim()) {
      setImgbbStatus({
        type: 'err',
        text: 'ImgBB API key not found in Firestore Vault. Open the API Vault tab to add it.',
      });
      return;
    }

    setUploadingImgbb(true);
    setImgbbStatus(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const resp = await fetch('/api/upload-imgbb', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-imgbb-api-key': vaultKeys.imgbbApiKey.trim(),
        },
        body: JSON.stringify({
          imageBase64: dataUrl,
          name: title.trim() || file.name.replace(/\.[^.]+$/, ''),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.url) {
        throw new Error(data.error || 'ImgBB upload failed.');
      }
      setImageUrl(data.url);
      setImgbbStatus({ type: 'ok', text: 'Uploaded to ImgBB and applied cover URL!' });
    } catch (err) {
      setImgbbStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'ImgBB upload error.',
      });
    } finally {
      setUploadingImgbb(false);
    }
  };

  const handleArchiveFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!vaultKeys.archiveAccessKey.trim() || !vaultKeys.archiveSecretKey.trim()) {
      setArchiveStatus({
        type: 'err',
        text: 'Internet Archive S3 keys missing. Open the API Vault tab and save them first.',
      });
      return;
    }

    const targetId = activeEditGame ? activeEditGame.id : nextGameId;
    const bucket = (
      archiveBucketInput.trim() || buildArchiveBucketSlug(title.trim() || file.name, targetId)
    )
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[-_.]+|[-_.]+$/g, '')
      .slice(0, 90);
    const filename = file.name.replace(/[^a-zA-Z0-9._()-]+/g, '_').slice(0, 160);

    setArchiveUploading(true);
    setArchiveProgressPct(0);
    setArchiveUploadedBytes(0);
    setArchiveTotalBytes(file.size);
    setArchiveStatus(null);

    const xhr = new XMLHttpRequest();
    archiveXhrRef.current = xhr;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        setArchiveUploadedBytes(ev.loaded);
        setArchiveTotalBytes(ev.total);
        setArchiveProgressPct(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      archiveXhrRef.current = null;
      setArchiveUploading(false);
      let data: { ok?: boolean; url?: string; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }

      if (xhr.status >= 200 && xhr.status < 300 && data.url) {
        setArchiveProgressPct(100);
        setArchiveUploadedBytes(file.size);
        setLinks((prev) => {
          if (prev.length === 1 && !prev[0].url.trim()) {
            return [{ label: 'Archive.org Direct', url: data.url! }];
          }
          return [...prev, { label: 'Archive.org Direct', url: data.url! }];
        });
        if (!size.trim()) {
          setSize(formatBytesHuman(file.size));
        }
        setArchiveStatus({
          type: 'ok',
          text: `Uploaded (${formatBytesHuman(file.size)}) and added Archive.org download mirror!`,
        });
      } else {
        setArchiveStatus({
          type: 'err',
          text: data.error || `Internet Archive upload failed (HTTP ${xhr.status}).`,
        });
      }
    };

    xhr.onerror = () => {
      archiveXhrRef.current = null;
      setArchiveUploading(false);
      setArchiveStatus({ type: 'err', text: 'Network error during Internet Archive upload.' });
    };

    xhr.onabort = () => {
      archiveXhrRef.current = null;
      setArchiveUploading(false);
      setArchiveStatus({ type: 'err', text: 'Archive.org upload cancelled.' });
    };

    xhr.open('POST', '/api/upload-archive');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('x-ia-access-key', vaultKeys.archiveAccessKey.trim());
    xhr.setRequestHeader('x-ia-secret-key', vaultKeys.archiveSecretKey.trim());
    xhr.setRequestHeader('x-ia-bucket', bucket);
    xhr.setRequestHeader('x-ia-filename', filename);
    if (title.trim()) {
      xhr.setRequestHeader('x-ia-title', title.trim());
    }
    xhr.send(file);
  };

  const handleAutoFetchOnline = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormMsg({ type: 'err', text: 'Enter the full game title first.' });
      return;
    }
    setFetchingOnline(true);
    setFormMsg(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (vaultKeys.geminiApiKey.trim()) {
        headers['x-gemini-api-key'] = vaultKeys.geminiApiKey.trim();
      }
      const resp = await fetch('/api/game-details', {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: cleanTitle, size: size.trim(), build: build.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Online verification failed.');
      }
      setDescription(data.description || '');
      setGenre(data.genre || '');
      setDeveloper(data.developer || '');
      setPublisher(data.publisher || '');
      setReleaseYear(data.releaseYear || '');
      setMode(data.mode || 'Single-player');
      setHighlightsText(Array.isArray(data.highlights) ? data.highlights.join('\n') : '');
      if (data.minSpecs) setMinSpecs(data.minSpecs);
      if (data.recSpecs) setRecSpecs(data.recSpecs);
      setVerifiedOnline(true);
      setFormMsg({ type: 'ok', text: 'Verified online with Gemini 3 Flash and filled description & PC specs!' });
    } catch (err) {
      setFormMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to fetch online info.',
      });
    } finally {
      setFetchingOnline(false);
    }
  };

  const handleSmartParse = async () => {
    const clean = smartPasteText.trim();
    if (!clean) {
      setSmartMsg({ type: 'err', text: 'Paste game title, photo link, download links, or notes first.' });
      return;
    }
    setParsingAI(true);
    setSmartMsg(null);
    setFormMsg(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (vaultKeys.geminiApiKey.trim()) {
        headers['x-gemini-api-key'] = vaultKeys.geminiApiKey.trim();
      }
      const resp = await fetch('/api/parse-game', {
        method: 'POST',
        headers,
        body: JSON.stringify({ rawText: clean }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'AI parsing failed.');
      }
      if (data.title) setTitle(data.title);
      if (data.size) setSize(data.size);
      if (data.build) setBuild(data.build);
      if (data.imageUrl) setImageUrl(data.imageUrl);
      if (Array.isArray(data.links) && data.links.length > 0) {
        setLinks(data.links);
      }
      if (data.description) setDescription(data.description);
      if (data.genre) setGenre(data.genre);
      if (data.developer) setDeveloper(data.developer);
      if (data.publisher) setPublisher(data.publisher);
      if (data.releaseYear) setReleaseYear(data.releaseYear);
      if (data.mode) setMode(data.mode);
      if (Array.isArray(data.highlights) && data.highlights.length > 0) {
        setHighlightsText(data.highlights.join('\n'));
      }
      if (data.minSpecs) setMinSpecs(data.minSpecs);
      if (data.recSpecs) setRecSpecs(data.recSpecs);
      setSmartMsg({
        type: 'ok',
        text: 'All fields organized! Review below and click Publish Game.',
      });
    } catch (err) {
      setSmartMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to organize fields with AI.',
      });
    } finally {
      setParsingAI(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormMsg({ type: 'err', text: 'Game title is required.' });
      return;
    }
    const validLinks = links
      .map((l) => ({ label: l.label.trim() || 'Download', url: l.url.trim() }))
      .filter((l) => l.url.length > 0);

    if (validLinks.length === 0) {
      setFormMsg({ type: 'err', text: 'Add at least one download mirror URL.' });
      return;
    }

    const cleanSize = size.trim() || 'Size unlisted';
    const sizeMB = parseSizeToMB(cleanSize);
    const id = activeEditGame ? activeEditGame.id : nextGameId;

    const parsedPrice = Number(price.trim());
    const newGame: Game = {
      id,
      page: activeEditGame ? activeEditGame.page : 1,
      title: cleanTitle,
      size: cleanSize,
      sizeMB,
      build: build.trim(),
      pageUrl: activeEditGame?.pageUrl || '',
      imageUrl: imageUrl.trim(),
      links: validLinks,
      isCustom: true,
      isPremium,
      price: isPremium && Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0,
      currency: isPremium ? currency : '৳',
      paymentNote: isPremium ? paymentNote.trim() : '',
      mirrorCount: validLinks.length,
    };

    const baseline = buildBaselineDetails(newGame);
    const highlights = highlightsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const details: GameDetails = {
      description: description.trim() || baseline.description,
      genre: genre.trim() || baseline.genre,
      developer: developer.trim() || baseline.developer,
      publisher: publisher.trim(),
      releaseYear: releaseYear.trim() || baseline.releaseYear,
      mode: mode.trim() || 'Single-player',
      highlights: highlights.length > 0 ? highlights : baseline.highlights,
      minSpecs: {
        os: minSpecs.os.trim() || baseline.minSpecs.os,
        processor: minSpecs.processor.trim() || baseline.minSpecs.processor,
        memory: minSpecs.memory.trim() || baseline.minSpecs.memory,
        graphics: minSpecs.graphics.trim() || baseline.minSpecs.graphics,
        directx: minSpecs.directx.trim() || baseline.minSpecs.directx,
        storage: minSpecs.storage.trim() || baseline.minSpecs.storage,
      },
      recSpecs: {
        os: recSpecs.os.trim() || baseline.recSpecs.os,
        processor: recSpecs.processor.trim() || baseline.recSpecs.processor,
        memory: recSpecs.memory.trim() || baseline.recSpecs.memory,
        graphics: recSpecs.graphics.trim() || baseline.recSpecs.graphics,
        directx: recSpecs.directx.trim() || baseline.recSpecs.directx,
        storage: recSpecs.storage.trim() || baseline.recSpecs.storage,
      },
      verifiedOnline,
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    setFormMsg(null);
    try {
      await onSaveGame(newGame, details);
      setFormMsg({
        type: 'ok',
        text: activeEditGame ? 'Game updated in Firestore!' : 'New game published to Firestore!',
      });
      if (!activeEditGame) {
        setTimeout(() => onClose(), 800);
      }
    } catch (err) {
      setFormMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save to Firestore. Check your rules.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStartLinkScan = async (forceRescan = false) => {
    const allTargets: { game: Game; mirrorLabel: string; url: string }[] = [];
    for (const game of allGames) {
      if (game.links.length === 0) {
        allTargets.push({ game, mirrorLabel: 'Missing Mirror', url: '' });
        continue;
      }
      for (const mirror of game.links) {
        const cleanUrl = (mirror.url || '').trim();
        if (forceRescan || !checkedUrls.has(cleanUrl)) {
          allTargets.push({ game, mirrorLabel: mirror.label || 'Download', url: cleanUrl });
        }
      }
    }

    const queue = allTargets.slice(0, scanLimit);
    if (queue.length === 0) return;

    stopScanRef.current = false;
    setScanRunning(true);
    setScanCheckedCount(0);
    setScanTotalCount(queue.length);
    if (forceRescan) {
      setLinkResults([]);
      setCheckedUrls(new Set());
    }

    for (let i = 0; i < queue.length; i++) {
      if (stopScanRef.current) break;
      const item = queue[i];
      setScanCurrent(`${item.game.title} — ${item.mirrorLabel}`);

      let result: { status: LinkStatus; httpCode: number; reason: string };
      // Instant browser-side pre-validation before hitting probe endpoint
      if (!item.url) {
        result = { status: 'dead', httpCode: 0, reason: 'No download URL' };
      } else {
        try {
          const parsed = new URL(item.url);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            result = { status: 'dead', httpCode: 0, reason: 'Invalid URL protocol' };
          } else {
            const resp = await fetch('/api/check-link', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: item.url }),
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Check failed');
            result = {
              status: (data.status as LinkStatus) || 'error',
              httpCode: Number(data.httpCode || 0),
              reason: String(data.reason || 'Checked'),
            };
          }
        } catch (err) {
          result = {
            status: 'error',
            httpCode: 0,
            reason: err instanceof Error ? err.message : 'Check failed',
          };
        }
      }

      const entry: CheckedMirrorResult = {
        game: item.game,
        mirrorLabel: item.mirrorLabel,
        url: item.url,
        ...result,
      };

      setCheckedUrls((prev) => {
        const next = new Set(prev);
        next.add(item.url);
        return next;
      });
      setLinkResults((prev) => [entry, ...prev.filter((r) => !(r.game.id === entry.game.id && r.url === entry.url))]);
      setScanCheckedCount(i + 1);
    }

    setScanCurrent('');
    setScanRunning(false);
  };

  const countByStatus = (st: LinkStatus) => linkResults.filter((r) => r.status === st).length;
  const workingCount = countByStatus('working');
  const deadCount = countByStatus('dead');
  const policyCount = countByStatus('policy');
  const protectedCount = countByStatus('protected');
  const errorCount = countByStatus('error');
  const issuesCount = deadCount + policyCount + errorCount;

  const filteredLinkResults = linkResults.filter((r) => {
    if (linkFilter === 'all') return true;
    if (linkFilter === 'issues') return r.status === 'dead' || r.status === 'policy' || r.status === 'error';
    return r.status === linkFilter;
  });

  const scanPct = scanTotalCount > 0 ? Math.round((scanCheckedCount / scanTotalCount) * 100) : 0;

  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const filteredReports = reports.filter((r) => {
    if (reportFilter === 'all') return true;
    return r.status === reportFilter;
  });

  const configuredServicesCount =
    (vaultKeys.archiveAccessKey && vaultKeys.archiveSecretKey ? 1 : 0) +
    (vaultKeys.imgbbApiKey ? 1 : 0) +
    (vaultKeys.geminiApiKey ? 1 : 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 backdrop-blur-md modal-backdrop-in sm:p-6"
      onClick={() => !scanRunning && !archiveUploading && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Admin Console"
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl modal-panel-in dark:border-white/[0.12] dark:bg-[#0E0E13]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-3.5 dark:border-white/[0.08] sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/15 text-orange-500">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                {activeEditGame ? `Edit Game — #${activeEditGame.id}` : 'Admin Console'}
              </h2>
              <p className="text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                {allGames.length.toLocaleString()} games live from Firestore
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={scanRunning || archiveUploading}
            onClick={onClose}
            aria-label="Close admin panel"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 transition-colors hover:bg-orange-500 hover:text-white disabled:opacity-40 dark:bg-white/[0.07] dark:text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-200/80 px-4 py-2.5 dark:border-white/[0.07] sm:px-6">
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'upload'
                ? 'bg-orange-500 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{activeEditGame ? 'Edit Game' : 'Upload Game'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tasks')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'tasks'
                ? 'bg-orange-500 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Tasks</span>
            {pendingTasksCount > 0 && (
              <span
                className={`ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                  tab === 'tasks' ? 'bg-white text-orange-600' : 'bg-red-500 text-white'
                }`}
              >
                {pendingTasksCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'payments'
                ? 'bg-yellow-400 text-zinc-950 font-bold'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Payments</span>
            {pendingPaymentsCount > 0 && (
              <span className="ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
                {pendingPaymentsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('accounts')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'accounts'
                ? 'bg-orange-500 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Accounts ({directoryUsers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('showcase')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'showcase'
                ? 'bg-orange-500 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Showcase ({isOwner ? scPhotos.length + scAdminPhotos.length : scAdminPhotos.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('verify')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'verify'
                ? 'bg-orange-500 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Check Links ({issuesCount > 0 ? `${issuesCount} issue` : linkResults.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'reports'
                ? 'bg-orange-500 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            <span>Reports</span>
            {openReportsCount > 0 && (
              <span
                className={`ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                  tab === 'reports' ? 'bg-white text-orange-600' : 'bg-red-500 text-white'
                }`}
              >
                {openReportsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('deleted')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'deleted'
                ? 'bg-orange-500 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Deleted ({deletedGames.length})</span>
          </button>
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => setTab('team')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                  tab === 'team'
                    ? 'bg-orange-500 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Team ({adminMembers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('vault')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                  tab === 'vault'
                    ? 'bg-orange-500 text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>API Vault ({configuredServicesCount}/3)</span>
              </button>
            </>
          )}
        </div>

        {/* Live Visitors & Admin Wallet Strip */}
        {(visitorConfig.enabled || (!isOwner && currentAdminMember) || (isOwner && adminMembers.length > 0)) && (
          <div className="grid grid-cols-2 gap-2 border-b border-zinc-200/80 bg-zinc-50/70 px-4 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02] sm:grid-cols-4 sm:px-6">
            {visitorConfig.enabled && (
              <>
                <div className="flex items-center gap-2 rounded-lg border border-sky-500/20 bg-white px-2.5 py-1.5 dark:bg-[#13131A]">
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Monthly Visits
                    </p>
                    <p className="font-mono text-xs font-extrabold text-zinc-900 tabular-nums dark:text-white">
                      {visitorSnapshot.monthly.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-orange-500/20 bg-white px-2.5 py-1.5 dark:bg-[#13131A]">
                  <Users className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Today · Asia
                    </p>
                    <p className="font-mono text-xs font-extrabold text-zinc-900 tabular-nums dark:text-white">
                      {visitorSnapshot.daily.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-white px-2.5 py-1.5 dark:bg-[#13131A]">
                  <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <Activity className="relative h-2.5 w-2.5 text-emerald-500" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Active Now
                    </p>
                    <p className="font-mono text-xs font-extrabold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {visitorSnapshot.live.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>
              </>
            )}

            {!isOwner && currentAdminMember ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.08] px-2.5 py-1.5 dark:bg-emerald-500/[0.12]">
                <Wallet className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-300/90">
                    My Balance
                  </p>
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className="font-mono text-xs font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
                      {formatUsd(myLiveBalance)}
                    </span>
                    {currentAdminMember.enabled && (currentAdminMember.taskReward > 0 || currentAdminMember.balanceRatePerHour > 0) && (
                      <span className="text-[9px] font-semibold text-emerald-600/90 tabular-nums dark:text-emerald-400">
                        {currentAdminMember.taskReward > 0 ? `+${formatSmallUsd(currentAdminMember.taskReward)}/task` : ''}
                        {currentAdminMember.taskReward > 0 && currentAdminMember.balanceRatePerHour > 0 ? ' · ' : ''}
                        {currentAdminMember.balanceRatePerHour > 0 ? `+${formatSmallUsd(currentAdminMember.balanceRatePerHour)}/hr` : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : isOwner && adminMembers.length > 0 ? (
              <button
                type="button"
                onClick={() => setTab('team')}
                className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-2.5 py-1.5 text-left transition-colors hover:bg-emerald-500/[0.12]"
              >
                <Wallet className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-300/90">
                    Team Balance
                  </p>
                  <p className="font-mono text-xs font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
                    {formatUsd(totalTeamBalance)}
                  </p>
                </div>
              </button>
            ) : null}
          </div>
        )}

        {/* Admin Full-Site Referral Link Bar */}
        {adminRefUrl && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 bg-sky-500/[0.05] px-4 py-2 dark:border-white/[0.07] dark:bg-sky-500/[0.07] sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Share2 className="h-3.5 w-3.5 shrink-0 text-sky-500" />
              <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 sm:inline">
                My Ref Link:
              </span>
              <input
                type="text"
                readOnly
                value={adminRefUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-7 min-w-0 flex-1 rounded-md border border-sky-500/25 bg-white px-2 font-mono text-[10px] text-zinc-800 dark:bg-[#0E0E14] dark:text-zinc-200"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(adminRefUrl);
                    setCopiedAdminRef(true);
                    onToast?.('Your website referral link copied!', 'ok');
                    window.setTimeout(() => setCopiedAdminRef(false), 1800);
                  } catch {
                    onToast?.('Could not copy link.', 'err');
                  }
                }}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-sky-600 px-2.5 text-[10px] font-bold text-white hover:bg-sky-500"
              >
                {copiedAdminRef ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedAdminRef ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold tabular-nums">
              <span className="rounded bg-white px-2 py-0.5 font-mono text-zinc-700 ring-1 ring-zinc-200 dark:bg-[#111118] dark:text-zinc-200 dark:ring-white/10">
                {adminRefSignups} ref · {adminRefClicks} clicks
              </span>
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-mono text-amber-700 dark:text-amber-300">
                <Trophy className="h-2.5 w-2.5" />
                Lv {adminRefStats.level} ({adminRefStats.points} pts)
              </span>
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'upload' && (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* AI Smart Paste — Paste messy info, auto-fills every field below */}
              <div className="rounded-xl border border-orange-500/30 bg-orange-500/[0.06] p-4 dark:bg-orange-500/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500/20 text-orange-500">
                      <Wand2 className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <h3 className="font-display text-xs font-extrabold text-zinc-900 dark:text-white">
                        AI Smart Paste (Auto-Fill Form)
                      </h3>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Paste any messy game text with image URL &amp; download links — AI places every field accurately below.
                      </p>
                    </div>
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={smartPasteText}
                  onChange={(e) => setSmartPasteText(e.target.value)}
                  placeholder="Paste game name, size, version, cover photo link, download link(s), and notes here in any order..."
                  className="mt-3 w-full rounded-lg border border-orange-500/25 bg-white p-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#12121A] dark:text-white"
                />

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px]">
                    {smartMsg && (
                      <span
                        className={
                          smartMsg.type === 'ok'
                            ? 'inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400'
                            : 'font-medium text-red-500'
                        }
                      >
                        {smartMsg.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {smartMsg.text}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {smartPasteText && (
                      <button
                        type="button"
                        onClick={() => {
                          setSmartPasteText('');
                          setSmartMsg(null);
                        }}
                        className="h-8 rounded-lg px-2.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={parsingAI}
                      onClick={handleSmartParse}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-orange-400 disabled:opacity-50"
                    >
                      {parsingAI ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" />
                      )}
                      <span>{parsingAI ? 'Organizing...' : 'AI Auto-Fill Form'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Primary Game Fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Full Game Title *
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Elden Ring Shadow of the Erdtree Edition"
                      className="h-10 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAutoFetchOnline}
                      disabled={fetchingOnline}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-orange-500/50 bg-orange-500/10 px-4 text-xs font-bold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white disabled:opacity-50 dark:text-orange-400 whitespace-nowrap"
                    >
                      {fetchingOnline ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>{fetchingOnline ? 'Verifying...' : 'Auto-Verify Online'}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    File Size (e.g. 69.2 GB)
                  </label>
                  <input
                    type="text"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    placeholder="e.g. 45 GB"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Build / Version
                  </label>
                  <input
                    type="text"
                    value={build}
                    onChange={(e) => setBuild(e.target.value)}
                    placeholder="e.g. 1.12.0"
                    className="h-10 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Cover Poster URL (Paste link or upload photo to ImgBB)
                    </label>
                    {!vaultLoading && !vaultKeys.imgbbApiKey && (
                      <button
                        type="button"
                        onClick={() => setTab('vault')}
                        className="text-[11px] font-semibold text-orange-500 hover:underline"
                      >
                        Set ImgBB Key in API Vault
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://example.com/cover.jpg"
                      className="h-10 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                    <input
                      ref={imgbbInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImgbbFileSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingImgbb || vaultLoading}
                      onClick={() => imgbbInputRef.current?.click()}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-orange-500/45 bg-orange-500/10 px-3.5 text-xs font-bold text-orange-600 transition-colors hover:bg-orange-500 hover:text-white disabled:opacity-50 dark:text-orange-400 whitespace-nowrap"
                    >
                      {uploadingImgbb ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      <span>{uploadingImgbb ? 'Uploading...' : 'Upload Photo (ImgBB)'}</span>
                    </button>
                  </div>
                  {imgbbStatus && (
                    <p
                      className={`mt-1.5 text-[11px] font-medium ${
                        imgbbStatus.type === 'ok'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-500'
                      }`}
                    >
                      {imgbbStatus.text}
                    </p>
                  )}
                  {imageUrl && (
                    <div className="mt-2 flex items-center gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2 dark:border-white/[0.07] dark:bg-[#14141B]">
                      <img
                        src={imageUrl}
                        alt="Cover preview"
                        referrerPolicy="no-referrer"
                        className="h-14 w-10 rounded object-cover bg-zinc-900"
                      />
                      <span className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {imageUrl}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Download Mirrors + Direct Internet Archive File Uploader */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Download Mirrors *
                  </label>
                  <button
                    type="button"
                    onClick={() => setLinks((prev) => [...prev, { label: `Mirror ${prev.length + 1}`, url: '' }])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-500 dark:text-orange-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add mirror
                  </button>
                </div>

                {/* Direct Large File Upload to Internet Archive */}
                <div className="mb-3 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3.5 dark:border-white/[0.08] dark:bg-[#14141B]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-500">
                        <HardDrive className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-zinc-900 dark:text-white">
                          Direct Large File Upload (Internet Archive)
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Upload game archives directly from your PC to archive.org, or paste links below.
                        </p>
                      </div>
                    </div>
                    {!vaultLoading && (!vaultKeys.archiveAccessKey || !vaultKeys.archiveSecretKey) && (
                      <button
                        type="button"
                        onClick={() => setTab('vault')}
                        className="text-[11px] font-semibold text-orange-500 hover:underline"
                      >
                        Configure Archive Keys
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      disabled={archiveUploading}
                      value={archiveBucketInput}
                      onChange={(e) => setArchiveBucketInput(e.target.value)}
                      placeholder="Archive item ID (optional, auto-generated from title)"
                      className="h-9 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none disabled:opacity-60 dark:border-white/10 dark:bg-[#1B1B24] dark:text-white"
                    />
                    <input
                      ref={archiveInputRef}
                      type="file"
                      onChange={handleArchiveFileSelected}
                      className="hidden"
                    />
                    {!archiveUploading ? (
                      <button
                        type="button"
                        disabled={vaultLoading}
                        onClick={() => archiveInputRef.current?.click()}
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Select &amp; Upload File</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => archiveXhrRef.current?.abort()}
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-bold text-white hover:bg-red-500 whitespace-nowrap"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel Upload</span>
                      </button>
                    )}
                  </div>

                  {archiveUploading && (
                    <div className="mt-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-medium text-sky-600 tabular-nums dark:text-sky-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Uploading to Archive.org...
                        </span>
                        <span>
                          {archiveProgressPct}% ({formatBytesHuman(archiveUploadedBytes) || '0 MB'} /{' '}
                          {formatBytesHuman(archiveTotalBytes)})
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-white/[0.08]">
                        <div
                          className="h-full rounded-full bg-sky-500 transition-all duration-200"
                          style={{ width: `${archiveProgressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {archiveStatus && (
                    <p
                      className={`mt-2 text-[11px] font-medium ${
                        archiveStatus.type === 'ok'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-500'
                      }`}
                    >
                      {archiveStatus.text}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  {links.map((mirror, idx) => (
                    <div key={idx} className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={mirror.label}
                        onChange={(e) =>
                          setLinks((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, label: e.target.value } : m))
                          )
                        }
                        placeholder="Label (e.g. Fast Download)"
                        className="h-9 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none sm:w-44 dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                      />
                      <input
                        type="url"
                        value={mirror.url}
                        onChange={(e) =>
                          setLinks((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, url: e.target.value } : m))
                          )
                        }
                        placeholder="https://..."
                        className="h-9 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                      />
                      {links.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLinks((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove mirror"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-500 dark:border-white/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Description & Metadata */}
              <div className="border-t border-zinc-200/80 pt-5 dark:border-white/[0.08]">
                <h3 className="font-display mb-3 text-sm font-bold text-zinc-900 dark:text-white">
                  Description & Metadata
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2 lg:col-span-4">
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Detailed game description, story premise, gameplay features..."
                      className="w-full rounded-lg border border-zinc-300 bg-zinc-50 p-3 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="Genre (e.g. Action RPG)"
                    className="h-9 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                  <input
                    type="text"
                    value={developer}
                    onChange={(e) => setDeveloper(e.target.value)}
                    placeholder="Developer"
                    className="h-9 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                  <input
                    type="text"
                    value={releaseYear}
                    onChange={(e) => setReleaseYear(e.target.value)}
                    placeholder="Release Year"
                    className="h-9 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                  <input
                    type="text"
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    placeholder="Mode (Single-player)"
                    className="h-9 rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                  <div className="sm:col-span-2 lg:col-span-4">
                    <textarea
                      rows={2}
                      value={highlightsText}
                      onChange={(e) => setHighlightsText(e.target.value)}
                      placeholder="Key features (one per line)"
                      className="w-full rounded-lg border border-zinc-300 bg-zinc-50 p-2.5 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Premium Paid Game (Lock with Price) */}
              <div className={`rounded-xl border p-4 transition-colors ${
                isPremium
                  ? 'border-yellow-400/60 bg-yellow-400/[0.08]'
                  : 'border-zinc-200/80 bg-zinc-50/60 dark:border-white/[0.08] dark:bg-white/[0.02]'
              }`}>
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${isPremium ? 'bg-yellow-400 text-zinc-950' : 'bg-zinc-200 text-zinc-600 dark:bg-white/10 dark:text-zinc-300'}`}>
                      <Lock className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-display text-xs font-extrabold text-zinc-900 dark:text-white">
                        Premium Paid Game (Lock Download Links)
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Download links stay hidden in Firestore until you approve the buyer&rsquo;s payment proof.
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPremium}
                    onChange={(e) => setIsPremium(e.target.checked)}
                    className="h-4 w-4 accent-yellow-400"
                  />
                </label>

                {isPremium && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="Price (e.g. 200)"
                      className="h-9 rounded-lg border border-yellow-400/50 bg-white px-3 text-xs font-bold text-zinc-900 focus:border-yellow-400 focus:outline-none dark:bg-black/40 dark:text-white"
                    />
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="h-9 rounded-lg border border-yellow-400/50 bg-white px-3 text-xs font-bold text-zinc-900 focus:border-yellow-400 focus:outline-none dark:bg-black/40 dark:text-white"
                    >
                      <option value="৳">৳ (BDT)</option>
                      <option value="$">$ (USD)</option>
                      <option value="₹">₹ (INR)</option>
                    </select>
                    <input
                      type="text"
                      value={paymentNote}
                      onChange={(e) => setPaymentNote(e.target.value)}
                      placeholder="Short note (optional)"
                      className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 focus:border-yellow-400 focus:outline-none dark:border-white/15 dark:bg-black/40 dark:text-white"
                    />
                  </div>
                )}
              </div>

              {/* System Requirements */}
              <div className="grid grid-cols-1 gap-4 border-t border-zinc-200/80 pt-5 dark:border-white/[0.08] md:grid-cols-2">
                <SpecEditor label="Minimum PC Requirements" value={minSpecs} onChange={setMinSpecs} />
                <SpecEditor label="Recommended PC Requirements" value={recSpecs} onChange={setRecSpecs} />
              </div>

              {/* Submit Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
                <div className="text-xs">
                  {formMsg && (
                    <span
                      className={
                        formMsg.type === 'ok'
                          ? 'inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400'
                          : 'font-medium text-red-500'
                      }
                    >
                      {formMsg.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {formMsg.text}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-lg border border-zinc-300 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-orange-500 px-5 text-xs font-bold text-white shadow-md shadow-orange-500/25 hover:bg-orange-400 disabled:opacity-50"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{activeEditGame ? 'Save Changes' : 'Publish Game'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {tab === 'tasks' && (
            <AdminTasksTab
              tasks={adminTasks}
              allGames={allGames}
              isOwner={isOwner}
              adminEmail={adminEmail}
              taskReward={currentAdminMember?.enabled ? currentAdminMember.taskReward : 0}
              onOpenGame={onOpenReportGame}
              onToast={onToast}
            />
          )}

          {tab === 'payments' && (
            <AdminPaymentsTab
              requests={paymentRequests}
              methods={paymentMethods}
              adminEmail={adminEmail}
              imgbbApiKey={vaultKeys.imgbbApiKey}
              onSaveMethods={onSavePaymentMethods}
              onToast={onToast}
            />
          )}

          {tab === 'accounts' && (
            <AdminAccountsTab
              users={directoryUsers}
              referrals={allReferrals}
              adminMembers={adminMembers}
              errorMsg={accountsError}
            />
          )}

          {tab === 'verify' && (
            <div className="space-y-4">
              {/* Link Checker Header */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-[#14141B]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                      Download Link Checker
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      Checks each download link for deleted files (404/410), expired URLs, DMCA/policy takedowns, and Cloudflare/captcha pages.
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-display text-2xl font-extrabold text-orange-500">
                      {scanRunning ? `${scanPct}%` : linkResults.length}
                    </span>
                    <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
                      {scanRunning ? `${scanCheckedCount} / ${scanTotalCount}` : 'links checked'}
                    </span>
                  </div>
                </div>

                {scanTotalCount > 0 && (
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-300"
                      style={{ width: `${scanPct}%` }}
                    />
                  </div>
                )}

                {scanRunning && scanCurrent && (
                  <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-orange-600 dark:text-orange-400">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    <span className="truncate">Checking: {scanCurrent}</span>
                  </div>
                )}
              </div>

              {/* Controls */}
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Scope:
                  <select
                    disabled={scanRunning}
                    value={scanLimit}
                    onChange={(e) => setScanLimit(Number(e.target.value))}
                    className="ml-2 h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-800 dark:border-white/10 dark:bg-[#17171F] dark:text-zinc-200"
                  >
                    <option value={999999}>All links (Full Catalog)</option>
                    <option value={250}>First 250 links</option>
                    <option value={100}>First 100 links</option>
                    <option value={50}>First 50 links</option>
                    <option value={25}>First 25 links</option>
                  </select>
                </label>

                {!scanRunning ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStartLinkScan(false)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-500 px-4 text-xs font-bold text-white hover:bg-orange-400"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{linkResults.length > 0 ? 'Continue Checking' : 'Start Link Check'}</span>
                    </button>
                    {linkResults.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleStartLinkScan(true)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:bg-[#17171F] dark:text-zinc-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Re-scan</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      stopScanRef.current = true;
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </button>
                )}
              </div>

              {/* Filter Summary Pills */}
              {linkResults.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                  {[
                    { id: 'all' as const, label: `All (${linkResults.length})`, cls: 'bg-zinc-200 text-zinc-800 dark:bg-white/10 dark:text-zinc-200' },
                    { id: 'issues' as const, label: `Issues (${issuesCount})`, cls: 'bg-red-500/15 text-red-600 dark:text-red-400' },
                    { id: 'dead' as const, label: `Dead (${deadCount})`, cls: 'bg-red-500/15 text-red-600 dark:text-red-400' },
                    { id: 'policy' as const, label: `Policy/DMCA (${policyCount})`, cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
                    { id: 'protected' as const, label: `Manual (${protectedCount})`, cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
                    { id: 'working' as const, label: `Working (${workingCount})`, cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
                    { id: 'error' as const, label: `Error (${errorCount})`, cls: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLinkFilter(f.id)}
                      className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold transition-all ${
                        linkFilter === f.id ? 'bg-orange-500 text-white' : f.cls
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Results List */}
              {filteredLinkResults.length > 0 && (
                <div className="max-h-80 divide-y divide-zinc-200 overflow-y-auto rounded-xl border border-zinc-200 bg-white dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-[#111118]">
                  {filteredLinkResults.map((res) => (
                    <div
                      key={`${res.game.id}-${res.url}`}
                      className="flex flex-col justify-between gap-2 p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              res.status === 'working'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : res.status === 'policy'
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                : res.status === 'dead'
                                ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                : res.status === 'protected'
                                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {res.status === 'working' && <CheckCircle2 className="h-3 w-3" />}
                            {res.status === 'policy' && <ShieldAlert className="h-3 w-3" />}
                            {(res.status === 'dead' || res.status === 'error') && <AlertTriangle className="h-3 w-3" />}
                            {res.status}
                          </span>
                          <span className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                            {res.game.title}
                          </span>
                          <span className="text-[11px] text-zinc-400">· {res.mirrorLabel}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          {res.reason}
                          {res.httpCode ? ` (HTTP ${res.httpCode})` : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {res.url && (
                          <a
                            href={res.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-300 px-2 text-[11px] font-semibold text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-200"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Open</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveEditGame(res.game);
                            setTab('upload');
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-300 px-2 text-[11px] font-semibold text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-200"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteId === res.game.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteGame(res.game);
                              setLinkResults((prev) => prev.filter((r) => r.game.id !== res.game.id));
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex h-7 items-center rounded-md bg-red-600 px-2 text-[11px] font-bold text-white hover:bg-red-500"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(res.game.id)}
                            aria-label={`Delete ${res.game.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-300 text-zinc-500 hover:border-red-500 hover:text-red-500 dark:border-white/10 dark:text-zinc-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                    Player Game Reports
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Review broken links, DMCA notices, or corrupted file reports submitted by visitors.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['open', 'resolved', 'all'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setReportFilter(status)}
                      className={`h-8 rounded-lg px-3 text-xs font-semibold capitalize transition-colors ${
                        reportFilter === status
                          ? 'bg-orange-500 text-white'
                          : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-orange-500/40 dark:border-white/10 dark:bg-[#17171F] dark:text-zinc-300'
                      }`}
                    >
                      {status === 'open'
                        ? `Open (${openReportsCount})`
                        : status === 'resolved'
                        ? `Resolved (${reports.length - openReportsCount})`
                        : `All (${reports.length})`}
                    </button>
                  ))}
                </div>
              </div>

              {filteredReports.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 px-6 py-12 text-center text-sm text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                  No {reportFilter === 'all' ? '' : reportFilter} reports right now.
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-[#111118]">
                  {filteredReports.map((rep) => {
                    const matchedGame = allGames.find((g) => g.id === rep.gameId) ?? null;
                    const busy = busyReportId === rep.id;
                    return (
                      <div
                        key={rep.id}
                        className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-start"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                rep.status === 'open'
                                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {rep.status}
                            </span>
                            <span className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                              {rep.gameTitle}
                            </span>
                            <span className="text-[11px] text-zinc-400 tabular-nums">
                              #{rep.gameId}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                            {rep.reason}
                          </p>
                          {rep.note && (
                            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                              {rep.note}
                            </p>
                          )}
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            By {rep.reporterName}
                            {rep.reporterEmail ? ` (${rep.reporterEmail})` : ''} ·{' '}
                            {new Date(rep.createdAt).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          {matchedGame && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenReportGame(matchedGame)}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-200"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Open Game</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveEditGame(matchedGame);
                                  setTab('upload');
                                }}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-200"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Edit</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusyReportId(rep.id);
                              try {
                                await onToggleReportStatus(
                                  rep.id,
                                  rep.status === 'open' ? 'resolved' : 'open'
                                );
                              } finally {
                                setBusyReportId(null);
                              }
                            }}
                            className={`inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              rep.status === 'open'
                                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                : 'border border-zinc-300 text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-200'
                            }`}
                          >
                            {busy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : rep.status === 'open' ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <RotateCcw className="h-3 w-3" />
                            )}
                            <span>{rep.status === 'open' ? 'Mark Resolved' : 'Reopen'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusyReportId(rep.id);
                              try {
                                await onDeleteReport(rep.id);
                              } finally {
                                setBusyReportId(null);
                              }
                            }}
                            aria-label="Delete report"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-300 text-zinc-500 hover:border-red-500 hover:text-red-500 disabled:opacity-50 dark:border-white/10 dark:text-zinc-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'deleted' && (
            <div>
              {deletedGames.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 px-6 py-12 text-center text-sm text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                  No deleted games.
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
                  {deletedGames.map((g) => (
                    <div key={g.id} className="flex items-center justify-between gap-4 p-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                          {g.title}
                        </p>
                        <p className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                          #{g.id} · {g.size}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRestoreGame(g.id)}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:text-zinc-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'team' && isOwner && (
            <AdminTeamTab
              ownerEmail={adminEmail}
              members={adminMembers}
              tasks={adminTasks}
              automationConfig={automationConfig}
              visitorConfig={visitorConfig}
              allGames={allGames}
              onMembersChange={onAdminMembersChange}
              onAutomationSaved={onAutomationSaved}
              onVisitorConfigSaved={onVisitorConfigSaved}
              onToast={onToast}
            />
          )}

          {tab === 'vault' && isOwner && (
            <form onSubmit={handleSaveVaultKeys} className="space-y-5">
              <div className="rounded-xl border border-orange-500/30 bg-orange-500/[0.06] p-4 dark:bg-orange-500/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/20 text-orange-500">
                      <Lock className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                        Firestore Admin API Vault
                      </h3>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Keys are saved strictly in Firestore (<code className="text-orange-600 dark:text-orange-400">adminSecrets/integrations</code>), guarded by <code className="text-orange-600 dark:text-orange-400">firestore.rules</code>, and loaded only into memory when Admin signs in.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowVaultSecrets((v) => !v)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-semibold text-zinc-700 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:bg-[#17171F] dark:text-zinc-200"
                  >
                    {showVaultSecrets ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showVaultSecrets ? 'Hide Keys' : 'Show Keys'}</span>
                  </button>
                </div>
              </div>

              {vaultLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-500">
                  <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                  <span>Loading Admin API Vault from Firestore...</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Internet Archive S3 Access Key
                    </label>
                    <input
                      type={showVaultSecrets ? 'text' : 'password'}
                      autoComplete="off"
                      value={vaultKeys.archiveAccessKey}
                      onChange={(e) =>
                        setVaultKeys((prev) => ({ ...prev, archiveAccessKey: e.target.value }))
                      }
                      placeholder="Paste S3 access key"
                      className="h-10 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Internet Archive S3 Secret Key
                    </label>
                    <input
                      type={showVaultSecrets ? 'text' : 'password'}
                      autoComplete="off"
                      value={vaultKeys.archiveSecretKey}
                      onChange={(e) =>
                        setVaultKeys((prev) => ({ ...prev, archiveSecretKey: e.target.value }))
                      }
                      placeholder="Paste S3 secret key"
                      className="h-10 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      ImgBB API Key (v1)
                    </label>
                    <input
                      type={showVaultSecrets ? 'text' : 'password'}
                      autoComplete="off"
                      value={vaultKeys.imgbbApiKey}
                      onChange={(e) =>
                        setVaultKeys((prev) => ({ ...prev, imgbbApiKey: e.target.value }))
                      }
                      placeholder="Paste ImgBB v1 API key"
                      className="h-10 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Gemini API Key (<code className="text-orange-500">gemini-3-flash-preview</code>)
                    </label>
                    <input
                      type={showVaultSecrets ? 'text' : 'password'}
                      autoComplete="off"
                      value={vaultKeys.geminiApiKey}
                      onChange={(e) =>
                        setVaultKeys((prev) => ({ ...prev, geminiApiKey: e.target.value }))
                      }
                      placeholder="Paste Gemini API key"
                      className="h-10 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
                <div className="text-xs">
                  {vaultMsg && (
                    <span
                      className={
                        vaultMsg.type === 'ok'
                          ? 'inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400'
                          : 'font-medium text-red-500'
                      }
                    >
                      {vaultMsg.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {vaultMsg.text}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={vaultSaving || vaultLoading}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-orange-500 px-5 text-xs font-bold text-white shadow-md shadow-orange-500/25 hover:bg-orange-400 disabled:opacity-50"
                >
                  {vaultSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Keys to Firestore</span>
                </button>
              </div>
            </form>
          )}

          {tab === 'showcase' && (
            <div className="space-y-6">
              <audio
                ref={scAudioRef}
                onEnded={() => setScAudioPlaying(false)}
                className="hidden"
              />

              {/* Owner Creator Photos Studio (Owner only) */}
              {isOwner && (
              <div className="rounded-xl border border-orange-500/30 bg-orange-500/[0.05] p-4 sm:p-5 dark:bg-orange-500/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                      Creator Showcase Photos — <span className="alif-name-animated font-extrabold">ALIF ISLAM</span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                      Upload your own photos for the Welcome Intro &amp; Hero Spotlight card (up to 8). You can reorder or delete any photo anytime.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      ref={scPhotoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleShowcaseFilesSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={scUploading || scPhotos.length >= 8}
                      onClick={() => scPhotoInputRef.current?.click()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-orange-400 disabled:opacity-50"
                    >
                      {scUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      <span>{scUploading ? 'Uploading...' : 'Upload from Device'}</span>
                    </button>

                    {scPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setScPhotos([]);
                          setScMsg({ type: 'ok', text: 'All photos cleared. Click Save Showcase to apply.' });
                        }}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-xs font-semibold text-red-600 hover:bg-red-500/20 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Clear All</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Add Photo by Direct URL */}
                <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={scPhotoUrlInput}
                    onChange={(e) => setScPhotoUrlInput(e.target.value)}
                    placeholder="Or paste direct image URL (https://...)"
                    className="h-9 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={!scPhotoUrlInput.trim() || scPhotos.length >= 8}
                    onClick={handleAddShowcaseUrl}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-xs font-semibold text-zinc-800 hover:border-orange-500 hover:text-orange-500 disabled:opacity-40 dark:border-white/10 dark:bg-[#17171F] dark:text-zinc-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add URL</span>
                  </button>
                </div>

                {/* Photo Cards Grid */}
                {scPhotos.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-zinc-300 bg-white/50 px-4 py-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:bg-black/20 dark:text-zinc-400">
                    No creator photos uploaded yet. Upload from your device or paste an image link above.
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {scPhotos.map((src, idx) => (
                      <div
                        key={`${idx}-${src.slice(0, 28)}`}
                        className="group relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-900 dark:border-white/10"
                      >
                        <div className="aspect-[3/4] w-full overflow-hidden">
                          <img
                            src={src}
                            alt={`ALIF ISLAM photo ${idx + 1}`}
                            className="h-full w-full object-cover object-top"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1 bg-black/80 px-2 py-1.5 text-[11px] text-white">
                          <span className="font-bold tabular-nums text-orange-400">#{idx + 1}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveShowcasePhoto(idx, -1)}
                              title="Move Left"
                              className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-zinc-200 hover:bg-white/20 disabled:opacity-30"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === scPhotos.length - 1}
                              onClick={() => handleMoveShowcasePhoto(idx, 1)}
                              title="Move Right"
                              className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-zinc-200 hover:bg-white/20 disabled:opacity-30"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setScPhotos((prev) => prev.filter((_, i) => i !== idx));
                                setScMsg({
                                  type: 'ok',
                                  text: `Removed photo #${idx + 1}. Click "Save Showcase" to update live.`,
                                });
                              }}
                              title="Delete photo"
                              aria-label={`Delete photo ${idx + 1}`}
                              className="flex h-6 w-6 items-center justify-center rounded bg-red-500/80 text-white hover:bg-red-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}

              {/* Separate Admin Showcase Photos Studio (editable by both Owner and delegated Admins) */}
              <div className="rounded-xl border border-orange-500/30 bg-zinc-50/90 p-4 sm:p-5 dark:border-orange-500/25 dark:bg-[#13131D]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                      Admin Showcase Photos —{' '}
                      <span className="alif-name-animated font-extrabold">
                        {(scAdminName || (!isOwner ? adminDisplayName : '') || 'Admin').toUpperCase()}
                      </span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                      Shown separately right alongside the Owner card in the Hero section (up to 8 photos). Both Admin and Owner can upload or update anytime.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      ref={scAdminPhotoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleAdminFilesSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={scAdminUploading || scAdminPhotos.length >= 8}
                      onClick={() => scAdminPhotoInputRef.current?.click()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-orange-400 disabled:opacity-50"
                    >
                      {scAdminUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      <span>{scAdminUploading ? 'Uploading...' : 'Upload Admin Photo'}</span>
                    </button>

                    {scAdminPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setScAdminPhotos([]);
                          setScMsg({ type: 'ok', text: 'Admin photos cleared. Click Save Showcase to apply.' });
                        }}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-xs font-semibold text-red-600 hover:bg-red-500/20 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Clear All</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Admin Display Name (defaults to account display name) */}
                <div className="mt-3.5">
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                    Admin Name (shown with glowing signature style)
                  </label>
                  <input
                    type="text"
                    maxLength={48}
                    value={scAdminName}
                    onChange={(e) => setScAdminName(e.target.value)}
                    placeholder={adminDisplayName || 'Enter admin account name...'}
                    className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white sm:max-w-sm"
                  />
                </div>

                {/* Add Admin Photo by Direct URL */}
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={scAdminUrlInput}
                    onChange={(e) => setScAdminUrlInput(e.target.value)}
                    placeholder="Or paste direct admin image URL (https://...)"
                    className="h-9 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#17171F] dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={!scAdminUrlInput.trim() || scAdminPhotos.length >= 8}
                    onClick={handleAddAdminPhotoUrl}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-xs font-semibold text-zinc-800 hover:border-orange-500 hover:text-orange-500 disabled:opacity-40 dark:border-white/10 dark:bg-[#17171F] dark:text-zinc-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add URL</span>
                  </button>
                </div>

                {/* Admin Photo Cards Grid */}
                {scAdminPhotos.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-zinc-300 bg-white/50 px-4 py-7 text-center text-xs text-zinc-500 dark:border-white/10 dark:bg-black/20 dark:text-zinc-400">
                    No admin photo uploaded yet. Upload from device or paste an image link above.
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {scAdminPhotos.map((src, idx) => (
                      <div
                        key={`adm-${idx}-${src.slice(0, 28)}`}
                        className="group relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-900 dark:border-white/10"
                      >
                        <div className="aspect-[3/4] w-full overflow-hidden">
                          <img
                            src={src}
                            alt={`${scAdminName || 'Admin'} photo ${idx + 1}`}
                            className="h-full w-full object-cover object-top"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1 bg-black/80 px-2 py-1.5 text-[11px] text-white">
                          <span className="font-bold tabular-nums text-orange-400">#{idx + 1}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveAdminPhoto(idx, -1)}
                              title="Move Left"
                              className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-zinc-200 hover:bg-white/20 disabled:opacity-30"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === scAdminPhotos.length - 1}
                              onClick={() => handleMoveAdminPhoto(idx, 1)}
                              title="Move Right"
                              className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-zinc-200 hover:bg-white/20 disabled:opacity-30"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setScAdminPhotos((prev) => prev.filter((_, i) => i !== idx));
                                setScMsg({
                                  type: 'ok',
                                  text: `Removed admin photo #${idx + 1}. Click "Save Showcase" to update live.`,
                                });
                              }}
                              title="Delete admin photo"
                              aria-label={`Delete admin photo ${idx + 1}`}
                              className="flex h-6 w-6 items-center justify-center rounded bg-red-500/80 text-white hover:bg-red-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Intro Music Link (Owner only) */}
              {isOwner && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#14141C]">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-500">
                    <Music className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                      Intro Music (Direct Audio Link)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                      Paste a direct audio URL (.mp3, .wav, .ogg, .m4a) to play during the Welcome Intro, or leave empty for a silent intro.
                    </p>

                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="url"
                        value={scMusicUrl}
                        onChange={(e) => {
                          setScMusicUrl(e.target.value);
                          if (scAudioPlaying) {
                            scAudioRef.current?.pause();
                            setScAudioPlaying(false);
                          }
                        }}
                        placeholder="https://example.com/intro-theme.mp3"
                        className="h-10 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#1B1B24] dark:text-white"
                      />

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleToggleMusicTest}
                          disabled={!scMusicUrl.trim()}
                          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 text-xs font-semibold text-zinc-800 hover:border-orange-500 hover:text-orange-500 disabled:opacity-40 dark:border-white/10 dark:bg-[#1B1B24] dark:text-zinc-200"
                        >
                          {scAudioPlaying ? (
                            <Pause className="h-3.5 w-3.5 text-orange-500" />
                          ) : (
                            <Play className="h-3.5 w-3.5 text-orange-500" />
                          )}
                          <span>{scAudioPlaying ? 'Stop' : 'Test Music'}</span>
                        </button>

                        {scMusicUrl.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              scAudioRef.current?.pause();
                              setScAudioPlaying(false);
                              setScMusicUrl('');
                              setScMsg({
                                type: 'ok',
                                text: 'Music link removed. Click "Save Showcase" to apply.',
                              });
                            }}
                            title="Delete music link"
                            aria-label="Delete music link"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              )}

              {/* Save / Preview Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 dark:border-white/[0.08]">
                <div className="text-xs">
                  {scMsg && (
                    <span
                      className={
                        scMsg.type === 'ok'
                          ? 'inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400'
                          : 'font-medium text-red-500'
                      }
                    >
                      {scMsg.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {scMsg.text}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      scAudioRef.current?.pause();
                      setScAudioPlaying(false);
                      onClose();
                      onPreviewIntro();
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 text-xs font-semibold text-zinc-800 hover:border-orange-500 hover:text-orange-500 dark:border-white/10 dark:bg-[#17171F] dark:text-zinc-200"
                  >
                    <Play className="h-3.5 w-3.5 text-orange-500" />
                    <span>Preview Intro</span>
                  </button>

                  <button
                    type="button"
                    disabled={scSaving || scUploading || scAdminUploading}
                    onClick={handleSaveShowcaseSubmit}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-orange-500 px-5 text-xs font-bold text-white shadow-md shadow-orange-500/25 hover:bg-orange-400 disabled:opacity-50"
                  >
                    {scSaving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>{scSaving ? 'Saving...' : 'Save Showcase'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SpecEditor({
  label,
  value,
  onChange,
}: {
  label: string;
  value: SystemSpecs;
  onChange: (next: SystemSpecs) => void;
}) {
  const fields: { key: keyof SystemSpecs; placeholder: string }[] = [
    { key: 'os', placeholder: 'OS (e.g. Windows 10 64-bit)' },
    { key: 'processor', placeholder: 'Processor / CPU' },
    { key: 'memory', placeholder: 'Memory / RAM' },
    { key: 'graphics', placeholder: 'Graphics / GPU' },
    { key: 'directx', placeholder: 'DirectX' },
    { key: 'storage', placeholder: 'Storage' },
  ];

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-white/[0.07] dark:bg-[#14141B]">
      <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">{label}</p>
      {fields.map((f) => (
        <input
          key={f.key}
          type="text"
          value={value[f.key]}
          onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
          placeholder={f.placeholder}
          className="h-8 w-full rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 focus:border-orange-500 focus:outline-none dark:border-white/10 dark:bg-[#1B1B24] dark:text-white"
        />
      ))}
    </div>
  );
}
