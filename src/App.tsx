import { lazy, Suspense, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { QrCodeSvg } from './components/auth/QrCodeSvg';
import { SecurityAndAgeModal } from './components/auth/SecurityAndAgeModal';
import { AppShell, MoreMenuSection, ShellNavTab } from './components/shell/AppShell';
import { Badge, Button, Card } from './components/ui';
import { AppErrorBoundary } from './hub/AppErrorBoundary';
import { I18nProvider, useI18n } from './i18n/I18nProvider';
import { HomePage } from './pages/HomePage';
import { useOnboardingStore } from './state/onboardingStore';
import {
  SEARCH_COMMUNITIES,
  usePlatformCatalogStore,
} from './state/platformCatalogStore';
import { ThemeProvider } from './theme/ThemeProvider';

// Lazy-load heavy engines & secondary routes so mobile/initial boot stays fast and lightweight.
const GameViewport = lazy(() =>
  import('./client/GameViewport').then((m) => ({ default: m.GameViewport })),
);
const AvatarMarketplacePage = lazy(() =>
  import('./pages/AvatarMarketplacePage').then((m) => ({ default: m.AvatarMarketplacePage })),
);
const CreatorHubPage = lazy(() =>
  import('./pages/CreatorHubPage').then((m) => ({ default: m.CreatorHubPage })),
);
const DesignSystemPreview = lazy(() =>
  import('./pages/DesignSystemPreview').then((m) => ({ default: m.DesignSystemPreview })),
);
const DiscoveryPage = lazy(() =>
  import('./pages/DiscoveryPage').then((m) => ({ default: m.DiscoveryPage })),
);
const ExperienceDetailsPage = lazy(() =>
  import('./pages/ExperienceDetailsPage').then((m) => ({ default: m.ExperienceDetailsPage })),
);
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const SocialPartyPage = lazy(() =>
  import('./pages/SocialPartyPage').then((m) => ({ default: m.SocialPartyPage })),
);

function RouteLoader({ fullscreen = false }: { fullscreen?: boolean }) {
  const { locale } = useI18n();
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2.5 text-[var(--cb-text-secondary)] ${
        fullscreen ? 'min-h-screen w-screen bg-[var(--cb-canvas)]' : 'min-h-[260px] w-full'
      }`}
    >
      <div
        className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--cb-border)] border-t-[var(--cb-accent-cyan)]"
        aria-hidden="true"
      />
      <span className="cb-caption">{locale === 'ar' ? 'جاري التحميل…' : 'Loading…'}</span>
    </div>
  );
}

type AppMode = 'app' | 'landing' | 'stage1' | 'engine';

function readInitialMode(): AppMode {
  if (typeof window === 'undefined') {
    return 'app';
  }
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  if (mode === 'engine') return 'engine';
  if (mode === 'stage1') return 'stage1';
  if (mode === 'landing') return 'landing';
  return 'app';
}

function AppWorkspace() {
  const [mode, setMode] = useState<AppMode>(readInitialMode);
  const [activeTab, setActiveTab] = useState<ShellNavTab>('home');
  const [moreSection, setMoreSection] = useState<MoreMenuSection | null>('friends');
  const [selectedExpId, setSelectedExpId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [securityModalOpen, setSecurityModalOpen] = useState(false);

  const { locale, t } = useI18n();
  const experiences = usePlatformCatalogStore((s) => s.experiences);
  const hasPlus = usePlatformCatalogStore((s) => s.hasPlus);
  const notifications = usePlatformCatalogStore((s) => s.notifications);
  const account = useOnboardingStore((s) => s.account);

  if (mode === 'engine') {
    return (
      <div className="relative h-screen w-screen overflow-hidden">
        <Suspense fallback={<RouteLoader fullscreen />}>
          <GameViewport stage5Mode onLeaveGame={() => setMode('app')} />
        </Suspense>
      </div>
    );
  }

  if (mode === 'stage1') {
    return (
      <Suspense fallback={<RouteLoader fullscreen />}>
        <DesignSystemPreview
          onOpen3dViewport={() => setMode('engine')}
          onOpenLanding={() => setMode('landing')}
        />
      </Suspense>
    );
  }

  if (mode === 'landing') {
    return (
      <Suspense fallback={<RouteLoader fullscreen />}>
        <LandingPage
          onOpen3dViewport={() => setMode('engine')}
          onOpenStage1Preview={() => setMode('stage1')}
          onEnterPlatform={() => {
            setSelectedExpId(null);
            setActiveTab('home');
            setMode('app');
          }}
        />
      </Suspense>
    );
  }

  const selectedExperience = selectedExpId
    ? experiences.find((item) => item.id === selectedExpId) ?? null
    : null;

  const renderMoreContent = () => {
    const section = moreSection ?? 'friends';
    if (section === 'friends' || section === 'messages') {
      return (
        <Suspense fallback={<RouteLoader />}>
          <SocialPartyPage onJoinExperience={() => setMode('engine')} />
        </Suspense>
      );
    }
    if (section === 'marketplace') {
      return (
        <Suspense fallback={<RouteLoader />}>
          <AvatarMarketplacePage key="market" initialMode="market" />
        </Suspense>
      );
    }
    if (section === 'inventory') {
      return (
        <Suspense fallback={<RouteLoader />}>
          <AvatarMarketplacePage key="inventory" initialMode="inventory" />
        </Suspense>
      );
    }
    if (section === 'communities') {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SEARCH_COMMUNITIES.map((c) => (
            <Card key={c.id} className="p-5 flex items-center justify-between gap-4 text-start">
              <div>
                <h3 className="cb-heading-sm text-[var(--cb-text-primary)]">
                  {locale === 'ar' ? c.nameAr : c.nameEn}
                </h3>
                <p className="cb-caption text-[var(--cb-text-secondary)] tabular-nums mt-0.5">
                  {c.membersCount.toLocaleString()} {t('experience.playersUnit')}
                </p>
              </div>
              <Button variant="outline" onClick={() => setMode('engine')}>
                {t('experience.joinServer')}
              </Button>
            </Card>
          ))}
        </div>
      );
    }
    if (section === 'news') {
      return (
        <div className="flex flex-col gap-3">
          {notifications.map((n) => (
            <Card key={n.id} className="p-4 text-start">
              <div className="cb-heading-sm text-[var(--cb-text-primary)]">
                {locale === 'ar' ? n.titleAr : n.titleEn}
              </div>
              <div className="cb-caption text-[var(--cb-text-muted)] mt-1">
                {locale === 'ar' ? n.timeAr : n.timeEn}
              </div>
            </Card>
          ))}
        </div>
      );
    }
    // Profile view with QR & Plus badge
    return (
      <Card className="p-6 flex flex-col sm:flex-row items-center sm:items-start justify-between gap-6 text-start">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 dir="ltr" className="cb-heading-lg text-[var(--cb-text-primary)]">
              @{account?.username ?? 'salem_91'}
            </h2>
            {hasPlus && (
              <Badge variant="cyan" icon={<Sparkles size={13} aria-hidden="true" />}>
                CRAY BOX Plus
              </Badge>
            )}
            <Badge variant="neutral">
              {t(`safety.ageBrackets.${account?.ageBracket ?? '13-17'}`)}
            </Badge>
          </div>
          <p className="cb-body-sm text-[var(--cb-text-secondary)]">
            {t('social.qrModalDesc')}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="outline" onClick={() => setSecurityModalOpen(true)}>
              {t('landing.openSafetyModal')}
            </Button>
            <Button variant="primary" onClick={() => setActiveTab('avatar')}>
              {t('avatar.modeEditor')}
            </Button>
          </div>
        </div>
        <QrCodeSvg
          value={`craybox://profile/${account?.username ?? 'salem_91'}`}
          size={132}
          label={t('social.qrModalTitle')}
        />
      </Card>
    );
  };

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setSelectedExpId(null);
          if (tab === 'more' && !moreSection) {
            setMoreSection('friends');
          }
        }}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onSelectExperience={(expId) => setSelectedExpId(expId)}
        onOpenSecurityModal={() => setSecurityModalOpen(true)}
        onOpenLanding={() => setMode('landing')}
        onOpen3dViewport={() => setMode('engine')}
        activeMoreSection={moreSection}
        onSelectMoreSection={setMoreSection}
      >
        {selectedExperience ? (
          <Suspense fallback={<RouteLoader />}>
            <ExperienceDetailsPage
              experience={selectedExperience}
              onBack={() => setSelectedExpId(null)}
              onPlay={() => setMode('engine')}
            />
          </Suspense>
        ) : activeTab === 'discovery' ? (
          <Suspense fallback={<RouteLoader />}>
            <DiscoveryPage
              searchQuery={searchQuery}
              onSelectExperience={(expId) => setSelectedExpId(expId)}
            />
          </Suspense>
        ) : activeTab === 'avatar' ? (
          <Suspense fallback={<RouteLoader />}>
            <AvatarMarketplacePage key="avatar-editor" initialMode="editor" />
          </Suspense>
        ) : activeTab === 'create' ? (
          <Suspense fallback={<RouteLoader />}>
            <CreatorHubPage onOpen3dViewport={() => setMode('engine')} />
          </Suspense>
        ) : activeTab === 'more' ? (
          renderMoreContent()
        ) : (
          <HomePage
            onSelectExperience={(expId) => setSelectedExpId(expId)}
            onPlayExperience={() => setMode('engine')}
          />
        )}
      </AppShell>

      <SecurityAndAgeModal
        open={securityModalOpen}
        onClose={() => setSecurityModalOpen(false)}
      />
    </>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <I18nProvider>
          <AppWorkspace />
        </I18nProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}
