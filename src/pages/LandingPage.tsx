import React, { useState } from 'react';
import {
  Globe,
  Laptop,
  LogOut,
  MonitorPlay,
  Moon,
  Play,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { LogInModal } from '../components/auth/LogInModal';
import { SecurityAndAgeModal } from '../components/auth/SecurityAndAgeModal';
import { SignUpModal } from '../components/auth/SignUpModal';
import {
  GameSceneThumbnail,
  LandingSceneVariant,
} from '../components/landing/GameSceneThumbnail';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  CardContent,
  CardHeader,
  DirectionalIcon,
  Modal,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { isUnder13Bracket, useOnboardingStore } from '../state/onboardingStore';
import { useTheme } from '../theme/ThemeProvider';

interface LandingPageProps {
  onOpen3dViewport: () => void;
  onOpenStage1Preview: () => void;
  onEnterPlatform?: () => void;
}

type PlatformKind = 'ios' | 'android' | 'desktop' | 'web';

interface TrendingGame {
  id: string;
  variant: LandingSceneVariant;
  titleKey: string;
  authorKey: string;
  likesKey: string;
  playersKey: string;
  age: string;
}

const TRENDING_GAMES: TrendingGame[] = [
  {
    id: 'sunlit-tower',
    variant: 'sunlitTower',
    titleKey: 'landing.games.sunlitTowerTitle',
    authorKey: 'landing.games.sunlitTowerAuthor',
    likesKey: 'landing.games.sunlitTowerLikes',
    playersKey: 'landing.games.sunlitTowerPlayers',
    age: '9+',
  },
  {
    id: 'sky-obby',
    variant: 'skyObby',
    titleKey: 'landing.games.skyObbyTitle',
    authorKey: 'landing.games.skyObbyAuthor',
    likesKey: 'landing.games.skyObbyLikes',
    playersKey: 'landing.games.skyObbyPlayers',
    age: '5+',
  },
  {
    id: 'cube-maze',
    variant: 'cubeMaze',
    titleKey: 'landing.games.cubeMazeTitle',
    authorKey: 'landing.games.cubeMazeAuthor',
    likesKey: 'landing.games.cubeMazeLikes',
    playersKey: 'landing.games.cubeMazePlayers',
    age: '9+',
  },
  {
    id: 'orbit-race',
    variant: 'orbitRace',
    titleKey: 'landing.games.orbitRaceTitle',
    authorKey: 'landing.games.orbitRaceAuthor',
    likesKey: 'landing.games.orbitRaceLikes',
    playersKey: 'landing.games.orbitRacePlayers',
    age: '13+',
  },
];

export function LandingPage({
  onOpen3dViewport,
  onOpenStage1Preview,
  onEnterPlatform,
}: LandingPageProps) {
  const { locale, toggleLocale, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const account = useOnboardingStore((s) => s.account);
  const signOut = useOnboardingStore((s) => s.signOut);

  const [signUpOpen, setSignUpOpen] = useState(false);
  const [logInOpen, setLogInOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [safetyInitialTab, setSafetyInitialTab] = useState<'twoStep' | 'age'>('twoStep');
  const [platformModal, setPlatformModal] = useState<PlatformKind | null>(null);

  const openSafetyModal = (tab: 'twoStep' | 'age' = 'twoStep') => {
    setSafetyInitialTab(tab);
    setSafetyOpen(true);
  };

  const platformMeta: Record<
    PlatformKind,
    { label: string; desc: string; icon: React.ReactNode }
  > = {
    ios: {
      label: t('landing.platformIos'),
      desc: t('landing.platformIosDesc'),
      icon: <Smartphone size={16} aria-hidden="true" />,
    },
    android: {
      label: t('landing.platformAndroid'),
      desc: t('landing.platformAndroidDesc'),
      icon: <Smartphone size={16} aria-hidden="true" />,
    },
    desktop: {
      label: t('landing.platformDesktop'),
      desc: t('landing.platformDesktopDesc'),
      icon: <Laptop size={16} aria-hidden="true" />,
    },
    web: {
      label: t('landing.platformWeb'),
      desc: t('landing.platformWebDesc'),
      icon: <MonitorPlay size={16} aria-hidden="true" />,
    },
  };

  return (
    <div className="min-h-screen bg-[var(--cb-canvas)] text-[var(--cb-text-primary)] flex flex-col">
      {/* Stage 2 Top Bar: 64px white bar, BrandLogo at start, nav links, Language switch + Log In at end */}
      <header className="sticky top-0 z-20 h-16 border-b border-[var(--cb-border)] bg-[var(--cb-nav)]">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-6 px-4 sm:px-6">
          <a href="#top" className="cb-focus-ring rounded-[8px] shrink-0">
            <BrandLogo />
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
            <a
              href="#trending"
              className="cb-body-sm whitespace-nowrap shrink-0 font-medium text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] transition-colors"
            >
              {t('landing.navTrending')}
            </a>
            <a
              href="#platforms"
              className="cb-body-sm whitespace-nowrap shrink-0 font-medium text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] transition-colors"
            >
              {t('landing.navPlatforms')}
            </a>
            <a
              href="#safety"
              className="cb-body-sm whitespace-nowrap shrink-0 font-medium text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] transition-colors"
            >
              {t('landing.navSafety')}
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleLocale}
              className="cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 cb-body-sm font-medium text-[var(--cb-text-primary)] hover:bg-[var(--cb-subtle)] whitespace-nowrap cursor-pointer"
            >
              <Globe size={15} aria-hidden="true" />
              <span>{locale === 'ar' ? t('controls.langEn') : t('controls.langAr')}</span>
            </button>

            {account ? (
              <Button
                variant="outline"
                onClick={() => openSafetyModal('twoStep')}
                startIcon={<ShieldCheck size={16} aria-hidden="true" />}
              >
                <span dir="ltr">@{account.username}</span>
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setLogInOpen(true)}>
                {t('preview.logIn')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main
        id="top"
        className="flex-1 mx-auto w-full max-w-[1280px] px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-10"
      >
        {/* Signed-in Session Summary Bar */}
        {account && (
          <section aria-label="Account session">
            <Card className="px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2.5 text-start">
                  <span className="cb-body-sm text-[var(--cb-text-secondary)]">
                    {t('landing.signedInAs')}{' '}
                    <strong dir="ltr" className="text-[var(--cb-text-primary)]">
                      @{account.username}
                    </strong>
                  </span>
                  <Badge variant="cyan">
                    {t('landing.ageBracketLabel')}: {t(`safety.ageBrackets.${account.ageBracket}`)}
                  </Badge>
                  <Badge variant={account.twoStepEnabled ? 'success' : 'warning'}>
                    {account.twoStepEnabled
                      ? t('landing.twoFactorStatusOn')
                      : t('landing.twoFactorStatusOff')}
                  </Badge>
                  {isUnder13Bracket(account.ageBracket) && (
                    <Badge variant="neutral">{t('landing.contactSanitizedBadge')}</Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => openSafetyModal('twoStep')}
                    startIcon={<ShieldCheck size={15} aria-hidden="true" />}
                  >
                    {t('landing.openSafetyModal')}
                  </Button>
                  <Button variant="ghost" onClick={signOut} startIcon={<LogOut size={15} aria-hidden="true" />}>
                    {t('landing.signOut')}
                  </Button>
                </div>
              </div>
            </Card>
          </section>
        )}

        {/* Calm Hero Section + Organized 2x2 Game Preview */}
        <section className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8">
          <div className="lg:col-span-6 flex flex-col items-start gap-5 text-start">
            <h1 className="cb-display-md text-[var(--cb-text-primary)] max-w-[18ch]">
              {t('landing.heroTitle')}
            </h1>
            <p className="cb-body-md text-[var(--cb-text-secondary)] max-w-[52ch]">
              {t('landing.heroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" size="lg" onClick={() => setSignUpOpen(true)}>
                {t('preview.signUp')}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  if (onEnterPlatform) {
                    onEnterPlatform();
                    return;
                  }
                  const el = document.getElementById('trending');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                {t('landing.browseGames')}
              </Button>
            </div>

            {/* Platform download/launch links */}
            <div id="platforms" className="flex flex-wrap items-center gap-2 pt-2">
              <span className="cb-body-sm text-[var(--cb-text-muted)] me-1">
                {t('landing.platformsLabel')}
              </span>
              {(['ios', 'android', 'desktop', 'web'] as PlatformKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() =>
                    kind === 'web' ? onOpen3dViewport() : setPlatformModal(kind)
                  }
                  className="cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 cb-label-md font-semibold text-[var(--cb-text-primary)] hover:bg-[var(--cb-subtle)] whitespace-nowrap cursor-pointer transition-colors"
                >
                  {platformMeta[kind].icon}
                  <span>{platformMeta[kind].label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Clean Organized 2x2 Grid of Trending Game Visuals */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-3.5">
            {TRENDING_GAMES.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={onOpen3dViewport}
                className="cb-focus-ring group rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] overflow-hidden text-start hover:border-[var(--cb-text-muted)]/60 transition-colors cursor-pointer"
              >
                <div className="relative aspect-video w-full overflow-hidden border-b border-[var(--cb-border)]">
                  <GameSceneThumbnail variant={game.variant} title={t(game.titleKey)} />
                  <span className="cb-label-md absolute top-2 start-2 rounded-[6px] border border-[var(--cb-border)] bg-[var(--cb-surface)]/95 px-2 py-0.5 font-semibold text-[var(--cb-text-primary)] tabular-nums">
                    {game.age}
                  </span>
                </div>
                <div className="p-3">
                  <div className="cb-heading-sm text-[var(--cb-text-primary)] truncate">
                    {t(game.titleKey)}
                  </div>
                  <div className="cb-label-md text-[var(--cb-text-secondary)] truncate tabular-nums mt-0.5">
                    {t(game.likesKey)} · {t(game.playersKey)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Trending Games Grid */}
        <section id="trending" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="text-start">
              <h2 className="cb-heading-lg text-[var(--cb-text-primary)]">
                {t('landing.trendingTitle')}
              </h2>
              <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
                {t('landing.trendingSubtitle')}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={onOpen3dViewport}
              startIcon={<MonitorPlay size={16} aria-hidden="true" />}
            >
              {t('app.open3dEngine')}
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TRENDING_GAMES.map((game) => (
              <Card key={game.id} className="overflow-hidden flex flex-col">
                <div className="relative aspect-video w-full overflow-hidden border-b border-[var(--cb-border)]">
                  <GameSceneThumbnail variant={game.variant} title={t(game.titleKey)} />
                  <div className="absolute top-2.5 start-2.5">
                    <Badge variant="age">{game.age}</Badge>
                  </div>
                </div>
                <div className="p-4 flex flex-1 flex-col justify-between gap-3 text-start">
                  <div>
                    <h3 className="cb-heading-sm text-[var(--cb-text-primary)] truncate">
                      {t(game.titleKey)}
                    </h3>
                    <p className="cb-body-sm text-[var(--cb-text-secondary)] truncate">
                      {t(game.authorKey)}
                    </p>
                    <p className="cb-label-md text-[var(--cb-text-secondary)] tabular-nums mt-1.5">
                      {t(game.likesKey)} · {t(game.playersKey)}
                    </p>
                  </div>

                  <Button
                    variant="primary"
                    fullWidth
                    onClick={onOpen3dViewport}
                    startIcon={
                      <DirectionalIcon icon={Play} size={15} mirrorInRtl={false} />
                    }
                  >
                    {t('preview.play')}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Safety & Age Verification Section */}
        <section id="safety">
          <Card>
            <CardHeader
              title={t('landing.safetyTitle')}
              subtitle={t('landing.safetySubtitle')}
              action={
                <Button
                  variant="outline"
                  onClick={() => openSafetyModal('twoStep')}
                  startIcon={<ShieldCheck size={16} aria-hidden="true" />}
                >
                  {t('landing.openSafetyModal')}
                </Button>
              }
            />
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(['5-8', '9-12', '13-17', '18+'] as const).map((bracket) => (
                  <button
                    key={bracket}
                    type="button"
                    onClick={() => openSafetyModal('age')}
                    className="cb-focus-ring rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] p-3.5 text-start hover:bg-[var(--cb-subtle)] transition-colors cursor-pointer"
                  >
                    <div className="cb-heading-sm text-[var(--cb-text-primary)]">
                      {t(`safety.ageBrackets.${bracket}`)}
                    </div>
                    <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
                      {t(`safety.ageRules.${bracket}`)}
                    </p>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-[var(--cb-border)] bg-[var(--cb-nav)] py-5">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <p className="cb-caption text-[var(--cb-text-muted)]">{t('app.copyright')}</p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={toggleTheme}
              className="cb-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-2.5 cb-caption text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)] cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon size={14} aria-hidden="true" />
              ) : (
                <Sun size={14} aria-hidden="true" />
              )}
              <span>
                {theme === 'light' ? t('controls.themeDark') : t('controls.themeLight')}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenStage1Preview}
              className="cb-focus-ring cb-caption text-[var(--cb-link)] hover:underline cursor-pointer"
            >
              {t('app.designSystemLink')}
            </button>
            <button
              type="button"
              onClick={onOpen3dViewport}
              className="cb-focus-ring cb-caption text-[var(--cb-link)] hover:underline cursor-pointer"
            >
              {t('app.open3dEngine')}
            </button>
          </div>
        </div>
      </footer>

      {/* Auth & Safety Modals */}
      <SignUpModal
        open={signUpOpen}
        onClose={() => setSignUpOpen(false)}
        onSwitchToLogIn={() => {
          setSignUpOpen(false);
          setLogInOpen(true);
        }}
        onComplete={() => openSafetyModal('age')}
      />

      <LogInModal
        open={logInOpen}
        onClose={() => setLogInOpen(false)}
        onSwitchToSignUp={() => {
          setLogInOpen(false);
          setSignUpOpen(true);
        }}
        onComplete={() => onEnterPlatform?.()}
      />

      <SecurityAndAgeModal
        open={safetyOpen}
        onClose={() => setSafetyOpen(false)}
        initialTab={safetyInitialTab}
      />

      <Modal
        open={platformModal !== null}
        onClose={() => setPlatformModal(null)}
        title={t('landing.platformDialogTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPlatformModal(null)}>
              {t('controls.close')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setPlatformModal(null);
                onOpen3dViewport();
              }}
            >
              {t('landing.launchWebNow')}
            </Button>
          </>
        }
      >
        {platformModal && (
          <div className="flex flex-col gap-2">
            <h4 className="cb-heading-sm text-[var(--cb-text-primary)]">
              {platformMeta[platformModal].label}
            </h4>
            <p>{platformMeta[platformModal].desc}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
