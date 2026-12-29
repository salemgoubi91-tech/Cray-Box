import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Globe,
  Info,
  Lock,
  Moon,
  Play,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  CardContent,
  CardHeader,
  DirectionalIcon,
  ExperienceCardPreview,
  Input,
  Modal,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';

interface DesignSystemPreviewProps {
  onOpen3dViewport?: () => void;
  onOpenLanding?: () => void;
}

const UNSAFE_SEARCH_PATTERNS = /(<script|javascript:|eval\(|onerror=|http:\/\/)/i;

export function DesignSystemPreview({
  onOpen3dViewport,
  onOpenLanding,
}: DesignSystemPreviewProps) {
  const { theme, setTheme } = useTheme();
  const { locale, dir, setLocale, t } = useI18n();

  const [username, setUsername] = useState('salem_91');
  const [searchQuery, setSearchQuery] = useState('');
  const [debounceCount, setDebounceCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalConfirmed, setModalConfirmed] = useState(false);
  const [playToast, setPlayToast] = useState(false);

  const usernameHasSpace = /\s/.test(username);
  const usernameTooShort = username.length > 0 && username.length < 3;
  const usernameError =
    usernameHasSpace || usernameTooShort ? t('preview.usernameHelper') : undefined;

  const searchBlocked = UNSAFE_SEARCH_PATTERNS.test(searchQuery);

  const swatches = [
    {
      labelKey: 'tokens.canvas',
      token: '--cb-canvas',
      hex: theme === 'light' ? '#F6F7FA' : '#13141A',
    },
    {
      labelKey: 'tokens.surface',
      token: '--cb-surface',
      hex: theme === 'light' ? '#FFFFFF' : '#1D202A',
    },
    {
      labelKey: 'tokens.subtle',
      token: '--cb-subtle',
      hex: theme === 'light' ? '#EFF1F5' : '#242834',
    },
    {
      labelKey: 'tokens.border',
      token: '--cb-border',
      hex: theme === 'light' ? '#E3E6ED' : '#2B2F3D',
    },
    {
      labelKey: 'tokens.textPrimary',
      token: '--cb-text-primary',
      hex: theme === 'light' ? '#13141A' : '#FFFFFF',
    },
    {
      labelKey: 'tokens.textSecondary',
      token: '--cb-text-secondary',
      hex: theme === 'light' ? '#4A5060' : '#AEB4C4',
    },
    {
      labelKey: 'tokens.primaryAction',
      token: '--cb-accent-coral',
      hex: '#FF3B5C',
    },
    {
      labelKey: 'tokens.secondaryAccent',
      token: '--cb-accent-cyan',
      hex: theme === 'light' ? '#00A8C6' : '#00E5FF',
    },
    {
      labelKey: 'tokens.success',
      token: '--cb-success',
      hex: '#1F9D63',
    },
    {
      labelKey: 'tokens.warning',
      token: '--cb-warning',
      hex: '#D9820B',
    },
    {
      labelKey: 'tokens.error',
      token: '--cb-error',
      hex: '#D9363E',
    },
    {
      labelKey: 'tokens.info',
      token: '--cb-info',
      hex: '#2B7BB9',
    },
  ];

  const typeRows = [
    { name: 'display-md', spec: '36 / 46 · 700', cls: 'cb-display-md', sampleKey: 'typeSamples.displayMd' },
    { name: 'heading-lg', spec: '24 / 32 · 700', cls: 'cb-heading-lg', sampleKey: 'typeSamples.headingLg' },
    { name: 'heading-md', spec: '20 / 28 · 600', cls: 'cb-heading-md', sampleKey: 'typeSamples.headingMd' },
    { name: 'heading-sm', spec: '16 / 24 · 600', cls: 'cb-heading-sm', sampleKey: 'typeSamples.headingSm' },
    { name: 'body-md', spec: '16 / 24 · 400', cls: 'cb-body-md', sampleKey: 'typeSamples.bodyMd' },
    { name: 'body-sm', spec: '14 / 20 · 400', cls: 'cb-body-sm', sampleKey: 'typeSamples.bodySm' },
    { name: 'button-md', spec: '15 / 15 · 600', cls: 'cb-button-md', sampleKey: 'typeSamples.buttonMd' },
    { name: 'label-md', spec: '12 / 16 · 500', cls: 'cb-label-md', sampleKey: 'typeSamples.labelMd' },
    { name: 'caption', spec: '11 / 16 · 400', cls: 'cb-caption text-[var(--cb-text-muted)]', sampleKey: 'typeSamples.caption' },
  ];

  return (
    <div className="min-h-screen bg-[var(--cb-canvas)] text-[var(--cb-text-primary)] flex flex-col">
      {/* Zone 1 / 2 / 3 Top Bar */}
      <header className="sticky top-0 z-20 h-16 border-b border-[var(--cb-border)] bg-[var(--cb-nav)]">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#top" className="cb-focus-ring rounded-[8px] shrink-0">
            <BrandLogo />
          </a>

          <nav aria-label="Stage 1 sections" className="hidden md:flex items-center gap-6">
            <a
              href="#tokens"
              className="cb-body-sm whitespace-nowrap font-medium text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] transition-colors"
            >
              {t('nav.tokens')}
            </a>
            <a
              href="#buttons-inputs"
              className="cb-body-sm whitespace-nowrap font-medium text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] transition-colors"
            >
              {t('nav.buttonsInputs')}
            </a>
            <a
              href="#cards-badges"
              className="cb-body-sm whitespace-nowrap font-medium text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] transition-colors"
            >
              {t('nav.cardsBadges')}
            </a>
            <a
              href="#modals"
              className="cb-body-sm whitespace-nowrap font-medium text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] transition-colors"
            >
              {t('nav.modals')}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenLanding && (
              <Button variant="ghost" size="md" onClick={onOpenLanding}>
                {t('controls.back')}
              </Button>
            )}
            {onOpen3dViewport && (
              <Button
                variant="outline"
                size="md"
                onClick={onOpen3dViewport}
                startIcon={<Box size={16} aria-hidden="true" />}
              >
                {t('app.open3dEngine')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 mx-auto w-full max-w-[1280px] px-4 sm:px-6 py-8 flex flex-col gap-10">
        {/* Stage 1 Intro + Live Theme & RTL/LTR Switcher */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--cb-border)] pb-6">
          <div className="flex flex-col gap-2 text-start max-w-[680px]">
            <div className="flex items-center gap-2">
              <Badge variant="cyan">{t('app.stageTag')}</Badge>
              <Badge variant="neutral">
                <span dir="ltr" className="font-mono">
                  {dir.toUpperCase()}
                </span>
              </Badge>
            </div>
            <h1 className="cb-display-md text-[var(--cb-text-primary)]">{t('app.stageTitle')}</h1>
            <p className="cb-body-md text-[var(--cb-text-secondary)]">{t('app.stageSubtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {/* Theme Switcher */}
            <div
              className="inline-flex items-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-1"
              role="group"
              aria-label={t('controls.themeLabel')}
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                className={`cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 cb-body-sm font-medium transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)]'
                    : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)]'
                }`}
              >
                <Sun size={15} aria-hidden="true" />
                <span>{t('controls.themeLight')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 cb-body-sm font-medium transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)]'
                    : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)]'
                }`}
              >
                <Moon size={15} aria-hidden="true" />
                <span>{t('controls.themeDark')}</span>
              </button>
            </div>

            {/* Language / Direction Switcher */}
            <div
              className="inline-flex items-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-1"
              role="group"
              aria-label={t('controls.languageLabel')}
            >
              <button
                type="button"
                onClick={() => setLocale('ar')}
                aria-pressed={locale === 'ar'}
                className={`cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 cb-body-sm font-medium transition-colors cursor-pointer ${
                  locale === 'ar'
                    ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)]'
                    : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)]'
                }`}
              >
                <Globe size={15} aria-hidden="true" />
                <span>{t('controls.langAr')}</span>
              </button>
              <button
                type="button"
                onClick={() => setLocale('en')}
                aria-pressed={locale === 'en'}
                className={`cb-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 cb-body-sm font-medium transition-colors cursor-pointer ${
                  locale === 'en'
                    ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)]'
                    : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)]'
                }`}
              >
                <span>{t('controls.langEn')}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Section 1: Color Tokens & Typography */}
        <section id="tokens" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-6">
            <CardHeader
              title={t('sections.colorsTitle')}
              subtitle={t('sections.colorsDesc')}
            />
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {swatches.map((swatch) => (
                  <div
                    key={swatch.token}
                    className="flex flex-col gap-2 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] p-2.5 text-start"
                  >
                    <div
                      className="h-10 w-full rounded-[6px] border border-[var(--cb-border)]"
                      style={{ backgroundColor: `var(${swatch.token})` }}
                    />
                    <div className="min-w-0">
                      <div className="cb-label-md font-semibold text-[var(--cb-text-primary)] truncate">
                        {t(swatch.labelKey)}
                      </div>
                      <div
                        dir="ltr"
                        className="cb-caption font-mono text-[var(--cb-text-muted)] tabular-nums truncate text-start"
                      >
                        {swatch.hex}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader
              title={t('sections.typographyTitle')}
              subtitle={t('sections.typographyDesc')}
            />
            <CardContent>
              <div className="divide-y divide-[var(--cb-border)]">
                {typeRows.map((row) => (
                  <div
                    key={row.name}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
                  >
                    <div className="min-w-0 text-start">
                      <div className={row.cls}>{t(row.sampleKey)}</div>
                    </div>
                    <div
                      dir="ltr"
                      className="cb-caption font-mono text-[var(--cb-text-muted)] whitespace-nowrap shrink-0 tabular-nums"
                    >
                      {row.name} · {row.spec}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Section 2: Buttons & Inputs */}
        <section id="buttons-inputs" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-6">
            <CardHeader
              title={t('sections.buttonsTitle')}
              subtitle={t('sections.buttonsDesc')}
            />
            <CardContent className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  startIcon={
                    <DirectionalIcon icon={Play} size={16} mirrorInRtl={false} />
                  }
                  onClick={() => setPlayToast((prev) => !prev)}
                >
                  {t('preview.play')}
                </Button>
                <Button variant="primary">{t('preview.signUp')}</Button>
                <Button variant="secondary">{t('preview.logIn')}</Button>
                <Button
                  variant="outline"
                  startIcon={<UserPlus size={16} aria-hidden="true" />}
                >
                  {t('preview.addFriend')}
                </Button>
                <Button
                  variant="ghost"
                  startIcon={<Settings size={16} aria-hidden="true" />}
                >
                  {t('preview.accountSettings')}
                </Button>
              </div>

              {playToast && (
                <div className="rounded-[8px] border border-[var(--cb-success)]/30 bg-[var(--cb-success-soft)] px-3.5 py-2.5 cb-body-sm text-[var(--cb-success)] text-start">
                  {t('preview.sampleCardTitle')} — {t('preview.play')}
                </div>
              )}

              {/* Debounce + Disabled Reason Interactive Row */}
              <div className="flex flex-col gap-4 border-t border-[var(--cb-border)] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    variant="primary"
                    debounceMs={900}
                    onClick={() => setDebounceCount((c) => c + 1)}
                  >
                    {t('preview.debounceBtn')}
                  </Button>
                  <span className="cb-body-sm text-[var(--cb-text-secondary)] tabular-nums">
                    {t('preview.debounceCount')}: <strong className="text-[var(--cb-text-primary)]">{debounceCount}</strong>
                  </span>
                </div>

                <div className="flex flex-col items-start gap-1.5">
                  <Button
                    variant="secondary"
                    disabled
                    disabledReason={t('preview.disabledHint')}
                    startIcon={<Lock size={15} aria-hidden="true" />}
                  >
                    {t('preview.disabledButton')}
                  </Button>
                  <p className="cb-caption text-[var(--cb-text-muted)] text-start">
                    {t('preview.disabledHint')}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader
              title={t('sections.inputsTitle')}
              subtitle={t('sections.inputsDesc')}
            />
            <CardContent className="flex flex-col gap-5">
              <Input
                label={t('preview.usernameLabel')}
                placeholder={t('preview.usernamePlaceholder')}
                helperText={usernameError ? undefined : t('preview.usernameHelper')}
                errorText={usernameError}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />

              <Input
                type="search"
                label={t('preview.searchLabel')}
                placeholder={t('preview.searchPlaceholder')}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                errorText={searchBlocked ? t('preview.searchBlockedMsg') : undefined}
                startIcon={<Search size={17} aria-hidden="true" />}
                endAction={
                  searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label={t('preview.searchClear')}
                      className="cb-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--cb-text-muted)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)] cursor-pointer"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  ) : null
                }
              />
            </CardContent>
          </Card>
        </section>

        {/* Section 3: Cards, Badges & Directionality */}
        <section id="cards-badges" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5">
            <ExperienceCardPreview
              title={t('preview.sampleCardTitle')}
              author={t('preview.sampleCardAuthor')}
              likesText={t('preview.sampleCardLikes')}
              playersText={t('preview.sampleCardPlayers')}
              ageRating={t('preview.sampleCardAge')}
              description={t('preview.sampleCardDesc')}
              action={
                <Button
                  variant="primary"
                  size="md"
                  startIcon={<DirectionalIcon icon={Play} size={15} mirrorInRtl={false} />}
                  onClick={() => setModalOpen(true)}
                >
                  {t('preview.play')}
                </Button>
              }
            />
          </div>

          <div className="lg:col-span-7 flex flex-col gap-6">
            <Card>
              <CardHeader
                title={t('preview.badgesTitle')}
                subtitle={t('sections.cardsDesc')}
              />
              <CardContent className="flex flex-wrap items-center gap-2.5">
                <Badge
                  variant="success"
                  icon={<CheckCircle2 size={13} aria-hidden="true" />}
                >
                  {t('preview.badgeActive')}
                </Badge>
                <Badge
                  variant="warning"
                  icon={<AlertTriangle size={13} aria-hidden="true" />}
                >
                  {t('preview.badgeWarning')}
                </Badge>
                <Badge
                  variant="error"
                  icon={<ShieldAlert size={13} aria-hidden="true" />}
                >
                  {t('preview.badgeError')}
                </Badge>
                <Badge variant="info" icon={<Cpu size={13} aria-hidden="true" />}>
                  {t('preview.badgeInfo')}
                </Badge>
                <Badge variant="cyan" icon={<Sparkles size={13} aria-hidden="true" />}>
                  {t('preview.badgePlus')}
                </Badge>
                <Badge variant="age">{t('preview.sampleCardAge')}</Badge>
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title={t('preview.directionCardTitle')}
                subtitle={t('preview.directionCardDesc')}
              />
              <CardContent className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <BrandLogo size="sm" />
                  <span className="h-6 w-px bg-[var(--cb-border)]" aria-hidden="true" />
                  <div className="flex items-center gap-2 text-[var(--cb-text-primary)]">
                    <DirectionalIcon icon={ArrowRight} size={20} mirrorInRtl />
                    <DirectionalIcon icon={ChevronRight} size={20} mirrorInRtl />
                    <DirectionalIcon
                      icon={Play}
                      size={18}
                      mirrorInRtl={false}
                      className="text-[var(--cb-accent-coral)]"
                    />
                  </div>
                </div>
                <Badge variant="neutral" icon={<Info size={13} aria-hidden="true" />}>
                  <span dir="ltr" className="font-mono">
                    {locale.toUpperCase()} · {dir.toUpperCase()}
                  </span>
                </Badge>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Section 4: Modal Confirmation */}
        <section id="modals">
          <Card>
            <CardHeader
              title={t('sections.modalsTitle')}
              subtitle={t('sections.modalsDesc')}
              action={
                <Button variant="outline" onClick={() => setModalOpen(true)}>
                  {t('preview.openModalBtn')}
                </Button>
              }
            />
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <p className="cb-body-sm text-[var(--cb-text-secondary)] text-start">
                {t('preview.modalBody')}
              </p>
              {modalConfirmed && (
                <Badge
                  variant="success"
                  icon={<CheckCircle2 size={13} aria-hidden="true" />}
                >
                  {t('preview.modalConfirmedMsg')}
                </Badge>
              )}
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-[var(--cb-border)] bg-[var(--cb-nav)] py-5">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 text-start">
          <p className="cb-caption text-[var(--cb-text-muted)]">{t('app.copyright')}</p>
        </div>
      </footer>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t('preview.modalTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              {t('controls.cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalConfirmed(true);
                setModalOpen(false);
              }}
            >
              {t('preview.modalAction')}
            </Button>
          </>
        }
      >
        <p>{t('preview.modalBody')}</p>
      </Modal>
    </div>
  );
}
