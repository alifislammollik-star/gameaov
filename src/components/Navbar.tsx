import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  CheckCircle2,
  Dices,
  Flame,
  Gamepad2,
  Globe,
  Joystick,
  Layers,
  LogIn,
  LogOut,
  Moon,
  Palette,
  PlusCircle,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ActiveTab } from '../types/game';
import { resolveEffectiveAvatar, resolveEffectiveName, type UserProfile } from '../lib/community';
import type { UserNotification } from '../lib/payments';
import { SUPPORTED_LANGUAGES, type LangCode, type TranslationStrings } from '../utils/i18n';
import { GameAovBrand } from './BrandLogos';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onRandomGame: () => void;
  onToggleSearch: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenThemeStudio: () => void;
  savedCount: number;
  openReportsCount: number;
  pendingPaymentsCount?: number;
  notifications?: UserNotification[];
  onOpenNotification?: (notif: UserNotification) => void;
  onMarkAllRead?: () => void;
  lang: LangCode;
  onLangChange: (lang: LangCode) => void;
  t: TranslationStrings;
  user: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenProfile: () => void;
  onOpenAdmin: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string; mobileLabel: string; icon: typeof Gamepad2 }[] = [
  { id: 'games', label: 'Games', mobileLabel: 'Games', icon: Gamepad2 },
  { id: 'top', label: 'Top Picks', mobileLabel: 'Top', icon: Flame },
  { id: 'online', label: 'Online Games', mobileLabel: 'Play', icon: Joystick },
  { id: 'collections', label: 'Collections', mobileLabel: 'Series', icon: Layers },
  { id: 'saved', label: 'Saved', mobileLabel: 'Saved', icon: Bookmark },
  { id: 'request', label: 'Request', mobileLabel: 'Request', icon: PlusCircle },
];

export function Navbar({
  activeTab,
  onTabChange,
  onRandomGame,
  onToggleSearch,
  isDark,
  onToggleTheme,
  onOpenThemeStudio,
  savedCount,
  openReportsCount,
  pendingPaymentsCount = 0,
  notifications = [],
  onOpenNotification,
  onMarkAllRead,
  lang,
  onLangChange,
  t,
  user,
  userProfile,
  isAdmin,
  onSignIn,
  onSignOut,
  onOpenProfile,
  onOpenAdmin,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const adminBadgeCount = openReportsCount + pendingPaymentsCount;
  const navRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const effectiveAvatar = resolveEffectiveAvatar(user, userProfile);
  const effectiveName = resolveEffectiveName(user, userProfile);

  const navLabel = (id: ActiveTab, fallback: string) => {
    if (id === 'games') return t.navGames;
    if (id === 'top') return t.navTop;
    if (id === 'online') return t.navOnline;
    if (id === 'collections') return t.navCollections;
    if (id === 'saved') return t.navSaved;
    if (id === 'request') return t.navRequest;
    return fallback;
  };

  const measureIndicator = useCallback(() => {
    const activeBtn = tabRefs.current[activeTab];
    const navEl = navRef.current;
    if (!activeBtn || !navEl) return;
    const navRect = navEl.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    setIndicator({
      left: btnRect.left - navRect.left,
      width: btnRect.width,
      ready: btnRect.width > 0,
    });
  }, [activeTab]);

  useLayoutEffect(() => {
    measureIndicator();
    const raf = window.requestAnimationFrame(measureIndicator);
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') {
      return () => window.cancelAnimationFrame(raf);
    }
    const ro = new ResizeObserver(() => measureIndicator());
    ro.observe(navEl);
    window.addEventListener('resize', measureIndicator);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', measureIndicator);
    };
  }, [measureIndicator, lang, savedCount]);

  return (
    <>
      <header className="pointer-events-none sticky top-0 z-40 px-2.5 pt-2 sm:px-5 sm:pt-3 lg:px-7">
        <div className="relative flex h-14 w-full items-center justify-between gap-2 sm:h-16 sm:gap-4">
          {/* Floating Transparent Brand Logo */}
          <button
            type="button"
            onClick={() => onTabChange('games')}
            aria-label="Game AOV Home"
            className="pointer-events-auto group flex max-w-[146px] min-w-0 shrink-0 items-center transition-transform duration-200 hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-lg sm:max-w-none"
          >
            <GameAovBrand size="md" />
          </button>

          {/* Floating Desktop Navigation Links (No Outer Box) with Gliding Laser Energy Bar */}
          <nav
            ref={navRef}
            className="pointer-events-auto relative hidden items-center gap-1 md:flex lg:gap-2"
            aria-label="Primary navigation"
          >
            {/* Smoothly gliding active glow + animated laser energy bar underneath */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 bottom-0 left-0 rounded-xl bg-gradient-to-b from-orange-500/24 via-orange-500/10 to-transparent shadow-[0_6px_22px_-8px_rgba(var(--gv-accent-rgb),0.75)] backdrop-blur-sm transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                indicator.ready ? 'opacity-100' : 'opacity-0'
              }`}
              style={{
                width: `${indicator.width}px`,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
              }}
            >
              <span className="pointer-events-none absolute inset-x-1 bottom-0 h-[3px] overflow-hidden rounded-full bg-gradient-to-r from-orange-500/30 via-orange-500 to-orange-500/30 shadow-[0_0_16px_rgba(var(--gv-accent-rgb),1)]">
                <span className="nav-laser-shimmer block h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-white to-transparent opacity-95" />
              </span>
            </span>

            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`group/nav relative z-10 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-display text-[13.5px] font-bold tracking-wide transition-[color,transform] duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 lg:px-4 ${
                    isActive
                      ? 'text-orange-600 drop-shadow-[0_2px_10px_rgba(255,255,255,0.9)] dark:text-white dark:[text-shadow:0_2px_14px_rgba(0,0,0,0.95),0_0_16px_rgba(var(--gv-accent-rgb),0.75)]'
                      : 'text-zinc-900 drop-shadow-[0_1px_6px_rgba(255,255,255,0.95)] hover:-translate-y-[1px] hover:text-orange-600 dark:text-white/95 dark:[text-shadow:0_2px_10px_rgba(0,0,0,0.98),0_0_3px_rgba(0,0,0,1)] dark:hover:text-orange-300'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                      isActive
                        ? 'scale-110 text-orange-500 drop-shadow-[0_0_8px_rgba(var(--gv-accent-rgb),0.85)]'
                        : 'text-zinc-800 group-hover/nav:scale-110 group-hover/nav:text-orange-500 dark:text-zinc-100 dark:drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
                    }`}
                  />
                  <span>{navLabel(item.id, item.label)}</span>
                  {item.id === 'saved' && savedCount > 0 && (
                    <span
                      className={`ms-0.5 inline-flex min-w-[18px] items-center justify-center rounded-md px-1 py-0.5 text-[10px] font-extrabold leading-none tabular-nums transition-colors ${
                        isActive
                          ? 'bg-orange-500 text-white shadow-[0_2px_8px_rgba(var(--gv-accent-rgb),0.7)]'
                          : 'bg-orange-500/85 text-white shadow-sm'
                      }`}
                    >
                      {savedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Floating Utility Actions + Direct Sign-In */}
          <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 shrink-0 sm:gap-2">
            <button
              type="button"
              onClick={onToggleSearch}
              title="Search games"
              aria-label="Open search popup"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 bg-white/80 text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-500/60 hover:text-orange-600 dark:border-white/[0.14] dark:bg-[#0A0A12]/60 dark:text-zinc-100 dark:hover:border-orange-500/60 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <Search className="h-[17px] w-[17px]" />
            </button>

            <button
              type="button"
              onClick={onOpenThemeStudio}
              title="Themes & Background Animations"
              aria-label="Open Themes and Background Animations"
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 bg-white/80 text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-500/60 hover:text-orange-600 dark:border-white/[0.14] dark:bg-[#0A0A12]/60 dark:text-zinc-100 dark:hover:border-orange-500/60 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 md:flex"
            >
              <Palette className="h-[17px] w-[17px]" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="hidden h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 bg-white/80 text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-500/60 hover:text-orange-600 dark:border-white/[0.14] dark:bg-[#0A0A12]/60 dark:text-zinc-100 dark:hover:border-orange-500/60 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 md:flex"
            >
              {isDark ? (
                <Sun className="h-[17px] w-[17px]" />
              ) : (
                <Moon className="h-[17px] w-[17px]" />
              )}
            </button>

            <button
              type="button"
              onClick={onRandomGame}
              title="Random game"
              aria-label="Pick a random game"
              className="hidden h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-[0_6px_18px_-4px_rgba(var(--gv-accent-rgb),0.9),inset_0_1px_0_rgba(255,255,255,0.45)] transition-all hover:brightness-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 md:flex"
            >
              <Dices className="h-[16px] w-[16px]" />
            </button>

            {/* Compact Language Translator Dropdown (Desktop) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setLangOpen((v) => !v)}
                title="Translate language"
                aria-label="Select language"
                className="flex h-9 items-center gap-1 rounded-lg border border-zinc-200/80 bg-white/80 px-2 text-xs font-bold text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-500/60 hover:text-orange-600 dark:border-white/[0.14] dark:bg-[#0A0A12]/60 dark:text-zinc-100 dark:hover:border-orange-500/60 dark:hover:text-white"
              >
                <Globe className="h-3.5 w-3.5" />
                <span className="uppercase">{SUPPORTED_LANGUAGES.find((o) => o.code === lang)?.short ?? lang}</span>
              </button>
              {langOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setLangOpen(false)} />
                  <div className="absolute end-0 z-50 mt-2 w-40 max-w-[calc(100vw-20px)] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#121218]">
                    {SUPPORTED_LANGUAGES.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => {
                          onLangChange(opt.code);
                          setLangOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          lang === opt.code
                            ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="text-[10px] opacity-70">{opt.short}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setMobileToolsOpen(false);
                    setMenuOpen(false);
                  }}
                  title="Notifications"
                  aria-label="Notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 bg-white/80 text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-500/60 hover:text-orange-500 dark:border-white/[0.14] dark:bg-[#0A0A12]/60 dark:text-zinc-100"
                >
                  <Bell className="h-[17px] w-[17px]" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-1.5 -end-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-orange-500 px-1 text-[9px] font-black leading-[16px] text-white tabular-nums shadow">
                      {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                    <div className="absolute end-0 z-50 mt-2 w-72 max-w-[calc(100vw-20px)] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#121218]">
                      <div className="flex items-center justify-between border-b border-zinc-200/80 px-3 py-2 dark:border-white/[0.08]">
                        <span className="text-xs font-extrabold text-zinc-900 dark:text-white">
                          Notifications
                        </span>
                        {unreadNotifCount > 0 && onMarkAllRead && (
                          <button
                            type="button"
                            onClick={onMarkAllRead}
                            className="text-[10px] font-bold text-orange-500 hover:underline"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto p-1.5">
                        {notifications.length === 0 ? (
                          <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                            No notifications yet.
                          </p>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                onOpenNotification?.(n);
                              }}
                              className={`mb-1 flex w-full items-start gap-2.5 rounded-lg p-2 text-start transition-colors last:mb-0 ${
                                n.read
                                  ? 'hover:bg-zinc-100 dark:hover:bg-white/[0.05]'
                                  : 'bg-orange-500/12 hover:bg-orange-500/20'
                              }`}
                            >
                              {n.type === 'payment_approved' ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[11px] font-extrabold text-zinc-900 dark:text-white">
                                  {n.title}
                                </p>
                                <p className="line-clamp-2 text-[10px] leading-snug text-zinc-600 dark:text-zinc-300">
                                  {n.message}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Desktop / Tablet Admin Manage Button */}
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                title={t.manage}
                aria-label={t.manage}
                className="relative hidden h-9 items-center justify-center gap-1.5 rounded-lg border border-orange-500/60 bg-white/80 px-2.5 text-xs font-bold text-orange-600 backdrop-blur-md transition-colors hover:bg-orange-500 hover:text-white whitespace-nowrap dark:bg-[#140A0D]/70 dark:text-orange-400 md:flex"
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{t.manage}</span>
                {adminBadgeCount > 0 && (
                  <span className="ms-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold leading-[18px] text-white tabular-nums">
                    {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                  </span>
                )}
              </button>
            )}

            {/* Mobile Direct Manage Button (visible whenever isAdmin is true) */}
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                title={t.manage}
                aria-label={t.manage}
                className="relative flex h-9 items-center justify-center gap-1 rounded-lg border border-orange-500/60 bg-white/80 px-2 text-xs font-bold text-orange-600 backdrop-blur-md transition-colors hover:bg-orange-500 hover:text-white dark:bg-[#140A0D]/70 dark:text-orange-400 md:hidden"
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span className="text-[11px]">{t.manage}</span>
                {adminBadgeCount > 0 && (
                  <span className="absolute -top-1 -end-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-black leading-[16px] text-white tabular-nums shadow">
                    {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                  </span>
                )}
              </button>
            )}

            {/* Mobile Unified Quick-Controls Menu (Theme, Mode, Language, Random, Profile, Admin) */}
            <div className="relative md:hidden">
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen((v) => !v);
                  setMenuOpen(false);
                  setNotifOpen(false);
                }}
                title="Menu & Controls"
                aria-label="Open menu, theme, language and profile controls"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 bg-white/80 text-zinc-700 backdrop-blur-md transition-colors hover:border-orange-500/60 hover:text-orange-600 dark:border-white/[0.14] dark:bg-[#0A0A12]/60 dark:text-zinc-100"
              >
                <SlidersHorizontal className="h-[17px] w-[17px]" />
                {isAdmin && adminBadgeCount > 0 && (
                  <span className="absolute -top-1 -end-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-black leading-[16px] text-white tabular-nums shadow">
                    {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                  </span>
                )}
              </button>

              {mobileToolsOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMobileToolsOpen(false)} />
                  <div className="absolute end-0 z-50 mt-2 w-[268px] max-w-[calc(100vw-20px)] overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/98 p-2 shadow-2xl backdrop-blur-xl dark:border-white/12 dark:bg-[#121218]/98">
                    {/* Profile or Sign-In Header inside Menu */}
                    {user ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileToolsOpen(false);
                          onOpenProfile();
                        }}
                        className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl bg-zinc-100/90 p-2 text-start transition-colors hover:bg-orange-500/12 dark:bg-white/[0.05] dark:hover:bg-white/[0.09]"
                      >
                        <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-orange-500/60">
                          {effectiveAvatar ? (
                            <img
                              src={effectiveAvatar}
                              alt={effectiveName}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center bg-orange-500/20 text-xs font-extrabold text-orange-500">
                              {(effectiveName || user.email || 'U')[0].toUpperCase()}
                            </span>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-zinc-900 dark:text-white">
                            {effectiveName}
                          </p>
                          <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                            {t.profileSettings}
                          </p>
                        </div>
                        <Settings className="h-4 w-4 shrink-0 text-orange-500" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileToolsOpen(false);
                          onSignIn();
                        }}
                        className="mb-1.5 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-3 py-2 text-xs font-extrabold text-white transition-colors hover:bg-orange-400"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>{t.login}</span>
                      </button>
                    )}

                    {/* Theme & Appearance Controls */}
                    <div className="grid grid-cols-2 gap-1.5 border-b border-zinc-200/80 pb-2 dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileToolsOpen(false);
                          onOpenThemeStudio();
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-2 py-2 text-[11px] font-bold text-zinc-800 transition-colors hover:border-orange-500/60 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-100"
                      >
                        <Palette className="h-3.5 w-3.5 text-orange-500" />
                        <span>Themes</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onToggleTheme();
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-2 py-2 text-[11px] font-bold text-zinc-800 transition-colors hover:border-orange-500/60 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-100"
                      >
                        {isDark ? (
                          <Sun className="h-3.5 w-3.5 text-orange-400" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 text-orange-500" />
                        )}
                        <span>{isDark ? 'Light' : 'Dark'}</span>
                      </button>
                    </div>

                    {/* Inline Language Translator */}
                    <div className="border-b border-zinc-200/80 py-2 dark:border-white/[0.08]">
                      <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Globe className="h-3 w-3 text-orange-500" />
                        <span>Language</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {SUPPORTED_LANGUAGES.map((opt) => (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => {
                              onLangChange(opt.code);
                              setMobileToolsOpen(false);
                            }}
                            className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
                              lang === opt.code
                                ? 'bg-orange-500 text-white shadow-sm'
                                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[0.05] dark:text-zinc-300 dark:hover:bg-white/[0.1]'
                            }`}
                          >
                            {opt.short}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="mt-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileToolsOpen(false);
                          onRandomGame();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                      >
                        <Dices className="h-3.5 w-3.5 text-orange-500" />
                        <span>{t.random ?? 'Random Game'}</span>
                      </button>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileToolsOpen(false);
                            onOpenAdmin();
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-bold text-orange-600 hover:bg-orange-500/10 dark:text-orange-400"
                        >
                          <span className="flex items-center gap-2">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{t.adminConsole}</span>
                          </span>
                          {adminBadgeCount > 0 && (
                            <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-black leading-[18px] text-white tabular-nums">
                              {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                            </span>
                          )}
                        </button>
                      )}

                      {user && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileToolsOpen(false);
                            onSignOut();
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-400"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>{t.logout}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((prev) => !prev);
                    setMobileToolsOpen(false);
                    setNotifOpen(false);
                  }}
                  aria-label="Account menu"
                  className="flex h-9 w-9 overflow-hidden rounded-full border border-orange-500/45 transition-colors hover:border-orange-500 dark:border-white/20"
                >
                  {effectiveAvatar ? (
                    <img
                      src={effectiveAvatar}
                      alt={effectiveName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-orange-500/20 text-xs font-extrabold text-orange-600 dark:bg-zinc-800 dark:text-white">
                      {(effectiveName || user.email || 'U')[0].toUpperCase()}
                    </span>
                  )}
                </button>

                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                    <div className="absolute end-0 z-50 mt-2 w-60 max-w-[calc(100vw-20px)] rounded-xl border border-zinc-200 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-[#121218]">
                      <div className="border-b border-zinc-200/80 px-2.5 py-2 dark:border-white/[0.07]">
                        <p className="truncate text-xs font-bold text-zinc-900 dark:text-white">
                          {effectiveName}
                        </p>
                        <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          {user.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenProfile();
                        }}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                      >
                        <Settings className="h-3.5 w-3.5 text-orange-500" />
                        <span>{t.profileSettings}</span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenAdmin();
                          }}
                          className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-orange-500" />
                          <span>{t.adminConsole}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignOut();
                        }}
                        className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 dark:text-red-400"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>{t.logout}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                title="Sign In"
                aria-label="Sign In"
                className="flex h-9 w-9 items-center justify-center gap-1.5 rounded-full border border-orange-500/60 bg-white/80 text-xs font-bold text-orange-600 backdrop-blur-md transition-colors hover:bg-orange-500 hover:text-white whitespace-nowrap dark:border-orange-500/65 dark:bg-[#140A0D]/70 dark:text-white dark:hover:bg-orange-500 sm:w-auto sm:rounded-lg sm:px-3"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.login}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Native-Feel Bottom Navigation Bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/90 bg-white/92 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#0B0B10]/94 md:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid h-14 grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  isActive
                    ? 'text-orange-600 dark:text-orange-400'
                    : 'text-zinc-500 active:text-zinc-900 dark:text-zinc-400 dark:active:text-white'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute inset-x-4 top-0 h-[2px] rounded-b-full bg-orange-500"
                    aria-hidden="true"
                  />
                )}
                <span className="relative">
                  <Icon className="h-[18px] w-[18px]" />
                  {item.id === 'saved' && savedCount > 0 && (
                    <span className="absolute -top-1.5 -end-2.5 min-w-[14px] rounded-full bg-orange-500 px-1 text-[9px] font-bold leading-[14px] text-white tabular-nums">
                      {savedCount > 99 ? '99+' : savedCount}
                    </span>
                  )}
                </span>
                <span className="whitespace-nowrap truncate max-w-full px-0.5">
                  {lang === 'en' ? item.mobileLabel : navLabel(item.id, item.mobileLabel)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
