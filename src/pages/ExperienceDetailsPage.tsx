import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Info,
  Lock,
  MonitorPlay,
  Play,
  Server,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { GameSceneThumbnail } from '../components/landing/GameSceneThumbnail';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DirectionalIcon,
  Input,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import {
  ExperienceRecord,
  formatCompactCount,
  usePlatformCatalogStore,
} from '../state/platformCatalogStore';

type DetailTab = 'about' | 'store' | 'badges' | 'servers';

interface ExperienceDetailsPageProps {
  experience: ExperienceRecord;
  onBack: () => void;
  onPlay: () => void;
}

export function ExperienceDetailsPage({
  experience,
  onBack,
  onPlay,
}: ExperienceDetailsPageProps) {
  const { locale, t } = useI18n();
  const coins = usePlatformCatalogStore((s) => s.coins);
  const hasPlus = usePlatformCatalogStore((s) => s.hasPlus);
  const ownedItemIds = usePlatformCatalogStore((s) => s.ownedItemIds);
  const privateServersMap = usePlatformCatalogStore((s) => s.privateServersByExp);
  const purchaseStoreItem = usePlatformCatalogStore((s) => s.purchaseStoreItem);
  const createPrivateServer = usePlatformCatalogStore((s) => s.createPrivateServer);

  const [activeTab, setActiveTab] = useState<DetailTab>('about');
  const [slideIndex, setSlideIndex] = useState(0);
  const [showBrowserNote, setShowBrowserNote] = useState(false);

  // Private server builder state
  const [serverName, setServerName] = useState('');
  const [serverCapacity, setServerCapacity] = useState(Math.min(50, experience.maxPlayers));
  const [serverLocked, setServerLocked] = useState(true);
  const [serverNotice, setServerNotice] = useState<string | null>(null);

  const slides = experience.gallerySlides;
  const activeSlide = slides[slideIndex % slides.length] ?? experience.sceneVariant;
  const title = locale === 'ar' ? experience.titleAr : experience.titleEn;
  const creator = locale === 'ar' ? experience.creatorAr : experience.creatorEn;
  const description = locale === 'ar' ? experience.descriptionAr : experience.descriptionEn;
  const privateServers = privateServersMap[experience.id] ?? [];

  const handlePrevSlide = () => {
    setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNextSlide = () => {
    setSlideIndex((prev) => (prev + 1) % slides.length);
  };

  const handleCreatePrivateServer = (event: React.FormEvent) => {
    event.preventDefault();
    const ok = createPrivateServer(experience.id, serverName, serverCapacity, serverLocked);
    if (ok) {
      setServerName('');
      setServerNotice(null);
    } else {
      setServerNotice(t('wallet.currentBalance'));
    }
  };

  const tabs: { id: DetailTab; label: string; icon: React.ReactNode }[] = [
    { id: 'about', label: t('experience.tabAbout'), icon: <Info size={15} aria-hidden="true" /> },
    {
      id: 'store',
      label: t('experience.tabStore'),
      icon: <ShoppingBag size={15} aria-hidden="true" />,
    },
    { id: 'badges', label: t('experience.tabBadges'), icon: <Award size={15} aria-hidden="true" /> },
    {
      id: 'servers',
      label: t('experience.tabServers'),
      icon: <Server size={15} aria-hidden="true" />,
    },
  ];

  const serverCreateCost = hasPlus ? 0 : 100;

  return (
    <div className="flex flex-col gap-6">
      {/* Back navigation */}
      <div className="flex items-center justify-start">
        <Button
          variant="ghost"
          onClick={onBack}
          startIcon={<DirectionalIcon icon={ArrowLeft} size={16} mirrorInRtl />}
        >
          {t('experience.backToList')}
        </Button>
      </div>

      {/* Hero Split: 16:9 Media Gallery + Title/Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 16:9 Gallery */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="relative aspect-video w-full overflow-hidden rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)]">
            <GameSceneThumbnail variant={activeSlide} title={title} />

            <div className="absolute top-3 start-3">
              <Badge variant="age">{experience.ageRating}</Badge>
            </div>

            {slides.length > 1 && (
              <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 flex items-center justify-between pointer-events-none">
                <button
                  type="button"
                  onClick={handlePrevSlide}
                  aria-label="Previous slide"
                  className="cb-focus-ring pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)]/90 text-[var(--cb-text-primary)] hover:bg-[var(--cb-surface)] cursor-pointer"
                >
                  <DirectionalIcon icon={ChevronLeft} size={18} mirrorInRtl />
                </button>
                <button
                  type="button"
                  onClick={handleNextSlide}
                  aria-label="Next slide"
                  className="cb-focus-ring pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)]/90 text-[var(--cb-text-primary)] hover:bg-[var(--cb-surface)] cursor-pointer"
                >
                  <DirectionalIcon icon={ChevronRight} size={18} mirrorInRtl />
                </button>
              </div>
            )}
          </div>

          {/* Thumbnail selector strip */}
          {slides.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {slides.map((variant, idx) => {
                const selected = idx === slideIndex;
                return (
                  <button
                    key={`${variant}-${idx}`}
                    type="button"
                    onClick={() => setSlideIndex(idx)}
                    className={`cb-focus-ring aspect-video overflow-hidden rounded-[8px] border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--cb-accent-cyan)] ring-2 ring-[var(--cb-accent-cyan)]/30'
                        : 'border-[var(--cb-border)] opacity-80 hover:opacity-100'
                    }`}
                  >
                    <GameSceneThumbnail variant={variant} title={`${title} ${idx + 1}`} />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Title, Creator, Primary Play & Browser Play */}
        <Card className="lg:col-span-5 p-5 flex flex-col gap-5 text-start">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="cb-label-md text-[var(--cb-text-muted)]">
                {t(`discovery.categories.${experience.category}`)}
              </span>
              <span className="cb-label-md text-[var(--cb-text-secondary)] tabular-nums">
                {experience.approvalPercent}% ·{' '}
                {formatCompactCount(experience.activePlayers, locale)}
              </span>
            </div>
            <h1 className="cb-heading-lg text-[var(--cb-text-primary)] mt-1">{title}</h1>
            <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-0.5">{creator}</p>
          </div>

          <div className="flex flex-col gap-2.5">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={onPlay}
              startIcon={<DirectionalIcon icon={Play} size={17} mirrorInRtl={false} />}
            >
              {t('experience.playNow')}
            </Button>

            <Button
              variant="outline"
              size="md"
              fullWidth
              onClick={() => {
                setShowBrowserNote(true);
                onPlay();
              }}
              startIcon={<MonitorPlay size={16} aria-hidden="true" />}
            >
              {t('experience.playInBrowser')}
            </Button>

            <button
              type="button"
              onClick={() => setShowBrowserNote((prev) => !prev)}
              className="cb-focus-ring inline-flex items-center gap-1.5 cb-caption text-[var(--cb-link)] hover:underline cursor-pointer self-start"
            >
              <Info size={13} aria-hidden="true" />
              <span>WebAssembly</span>
            </button>

            {showBrowserNote && (
              <p className="rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-subtle)]/70 p-3 cb-caption text-[var(--cb-text-secondary)]">
                {t('experience.browserNote')}
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* 4 Tabs Navigation */}
      <div
        role="tablist"
        className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[var(--cb-border)] bg-[var(--cb-surface)] p-1.5"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`cb-focus-ring inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-[8px] px-4 cb-body-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--cb-subtle)] text-[var(--cb-text-primary)] border border-[var(--cb-border)]'
                  : 'text-[var(--cb-text-secondary)] hover:text-[var(--cb-text-primary)] border border-transparent'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: About */}
      {activeTab === 'about' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7">
            <CardHeader title={t('experience.tabAbout')} />
            <CardContent className="flex flex-col gap-5 text-start">
              <p className="cb-body-md text-[var(--cb-text-secondary)]">{description}</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-[var(--cb-border)] pt-4">
                {[
                  {
                    label: t('experience.activePlayersStat'),
                    value: experience.activePlayers.toLocaleString(),
                  },
                  {
                    label: t('experience.visitsStat'),
                    value: formatCompactCount(experience.totalVisits, locale),
                  },
                  {
                    label: t('experience.approvalStat'),
                    value: `${experience.approvalPercent}%`,
                  },
                  {
                    label: t('experience.maxPlayersStat'),
                    value: String(experience.maxPlayers),
                  },
                  {
                    label: t('experience.ageStat'),
                    value: experience.ageRating,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] p-3"
                  >
                    <div className="cb-caption text-[var(--cb-text-muted)]">{stat.label}</div>
                    <div className="cb-heading-md text-[var(--cb-text-primary)] tabular-nums mt-0.5">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader title={t('experience.upcomingEvents')} />
            <CardContent className="flex flex-col gap-3 text-start">
              {experience.events.length === 0 ? (
                <p className="cb-body-sm text-[var(--cb-text-muted)]">—</p>
              ) : (
                experience.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start gap-3 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] p-3"
                  >
                    <Calendar
                      size={17}
                      className="mt-0.5 text-[var(--cb-link)] shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="cb-heading-sm text-[var(--cb-text-primary)]">
                        {locale === 'ar' ? ev.titleAr : ev.titleEn}
                      </div>
                      <div className="cb-caption text-[var(--cb-text-secondary)] mt-0.5">
                        {locale === 'ar' ? ev.startsAtAr : ev.startsAtEn}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Store */}
      {activeTab === 'store' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {experience.storeItems.length === 0 ? (
            <Card className="p-5 text-start md:col-span-2 lg:col-span-3">
              <p className="cb-body-sm text-[var(--cb-text-muted)]">—</p>
            </Card>
          ) : (
            experience.storeItems.map((item) => {
              const owned = ownedItemIds.includes(item.id);
              const finalPrice = hasPlus
                ? Math.round(item.priceCoins * 0.9)
                : item.priceCoins;
              const canAfford = coins >= finalPrice;

              return (
                <Card key={item.id} className="p-4 flex flex-col justify-between gap-4 text-start">
                  <div>
                    <h3 className="cb-heading-sm text-[var(--cb-text-primary)]">
                      {locale === 'ar' ? item.nameAr : item.nameEn}
                    </h3>
                    <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
                      {locale === 'ar' ? item.descAr : item.descEn}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[var(--cb-border)] pt-3">
                    <div className="flex flex-col">
                      <span className="cb-heading-sm inline-flex items-center gap-1.5 text-[var(--cb-text-primary)] tabular-nums">
                        <Coins size={15} className="text-[var(--cb-warning)]" aria-hidden="true" />
                        <span>{finalPrice}</span>
                      </span>
                      {hasPlus && (
                        <span className="cb-caption text-[var(--cb-link)]">
                          {t('experience.plusDiscountApplied')}
                        </span>
                      )}
                    </div>

                    {owned ? (
                      <Badge
                        variant="success"
                        icon={<CheckCircle2 size={13} aria-hidden="true" />}
                      >
                        {t('experience.storePurchased')}
                      </Badge>
                    ) : (
                      <Button
                        variant="primary"
                        disabled={!canAfford}
                        disabledReason={!canAfford ? t('wallet.currentBalance') : undefined}
                        onClick={() => purchaseStoreItem(item.id, item.priceCoins)}
                      >
                        {t('experience.storeBuy')}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Tab 3: Badges */}
      {activeTab === 'badges' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {experience.badges.length === 0 ? (
            <Card className="p-5 text-start md:col-span-2">
              <p className="cb-body-sm text-[var(--cb-text-muted)]">—</p>
            </Card>
          ) : (
            experience.badges.map((badge) => (
              <Card key={badge.id} className="p-4 flex items-center justify-between gap-4 text-start">
                <div className="flex items-start gap-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] text-[var(--cb-link)] shrink-0">
                    <Award size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="cb-heading-sm text-[var(--cb-text-primary)]">
                      {locale === 'ar' ? badge.nameAr : badge.nameEn}
                    </h3>
                    <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-0.5">
                      {locale === 'ar' ? badge.descAr : badge.descEn}
                    </p>
                  </div>
                </div>
                <div className="text-end shrink-0">
                  <div className="cb-heading-sm text-[var(--cb-text-primary)] tabular-nums">
                    {badge.rarityPercent}%
                  </div>
                  <div className="cb-caption text-[var(--cb-text-muted)]">
                    {t('experience.badgeEarners')}
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Tab 4: Servers (Public + Private up to 50 players) */}
      {activeTab === 'servers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7">
            <CardHeader title={t('experience.publicServers')} />
            <CardContent className="flex flex-col gap-3">
              {privateServers.map((srv) => (
                <div
                  key={srv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--cb-accent-cyan)]/40 bg-[var(--cb-accent-cyan)]/5 p-3.5"
                >
                  <div className="text-start">
                    <div className="flex items-center gap-2">
                      <span className="cb-heading-sm text-[var(--cb-text-primary)]">
                        {srv.name}
                      </span>
                      <Badge variant="cyan">{t('preview.sampleCardPrivate')}</Badge>
                      {srv.lockedToFriends && <Lock size={13} aria-hidden="true" />}
                    </div>
                    <div className="cb-caption text-[var(--cb-text-secondary)] tabular-nums mt-0.5">
                      {srv.playerCount} / {srv.capacity} {t('experience.playersUnit')}
                    </div>
                  </div>
                  <Button variant="primary" onClick={onPlay}>
                    {t('experience.joinServer')}
                  </Button>
                </div>
              ))}

              {experience.publicServers.map((srv) => (
                <div
                  key={srv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] p-3.5"
                >
                  <div className="text-start">
                    <div className="cb-heading-sm text-[var(--cb-text-primary)]">{srv.name}</div>
                    <div className="cb-caption text-[var(--cb-text-secondary)] tabular-nums mt-0.5 inline-flex items-center gap-1">
                      <Users size={13} aria-hidden="true" />
                      <span>
                        {srv.playerCount} / {srv.capacity} {t('experience.playersUnit')}
                      </span>
                    </div>
                  </div>
                  <Button variant="outline" onClick={onPlay}>
                    {t('experience.joinServer')}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader
              title={t('experience.createPrivateServer')}
              subtitle={
                hasPlus ? t('experience.serverFreePlus') : t('experience.serverCostCoins')
              }
            />
            <CardContent>
              <form
                onSubmit={handleCreatePrivateServer}
                className="flex flex-col gap-4 text-start"
              >
                <Input
                  label={t('experience.privateServers')}
                  placeholder={t('experience.serverNamePlaceholder')}
                  value={serverName}
                  onChange={(e) => setServerName(e.target.value)}
                />

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="cb-server-cap"
                      className="cb-body-sm font-medium text-[var(--cb-text-primary)]"
                    >
                      {t('experience.serverCapacityLabel')}
                    </label>
                    <span className="cb-body-sm font-semibold tabular-nums text-[var(--cb-link)]">
                      {serverCapacity}
                    </span>
                  </div>
                  <input
                    id="cb-server-cap"
                    type="range"
                    min={2}
                    max={50}
                    value={serverCapacity}
                    onChange={(e) => setServerCapacity(Number(e.target.value))}
                    className="w-full accent-[var(--cb-accent-coral)] cursor-pointer"
                  />
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={serverLocked}
                    onChange={(e) => setServerLocked(e.target.checked)}
                    className="h-4 w-4 accent-[var(--cb-accent-coral)] rounded shrink-0"
                  />
                  <span className="cb-body-sm text-[var(--cb-text-secondary)]">
                    {t('experience.serverLockedLabel')}
                  </span>
                </label>

                {serverNotice && (
                  <p className="cb-caption text-[var(--cb-error)]">{serverNotice}</p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  disabled={coins < serverCreateCost}
                  disabledReason={
                    coins < serverCreateCost ? t('experience.serverCostCoins') : undefined
                  }
                >
                  {t('experience.createPrivateServer')}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
