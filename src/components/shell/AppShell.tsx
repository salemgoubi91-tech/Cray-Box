import React, { useMemo, useState } from 'react';
import {
  Bell,
  Coins,
  Compass,
  Globe,
  Hammer,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Newspaper,
  Package,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useOnboardingStore } from '../../state/onboardingStore';
import {
  isSearchQueryUnsafe,
  matchesSearchText,
  SEARCH_COMMUNITIES,
  SEARCH_MARKET_ITEMS,
  SEARCH_PLAYERS,
  usePlatformCatalogStore,
} from '../../state/platformCatalogStore';
import { useTheme } from '../../theme/ThemeProvider';
import { Badge, BrandLogo, Button, Card, Modal } from '../ui';
import { WalletAndPlusModal } from './WalletAndPlusModal';

export type ShellNavTab = 'home' | 'discovery' | 'avatar' | 'create' | 'more';
export type MoreMenuSection =
  | 'profile'
  | 'messages'
  | 'friends'
  | 'communities'
  | 'inventory'
  | 'marketplace'
  | 'news'
  | 'settings';

interface AppShellProps {
  activeTab: ShellNavTab;
  onSelectTab: (tab: ShellNavTab) => void;
  searchQuery: string;
  onSearchQueryChange: (next: string) => void;
  onSelectExperience: (experienceId: string) => void;
  onOpenSecurityModal: () => void;
  onOpenLanding: () => void;
  onOpen3dViewport: () => void;
  activeMoreSection: MoreMenuSection | null;
  onSelectMoreSection: (section: MoreMenuSection | null) => void;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  searchQuery,
  onSearchQueryChange,
  onSelectExperience,
  onOpenSecurityModal,
  onOpenLanding,
  onOpen3dViewport,
  activeMoreSection,
  onSelectMoreSection,
  children,
}: AppShellProps) {
  const { locale, toggleLocale, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const account = useOnboardingStore((s) => s.account);
  const signOut = useOnboardingStore((s) => s.signOut);

  const coins = usePlatformCatalogStore((s) => s.coins);
  const hasPlus = usePlatformCatalogStore((s) => s.hasPlus);
  const experiences = usePlatformCatalogStore((s) => s.experiences);
  const notifications = usePlatformCatalogStore((s) => s.notifications);
  const markAllNotificationsRead = usePlatformCatalogStore((s) => s.markAllNotificationsRead);

  const [walletOpen, setWalletOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const searchBlocked = isSearchQueryUnsafe(searchQuery);
  const trimmedSearch = searchQuery.trim();

  const searchResults = useMemo(() => {
    if (!trimmedSearch || searchBlocked) {
      return { games: [], players: [], communities: [], market: [] };
    }
    return {
      games: experiences
        .filter((g) =>
          matchesSearchText(
            `${g.titleAr} ${g.titleEn} ${g.creatorAr} ${g.creatorEn} ${g.descriptionAr} ${g.descriptionEn}`,
            trimmedSearch,
          ),
        )
        .slice(0, 4),
      players: SEARCH_PLAYERS.filter((p) =>
        matchesSearchText(`${p.username} ${p.displayNameAr} ${p.displayNameEn}`, trimmedSearch),
      ).slice(0, 3),
      communities: SEARCH_COMMUNITIES.filter((c) =>
        matchesSearchText(`${c.nameAr} ${c.nameEn}`, trimmedSearch),
      ).slice(0, 3),
      market: SEARCH_MARKET_ITEMS.filter((m) =>
        matchesSearchText(
          `${m.nameAr} ${m.nameEn} ${m.categoryAr} ${m.categoryEn}`,
          trimmedSearch,
        ),
      ).slice(0, 3),
    };
  }, [trimmedSearch, searchBlocked, experiences]);

  const totalResults =
    searchResults.games.length +
    searchResults.players.length +
    searchResults.communities.length +
    searchResults.market.length;

  const navItems: { id: ShellNavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: t('shell.navHome'), icon: <Home size={19} aria-hidden="true" /> },
    {
      id: 'discovery',
      label: t('shell.navDiscovery'),
      icon: <Compass size={19} aria-hidden="true" />,
    },
    { id: 'avatar', label: t('shell.navAvatar'), icon: <User size={19} aria-hidden="true" /> },
    { id: 'create', label: t('shell.navCreate'), icon: <Hammer size={19} aria-hidden="true" /> },
    { id: 'more', label: t('shell.navMore'), icon: <Menu size={19} aria-hidden="true" /> },
  ];

  const moreMenuItems: {
    id: MoreMenuSection | 'logout';
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'profile', label: t('moreMenu.profile'), icon: <User size={17} aria-hidden="true" /> },
    {
      id: 'messages',
      label: t('moreMenu.messages'),
      icon: <MessageSquare size={17} aria-hidden="true" />,
    },
    { id: 'friends', label: t('moreMenu.friends'), icon: <Users size={17} aria-hidden="true" /> },
    {
      id: 'communities',
      label: t('moreMenu.communities'),
      icon: <Globe size={17} aria-hidden="true" />,
    },
    {
      id: 'inventory',
      label: t('moreMenu.inventory'),
      icon: <Package size={17} aria-hidden="true" />,
    },
    {
      id: 'marketplace',
      label: t('moreMenu.marketplace'),
      icon: <ShoppingBag size={17} aria-hidden="true" />,
    },
    { id: 'news', label: t('moreMenu.news'), icon: <Newspaper size={17} aria-hidden="true" /> },
    {
      id: 'settings',
      label: t('moreMenu.settings'),
      icon: <Settings size={17} aria-hidden="true" />,
    },
    { id: 'logout', label: t('moreMenu.signOut'), icon: <LogOut size={17} aria-hidden="true" /> },
  ];

  const handleMoreSelect = (id: MoreMenuSection | 'logout') => {
    if (id === 'logout') {
      signOut();
      onSelectMoreSection(null);
      onOpenLanding();
      return;
    }
    if (id === 'settings') {
      onSelectMoreSection(id);
      onOpenSecurityModal();
      return;
    }
    onSelectMoreSection(id);
    onSelectTab('more');
  };

  return (
    <div className="min-h-screen bg-[var(--cb-canvas)] text-[var(--cb-text-primary)] flex flex-col">
      {/* Top Bar: 60px, #FFFFFF light / #171921 dark, 1px border */}
      <header className="sticky top-0 z-30 h-[60px] border-b border-[var(--cb-border)] bg-[var(--cb-nav)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-5">
          {/* Start: Brand */}
          <button
            type="button"
            onClick={() => {
              onSelectTab('home');
              onSelectMoreSection(null);
            }}
            className="cb-focus-ring rounded-[8px] shrink-0 cursor-pointer"
          >
            <BrandLogo size="sm" />
          </button>

          {/* Center: Unified Search (supports "exact phrase" + safety filter) */}
          <div className="relative flex-1 max-w-[520px]">
            <div className="relative flex items-center">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute start-3 text-[var(--cb-text-muted)]"
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && trimmedSearch && !searchBlocked) {
                    onSelectTab('discovery');
                    setSearchFocused(false);
                  }
                }}
                placeholder={t('shell.searchPlaceholder')}
                aria-label={t('shell.searchPlaceholder')}
                className={`cb-body-md w-full min-h-[40px] rounded-[8px] border bg-[var(--cb-subtle)] ps-9 pe-9 text-[var(--cb-text-primary)] placeholder:text-[var(--cb-text-muted)] focus:outline-none focus:bg-[var(--cb-surface)] ${
                  searchBlocked
                    ? 'border-[var(--cb-error)] focus:ring-2 focus:ring-[var(--cb-error)]/30'
                    : 'border-[var(--cb-border)] focus:border-[var(--cb-focus-ring)] focus:ring-2 focus:ring-[var(--cb-focus-ring)]/25'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchQueryChange('')}
                  aria-label={t('preview.searchClear')}
                  className="cb-focus-ring absolute end-1.5 inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--cb-text-muted)] hover:text-[var(--cb-text-primary)] cursor-pointer"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Direct safety filter warning OR instant multi-scope search results popover */}
            {searchBlocked && (
              <div
                role="alert"
                style={{ boxShadow: 'var(--cb-shadow-popover)' }}
                className="absolute top-[46px] inset-x-0 z-40 rounded-[8px] border border-[var(--cb-error)]/40 bg-[var(--cb-surface)] px-3.5 py-2.5 cb-body-sm text-[var(--cb-error)] text-start"
              >
                {t('shell.searchBlocked')}
              </div>
            )}

            {searchFocused && trimmedSearch && !searchBlocked && (
              <div
                style={{ boxShadow: 'var(--cb-shadow-popover)' }}
                className="absolute top-[46px] inset-x-0 z-40 max-h-[380px] overflow-y-auto rounded-[10px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-3 text-start"
              >
                {totalResults === 0 ? (
                  <p className="cb-body-sm text-[var(--cb-text-muted)] px-2 py-1">
                    {t('shell.searchNoResults')}
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {searchResults.games.length > 0 && (
                      <div>
                        <div className="cb-label-md text-[var(--cb-text-muted)] px-2 pb-1">
                          {t('shell.searchGames')}
                        </div>
                        {searchResults.games.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onMouseDown={() => onSelectExperience(g.id)}
                            className="w-full flex items-center justify-between rounded-[6px] px-2 py-2 cb-body-sm text-[var(--cb-text-primary)] hover:bg-[var(--cb-subtle)] cursor-pointer text-start"
                          >
                            <span className="truncate font-medium">
                              {locale === 'ar' ? g.titleAr : g.titleEn}
                            </span>
                            <span className="cb-caption text-[var(--cb-text-muted)] tabular-nums shrink-0">
                              {g.approvalPercent}%
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.players.length > 0 && (
                      <div className="border-t border-[var(--cb-border)] pt-2">
                        <div className="cb-label-md text-[var(--cb-text-muted)] px-2 pb-1">
                          {t('shell.searchPlayers')}
                        </div>
                        {searchResults.players.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between px-2 py-1.5 cb-body-sm text-[var(--cb-text-primary)]"
                          >
                            <span>{locale === 'ar' ? p.displayNameAr : p.displayNameEn}</span>
                            <span dir="ltr" className="cb-caption text-[var(--cb-text-muted)]">
                              @{p.username}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {searchResults.communities.length > 0 && (
                      <div className="border-t border-[var(--cb-border)] pt-2">
                        <div className="cb-label-md text-[var(--cb-text-muted)] px-2 pb-1">
                          {t('shell.searchCommunities')}
                        </div>
                        {searchResults.communities.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between px-2 py-1.5 cb-body-sm text-[var(--cb-text-primary)]"
                          >
                            <span>{locale === 'ar' ? c.nameAr : c.nameEn}</span>
                            <span className="cb-caption text-[var(--cb-text-muted)] tabular-nums">
                              {c.membersCount.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {searchResults.market.length > 0 && (
                      <div className="border-t border-[var(--cb-border)] pt-2">
                        <div className="cb-label-md text-[var(--cb-text-muted)] px-2 pb-1">
                          {t('shell.searchMarket')}
                        </div>
                        {searchResults.market.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between px-2 py-1.5 cb-body-sm text-[var(--cb-text-primary)]"
                          >
                            <span>{locale === 'ar' ? m.nameAr : m.nameEn}</span>
                            <span className="cb-caption text-[var(--cb-text-muted)] tabular-nums">
                              {m.priceCoins} Coins
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* End: CRAY Coins + Notifications + Quick Settings (Theme / Language) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWalletOpen(true)}
              aria-label={t('shell.coinsLabel')}
              className="cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-2.5 sm:px-3 cb-label-md font-semibold text-[var(--cb-text-primary)] hover:bg-[var(--cb-subtle)] tabular-nums cursor-pointer"
            >
              <Coins size={15} className="text-[var(--cb-warning)] shrink-0" aria-hidden="true" />
              <span>{coins.toLocaleString()}</span>
              {hasPlus && (
                <span className="hidden sm:inline text-[var(--cb-link)]">
                  · {t('shell.plusBadge')}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={t('shell.notificationsTitle')}
              className="cb-focus-ring relative inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-primary)] hover:bg-[var(--cb-subtle)] cursor-pointer"
            >
              <Bell size={17} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -end-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--cb-accent-coral)] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t('controls.themeLabel')}
              className="cb-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)] cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon size={16} aria-hidden="true" />
              ) : (
                <Sun size={16} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t('controls.languageLabel')}
              className="cb-focus-ring hidden sm:inline-flex min-h-[40px] items-center gap-1 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-2.5 cb-label-md font-semibold text-[var(--cb-text-primary)] hover:bg-[var(--cb-subtle)] whitespace-nowrap cursor-pointer"
            >
              <span>{locale === 'ar' ? t('controls.langEn') : t('controls.langAr')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace: Desktop Start Sidebar + Fluid Content */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        {/* Desktop & Tablet Start Sidebar */}
        <aside className="hidden md:flex w-[224px] shrink-0 flex-col justify-between border-e border-[var(--cb-border)] bg-[var(--cb-nav)] p-3">
          <nav aria-label="Workspace Navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    if (item.id !== 'more') {
                      onSelectMoreSection(null);
                    }
                  }}
                  className={`cb-focus-ring flex min-h-[44px] items-center gap-3 rounded-[8px] px-3 cb-body-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)] border border-[var(--cb-border)]'
                      : 'text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)]/70 hover:text-[var(--cb-text-primary)] border border-transparent'
                  }`}
                >
                  <span className={active ? 'text-[var(--cb-link)]' : ''}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex flex-col gap-2 border-t border-[var(--cb-border)] pt-3 text-start">
            <button
              type="button"
              onClick={onOpenSecurityModal}
              className="cb-focus-ring flex min-h-[40px] items-center gap-2 rounded-[8px] px-3 cb-caption font-medium text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)] cursor-pointer"
            >
              <Shield size={15} aria-hidden="true" />
              <span className="truncate">
                {account ? `@${account.username}` : t('safety.tabTwoStep')}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenLanding}
              className="cb-focus-ring flex min-h-[36px] items-center rounded-[8px] px-3 cb-caption text-[var(--cb-link)] hover:bg-[var(--cb-subtle)] cursor-pointer"
            >
              {t('shell.landingLink')}
            </button>
          </div>
        </aside>

        {/* Scrollable Content Region */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 py-6 pb-24 md:pb-10">
          {activeTab === 'more' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <Card className="lg:col-span-3 p-2">
                <div className="flex flex-col gap-1">
                  {moreMenuItems.map((item) => {
                    const selected = activeMoreSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleMoreSelect(item.id)}
                        className={`cb-focus-ring flex min-h-[44px] items-center gap-3 rounded-[8px] px-3 cb-body-sm font-medium transition-colors cursor-pointer text-start ${
                          selected
                            ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)]'
                            : 'text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)]'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </Card>

              <div className="lg:col-span-9 min-w-0">{children}</div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Max 5 tabs, 44px+ targets, safe-area inset) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--cb-border)] bg-[var(--cb-nav)] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  if (item.id !== 'more') {
                    onSelectMoreSection(null);
                  }
                }}
                className={`cb-focus-ring flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
                  active ? 'text-[var(--cb-link)]' : 'text-[var(--cb-text-secondary)]'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-medium whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Wallet & Plus Modal */}
      <WalletAndPlusModal open={walletOpen} onClose={() => setWalletOpen(false)} />

      {/* Notifications Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title={t('shell.notificationsTitle')}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button variant="outline" onClick={markAllNotificationsRead}>
              {t('shell.markAllRead')}
            </Button>
            <Button variant="ghost" onClick={() => setNotifOpen(false)}>
              {t('controls.close')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col divide-y divide-[var(--cb-border)]">
          {notifications.map((n) => (
            <div key={n.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
              <div className="text-start">
                <p
                  className={`cb-body-sm ${
                    n.read
                      ? 'text-[var(--cb-text-secondary)]'
                      : 'font-semibold text-[var(--cb-text-primary)]'
                  }`}
                >
                  {locale === 'ar' ? n.titleAr : n.titleEn}
                </p>
                <span className="cb-caption text-[var(--cb-text-muted)]">
                  {locale === 'ar' ? n.timeAr : n.timeEn}
                </span>
              </div>
              {!n.read && <Badge variant="cyan">•</Badge>}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
