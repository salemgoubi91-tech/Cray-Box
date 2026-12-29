import React, { useMemo, useState } from 'react';
import { GameSceneThumbnail } from '../components/landing/GameSceneThumbnail';
import { Badge, Button, Card } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import {
  CountryFilter,
  DeviceFilter,
  ExperienceCategory,
  formatCompactCount,
  isSearchQueryUnsafe,
  matchesSearchText,
  SEARCH_COMMUNITIES,
  SEARCH_MARKET_ITEMS,
  SEARCH_PLAYERS,
  usePlatformCatalogStore,
} from '../state/platformCatalogStore';

interface DiscoveryPageProps {
  searchQuery: string;
  onSelectExperience: (experienceId: string) => void;
}

const CATEGORY_OPTIONS: ('all' | ExperienceCategory)[] = [
  'all',
  'action',
  'adventure',
  'survival',
  'building',
  'puzzle',
  'party',
  'racing',
  'rpg',
  'music',
];

const DEVICE_OPTIONS: DeviceFilter[] = ['all', 'browser', 'mobile', 'desktop'];
const COUNTRY_OPTIONS: CountryFilter[] = ['all', 'SA', 'AE', 'EG', 'GLOBAL'];

export function DiscoveryPage({
  searchQuery,
  onSelectExperience,
}: DiscoveryPageProps) {
  const { locale, t } = useI18n();
  const experiences = usePlatformCatalogStore((s) => s.experiences);

  const [category, setCategory] = useState<'all' | ExperienceCategory>('all');
  const [device, setDevice] = useState<DeviceFilter>('all');
  const [country, setCountry] = useState<CountryFilter>('all');

  const trimmedQuery = searchQuery.trim();
  const queryBlocked = isSearchQueryUnsafe(trimmedQuery);

  const filteredExperiences = useMemo(() => {
    if (queryBlocked) return [];
    return experiences.filter((game) => {
      if (category !== 'all' && game.category !== category) return false;
      if (device !== 'all' && !game.devices.includes(device)) return false;
      if (country !== 'all' && game.country !== country) return false;
      if (trimmedQuery) {
        const haystack = `${game.titleAr} ${game.titleEn} ${game.creatorAr} ${game.creatorEn} ${game.descriptionAr} ${game.descriptionEn}`;
        if (!matchesSearchText(haystack, trimmedQuery)) return false;
      }
      return true;
    });
  }, [experiences, category, device, country, trimmedQuery, queryBlocked]);

  const matchedPlayers = useMemo(() => {
    if (!trimmedQuery || queryBlocked) return [];
    return SEARCH_PLAYERS.filter((p) =>
      matchesSearchText(`${p.username} ${p.displayNameAr} ${p.displayNameEn}`, trimmedQuery),
    );
  }, [trimmedQuery, queryBlocked]);

  const matchedCommunities = useMemo(() => {
    if (!trimmedQuery || queryBlocked) return [];
    return SEARCH_COMMUNITIES.filter((c) =>
      matchesSearchText(`${c.nameAr} ${c.nameEn}`, trimmedQuery),
    );
  }, [trimmedQuery, queryBlocked]);

  const matchedMarket = useMemo(() => {
    if (!trimmedQuery || queryBlocked) return [];
    return SEARCH_MARKET_ITEMS.filter((m) =>
      matchesSearchText(`${m.nameAr} ${m.nameEn} ${m.categoryAr} ${m.categoryEn}`, trimmedQuery),
    );
  }, [trimmedQuery, queryBlocked]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="text-start">
        <h1 className="cb-heading-lg text-[var(--cb-text-primary)]">{t('discovery.title')}</h1>
        <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
          {t('discovery.subtitle')}
        </p>
      </div>

      {/* Category + Device + Country Filter Controls */}
      <Card className="p-4 flex flex-col gap-4">
        {/* Categories */}
        <div className="flex flex-col gap-2 text-start">
          <span className="cb-label-md text-[var(--cb-text-muted)]">
            {t('discovery.categoryLabel')}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_OPTIONS.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`cb-focus-ring min-h-[38px] rounded-[8px] border px-3 cb-body-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--cb-accent-cyan)] bg-[var(--cb-accent-cyan)]/10 text-[var(--cb-text-primary)]'
                      : 'border-[var(--cb-border)] bg-[var(--cb-canvas)] text-[var(--cb-text-secondary)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-text-primary)]'
                  }`}
                >
                  {t(`discovery.categories.${cat}`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Device & Country Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[var(--cb-border)] pt-3">
          <div className="flex flex-col gap-1.5 text-start">
            <label
              htmlFor="cb-filter-device"
              className="cb-label-md text-[var(--cb-text-muted)]"
            >
              {t('discovery.deviceLabel')}
            </label>
            <select
              id="cb-filter-device"
              value={device}
              onChange={(e) => setDevice(e.target.value as DeviceFilter)}
              className="cb-body-md min-h-[44px] rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 text-[var(--cb-text-primary)] focus:outline-none focus:border-[var(--cb-focus-ring)]"
            >
              {DEVICE_OPTIONS.map((dev) => (
                <option key={dev} value={dev}>
                  {t(`discovery.devices.${dev}`)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5 text-start">
            <label
              htmlFor="cb-filter-country"
              className="cb-label-md text-[var(--cb-text-muted)]"
            >
              {t('discovery.countryLabel')}
            </label>
            <select
              id="cb-filter-country"
              value={country}
              onChange={(e) => setCountry(e.target.value as CountryFilter)}
              className="cb-body-md min-h-[44px] rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 text-[var(--cb-text-primary)] focus:outline-none focus:border-[var(--cb-focus-ring)]"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {t(`discovery.countries.${c}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Experience Results Grid */}
      {queryBlocked ? (
        <Card className="p-6 text-start border-[var(--cb-error)]/40">
          <p className="cb-body-md text-[var(--cb-error)]">{t('shell.searchBlocked')}</p>
        </Card>
      ) : filteredExperiences.length === 0 ? (
        <Card className="p-6 flex flex-wrap items-center justify-between gap-4 text-start">
          <p className="cb-body-md text-[var(--cb-text-secondary)]">
            {t('discovery.emptyResults')}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setCategory('all');
              setDevice('all');
              setCountry('all');
            }}
          >
            {t('discovery.resetFilters')}
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredExperiences.map((game) => {
            const title = locale === 'ar' ? game.titleAr : game.titleEn;
            const likesText =
              locale === 'ar'
                ? `${game.approvalPercent}% إعجاب`
                : `${game.approvalPercent}% rating`;
            const playersText =
              locale === 'ar'
                ? `${formatCompactCount(game.activePlayers, 'ar')} لاعب`
                : `${formatCompactCount(game.activePlayers, 'en')} playing`;

            return (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectExperience(game.id)}
                className="cb-focus-ring rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] overflow-hidden text-start hover:border-[var(--cb-text-muted)]/60 transition-colors cursor-pointer"
              >
                <div className="relative aspect-video w-full overflow-hidden border-b border-[var(--cb-border)]">
                  <GameSceneThumbnail variant={game.sceneVariant} title={title} />
                  <div className="absolute top-2.5 start-2.5">
                    <Badge variant="age">{game.ageRating}</Badge>
                  </div>
                </div>
                <div className="p-3.5 flex flex-col gap-1">
                  <h3 className="cb-heading-sm text-[var(--cb-text-primary)] truncate">
                    {title}
                  </h3>
                  <p className="cb-label-md text-[var(--cb-text-secondary)] tabular-nums truncate">
                    {likesText} · {playersText}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Cross-Entity Search Results (Players, Communities, Marketplace) when query active */}
      {trimmedQuery && !queryBlocked && (matchedPlayers.length > 0 || matchedCommunities.length > 0 || matchedMarket.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {matchedPlayers.length > 0 && (
            <Card className="p-4 text-start">
              <h3 className="cb-heading-sm text-[var(--cb-text-primary)] mb-2.5">
                {t('shell.searchPlayers')}
              </h3>
              <div className="flex flex-col gap-2">
                {matchedPlayers.map((p) => (
                  <div key={p.id} className="flex items-center justify-between cb-body-sm">
                    <span>{locale === 'ar' ? p.displayNameAr : p.displayNameEn}</span>
                    <span dir="ltr" className="text-[var(--cb-text-muted)]">
                      @{p.username}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {matchedCommunities.length > 0 && (
            <Card className="p-4 text-start">
              <h3 className="cb-heading-sm text-[var(--cb-text-primary)] mb-2.5">
                {t('shell.searchCommunities')}
              </h3>
              <div className="flex flex-col gap-2">
                {matchedCommunities.map((c) => (
                  <div key={c.id} className="flex items-center justify-between cb-body-sm">
                    <span>{locale === 'ar' ? c.nameAr : c.nameEn}</span>
                    <span className="text-[var(--cb-text-muted)] tabular-nums">
                      {c.membersCount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {matchedMarket.length > 0 && (
            <Card className="p-4 text-start">
              <h3 className="cb-heading-sm text-[var(--cb-text-primary)] mb-2.5">
                {t('shell.searchMarket')}
              </h3>
              <div className="flex flex-col gap-2">
                {matchedMarket.map((m) => (
                  <div key={m.id} className="flex items-center justify-between cb-body-sm">
                    <span>{locale === 'ar' ? m.nameAr : m.nameEn}</span>
                    <span className="text-[var(--cb-text-muted)] tabular-nums">
                      {m.priceCoins} Coins
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
