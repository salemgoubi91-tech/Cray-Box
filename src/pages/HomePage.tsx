import React from 'react';
import { Play } from 'lucide-react';
import { GameSceneThumbnail } from '../components/landing/GameSceneThumbnail';
import { Badge, Button, Card } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import {
  ExperienceRecord,
  formatCompactCount,
  FRIENDS_PLAYING,
  usePlatformCatalogStore,
} from '../state/platformCatalogStore';

interface HomePageProps {
  onSelectExperience: (experienceId: string) => void;
  onPlayExperience: (experienceId: string) => void;
}

function ExperienceCompactCard({
  game,
  locale,
  onSelect,
}: {
  game: ExperienceRecord;
  locale: 'ar' | 'en';
  onSelect: () => void;
}) {
  const title = locale === 'ar' ? game.titleAr : game.titleEn;
  const likesText =
    locale === 'ar' ? `${game.approvalPercent}% إعجاب` : `${game.approvalPercent}% rating`;
  const playersText =
    locale === 'ar'
      ? `${formatCompactCount(game.activePlayers, 'ar')} لاعب`
      : `${formatCompactCount(game.activePlayers, 'en')} playing`;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="cb-focus-ring group rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] overflow-hidden text-start hover:border-[var(--cb-text-muted)]/60 transition-colors cursor-pointer"
    >
      <div className="relative aspect-video w-full overflow-hidden border-b border-[var(--cb-border)]">
        <GameSceneThumbnail variant={game.sceneVariant} title={title} />
        <div className="absolute top-2.5 start-2.5">
          <Badge variant="age">{game.ageRating}</Badge>
        </div>
      </div>

      <div className="p-3.5 flex flex-col gap-1">
        <h3 className="cb-heading-sm text-[var(--cb-text-primary)] truncate">{title}</h3>
        <p className="cb-label-md text-[var(--cb-text-secondary)] tabular-nums truncate">
          {likesText} · {playersText}
        </p>
      </div>
    </button>
  );
}

export function HomePage({ onSelectExperience, onPlayExperience }: HomePageProps) {
  const { locale, t } = useI18n();
  const experiences = usePlatformCatalogStore((s) => s.experiences);

  const continueGames = experiences.filter((g) => g.continuePlaying);
  const todaysPicks = experiences.filter((g) => g.todaysPick);
  const recommended = experiences.slice(0, 8);

  return (
    <div className="flex flex-col gap-8">
      {/* 1. Continue Playing (Square 1:1 cards) */}
      <section className="flex flex-col gap-3.5">
        <h2 className="cb-heading-lg text-[var(--cb-text-primary)] text-start">
          {t('home.continuePlaying')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3.5">
          {continueGames.map((game) => {
            const title = locale === 'ar' ? game.titleAr : game.titleEn;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectExperience(game.id)}
                className="cb-focus-ring flex flex-col rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] overflow-hidden text-start hover:border-[var(--cb-text-muted)]/60 transition-colors cursor-pointer"
              >
                <div className="relative aspect-square w-full overflow-hidden border-b border-[var(--cb-border)]">
                  <GameSceneThumbnail variant={game.sceneVariant} title={title} />
                  <div className="absolute top-2 start-2">
                    <Badge variant="age">{game.ageRating}</Badge>
                  </div>
                </div>
                <div className="p-2.5">
                  <div className="cb-body-sm font-semibold text-[var(--cb-text-primary)] truncate">
                    {title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Friends Playing Now */}
      <section className="flex flex-col gap-3.5">
        <h2 className="cb-heading-lg text-[var(--cb-text-primary)] text-start">
          {t('home.friendsPlaying')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {FRIENDS_PLAYING.map((friend) => {
            const game = experiences.find((e) => e.id === friend.experienceId);
            if (!game) return null;
            const gameTitle = locale === 'ar' ? game.titleAr : game.titleEn;
            const friendName = locale === 'ar' ? friend.displayNameAr : friend.displayNameEn;

            return (
              <Card key={friend.id} className="p-3.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectExperience(game.id)}
                  className="cb-focus-ring flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--cb-border)] bg-[var(--cb-subtle)] cb-heading-sm text-[var(--cb-link)] shrink-0">
                    {friendName.slice(0, 1)}
                  </div>
                  <div className="min-w-0">
                    <div className="cb-heading-sm text-[var(--cb-text-primary)] truncate">
                      {friendName}{' '}
                      <span dir="ltr" className="cb-caption text-[var(--cb-text-muted)]">
                        @{friend.username}
                      </span>
                    </div>
                    <div className="cb-body-sm text-[var(--cb-text-secondary)] truncate">
                      {gameTitle}
                    </div>
                  </div>
                </button>
                <Button
                  variant="outline"
                  onClick={() => onPlayExperience(game.id)}
                  startIcon={<Play size={14} aria-hidden="true" />}
                >
                  {t('home.joinFriend')}
                </Button>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3. Today's Picks (16:9 cards) */}
      <section className="flex flex-col gap-3.5">
        <h2 className="cb-heading-lg text-[var(--cb-text-primary)] text-start">
          {t('home.todaysPicks')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {todaysPicks.map((game) => (
            <ExperienceCompactCard
              key={game.id}
              game={game}
              locale={locale}
              onSelect={() => onSelectExperience(game.id)}
            />
          ))}
        </div>
      </section>

      {/* 4. Recommended for You (16:9 cards) */}
      <section className="flex flex-col gap-3.5">
        <h2 className="cb-heading-lg text-[var(--cb-text-primary)] text-start">
          {t('home.recommended')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {recommended.map((game) => (
            <ExperienceCompactCard
              key={game.id}
              game={game}
              locale={locale}
              onSelect={() => onSelectExperience(game.id)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
