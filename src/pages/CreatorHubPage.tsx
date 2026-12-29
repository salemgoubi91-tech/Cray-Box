import React, { useMemo, useState } from 'react';
import {
  Calendar,
  MonitorPlay,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
} from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { formatCompactCount } from '../state/platformCatalogStore';
import {
  CreatorAgeRating,
  CreatorExperience,
  useStage4Store,
} from '../state/stage4Store';

interface CreatorHubPageProps {
  onOpen3dViewport: () => void;
}

const AGE_OPTIONS: CreatorAgeRating[] = ['5+', '9+', '12+', '16+', '18+'];
const CATEGORY_OPTIONS: CreatorExperience['category'][] = [
  'building',
  'adventure',
  'puzzle',
  'racing',
  'party',
  'action',
  'survival',
  'rpg',
  'music',
];

export function CreatorHubPage({ onOpen3dViewport }: CreatorHubPageProps) {
  const { locale, t } = useI18n();
  const experiences = useStage4Store((s) => s.creatorExperiences);
  const createExperience = useStage4Store((s) => s.createExperience);
  const toggleExperienceStatus = useStage4Store((s) => s.toggleExperienceStatus);
  const updateExperienceAgeRating = useStage4Store((s) => s.updateExperienceAgeRating);
  const addExperienceEvent = useStage4Store((s) => s.addExperienceEvent);
  const removeExperienceEvent = useStage4Store((s) => s.removeExperienceEvent);

  // Create Experience Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<CreatorExperience['category']>('building');
  const [newAge, setNewAge] = useState<CreatorAgeRating>('9+');
  const [newCapacity, setNewCapacity] = useState(32);

  // Events & Tickets Modal
  const [eventsExpId, setEventsExpId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evSchedule, setEvSchedule] = useState('');
  const [evTicketPrice, setEvTicketPrice] = useState(0);

  const stats = useMemo(() => {
    let ccu = 0;
    let visits = 0;
    let published = 0;
    let ticketSales = 0;
    for (const exp of experiences) {
      ccu += exp.ccu;
      visits += exp.visits;
      if (exp.status === 'published') published += 1;
      for (const ev of exp.events) {
        ticketSales += ev.ticketPrice * ev.ticketsSold;
      }
    }
    return { ccu, visits, published, ticketSales };
  }, [experiences]);

  const activeEventsExp = eventsExpId
    ? experiences.find((e) => e.id === eventsExpId) ?? null
    : null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createExperience({
      title: newTitle,
      category: newCategory,
      ageRating: newAge,
      maxPlayers: newCapacity,
    });
    setNewTitle('');
    setCreateOpen(false);
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEventsExp || !evTitle.trim()) return;
    addExperienceEvent(activeEventsExp.id, {
      title: evTitle.trim(),
      schedule: evSchedule.trim() || '—',
      ticketPrice: Math.max(0, Math.floor(evTicketPrice)),
    });
    setEvTitle('');
    setEvSchedule('');
    setEvTicketPrice(0);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 text-start">
        <div>
          <h1 className="cb-heading-lg text-[var(--cb-text-primary)]">{t('creator.title')}</h1>
          <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
            {t('creator.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={onOpen3dViewport}
            startIcon={<MonitorPlay size={16} aria-hidden="true" />}
          >
            {t('creator.openStudio3d')}
          </Button>
          <Button
            variant="primary"
            onClick={() => setCreateOpen(true)}
            startIcon={<Plus size={16} aria-hidden="true" />}
          >
            {t('creator.newExperience')}
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: t('creator.statCcu'), value: stats.ccu.toLocaleString() },
          { label: t('creator.statVisits'), value: formatCompactCount(stats.visits, locale) },
          { label: t('creator.statPublished'), value: `${stats.published} / ${experiences.length}` },
          { label: t('creator.statRevenue'), value: `${stats.ticketSales.toLocaleString()} Coins` },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-4 text-start">
            <div className="cb-label-md text-[var(--cb-text-muted)]">{kpi.label}</div>
            <div className="cb-heading-lg text-[var(--cb-text-primary)] tabular-nums mt-1">
              {kpi.value}
            </div>
          </Card>
        ))}
      </div>

      {/* Experiences Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-start border-collapse">
            <thead>
              <tr className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)]/60">
                <th className="px-4 py-3 cb-label-md text-[var(--cb-text-secondary)] text-start font-semibold">
                  {t('creator.tableTitle')}
                </th>
                <th className="px-4 py-3 cb-label-md text-[var(--cb-text-secondary)] text-start font-semibold">
                  {t('creator.tableStatus')}
                </th>
                <th className="px-4 py-3 cb-label-md text-[var(--cb-text-secondary)] text-start font-semibold">
                  {t('creator.tableAge')}
                </th>
                <th className="px-4 py-3 cb-label-md text-[var(--cb-text-secondary)] text-start font-semibold">
                  {t('creator.tableCcu')}
                </th>
                <th className="px-4 py-3 cb-label-md text-[var(--cb-text-secondary)] text-start font-semibold">
                  {t('creator.tableEvents')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cb-border)]">
              {experiences.map((exp) => {
                const title = locale === 'ar' ? exp.titleAr : exp.titleEn;
                const isPublished = exp.status === 'published';

                return (
                  <tr key={exp.id} className="hover:bg-[var(--cb-subtle)]/35 transition-colors">
                    <td className="px-4 py-3.5 text-start">
                      <div className="cb-body-sm font-semibold text-[var(--cb-text-primary)]">
                        {title}
                      </div>
                      <div className="cb-caption text-[var(--cb-text-muted)]">
                        {t(`discovery.categories.${exp.category}`)} · {exp.maxPlayers}{' '}
                        {t('experience.playersUnit')}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <Badge variant={isPublished ? 'success' : 'neutral'}>
                          {isPublished
                            ? t('creator.statusPublished')
                            : t('creator.statusDraft')}
                        </Badge>
                        <Button
                          variant="ghost"
                          onClick={() => toggleExperienceStatus(exp.id)}
                        >
                          {isPublished ? t('creator.unpublish') : t('creator.publish')}
                        </Button>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <select
                        aria-label={t('creator.tableAge')}
                        value={exp.ageRating}
                        onChange={(e) =>
                          updateExperienceAgeRating(exp.id, e.target.value as CreatorAgeRating)
                        }
                        className="cb-body-sm min-h-[38px] rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-2.5 text-[var(--cb-text-primary)] focus:outline-none focus:border-[var(--cb-focus-ring)]"
                      >
                        {AGE_OPTIONS.map((rating) => (
                          <option key={rating} value={rating}>
                            {rating}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3.5 cb-body-sm font-semibold text-[var(--cb-text-primary)] tabular-nums">
                      {exp.ccu.toLocaleString()}
                    </td>

                    <td className="px-4 py-3.5">
                      <Button
                        variant="outline"
                        onClick={() => setEventsExpId(exp.id)}
                        startIcon={<Calendar size={14} aria-hidden="true" />}
                      >
                        {t('creator.manageEvents')} ({exp.events.length})
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create Experience Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('creator.createModalTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              {t('controls.cancel')}
            </Button>
            <Button type="submit" form="cb-create-exp-form" variant="primary">
              {t('creator.createSubmit')}
            </Button>
          </>
        }
      >
        <form
          id="cb-create-exp-form"
          onSubmit={handleCreateSubmit}
          className="flex flex-col gap-4 text-start"
        >
          <Input
            label={t('creator.expTitleLabel')}
            placeholder={t('creator.expTitlePlaceholder')}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cb-new-cat"
                className="cb-body-sm font-medium text-[var(--cb-text-primary)]"
              >
                {t('creator.expCategoryLabel')}
              </label>
              <select
                id="cb-new-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as CreatorExperience['category'])}
                className="cb-body-md min-h-[44px] rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 text-[var(--cb-text-primary)] focus:outline-none focus:border-[var(--cb-focus-ring)]"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {t(`discovery.categories.${c}`)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cb-new-age"
                className="cb-body-sm font-medium text-[var(--cb-text-primary)]"
              >
                {t('creator.expAgeLabel')}
              </label>
              <select
                id="cb-new-age"
                value={newAge}
                onChange={(e) => setNewAge(e.target.value as CreatorAgeRating)}
                className="cb-body-md min-h-[44px] rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 text-[var(--cb-text-primary)] focus:outline-none focus:border-[var(--cb-focus-ring)]"
              >
                {AGE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between cb-body-sm">
              <label
                htmlFor="cb-new-cap"
                className="font-medium text-[var(--cb-text-primary)]"
              >
                {t('creator.expCapacityLabel')}
              </label>
              <span className="font-semibold text-[var(--cb-link)] tabular-nums">
                {newCapacity}
              </span>
            </div>
            <input
              id="cb-new-cap"
              type="range"
              min={2}
              max={50}
              value={newCapacity}
              onChange={(e) => setNewCapacity(Number(e.target.value))}
              className="w-full accent-[var(--cb-accent-coral)] cursor-pointer"
            />
          </div>
        </form>
      </Modal>

      {/* Events & Tickets Modal */}
      <Modal
        open={activeEventsExp !== null}
        onClose={() => setEventsExpId(null)}
        title={`${t('creator.eventsModalTitle')}${
          activeEventsExp
            ? ` — ${locale === 'ar' ? activeEventsExp.titleAr : activeEventsExp.titleEn}`
            : ''
        }`}
        maxWidthClass="max-w-[540px]"
        footer={
          <Button variant="ghost" onClick={() => setEventsExpId(null)}>
            {t('controls.close')}
          </Button>
        }
      >
        {activeEventsExp && (
          <div className="flex flex-col gap-5 text-start">
            {activeEventsExp.events.length === 0 ? (
              <p className="cb-body-sm text-[var(--cb-text-muted)]">{t('creator.noEvents')}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {activeEventsExp.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--cb-border)] bg-[var(--cb-canvas)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="cb-body-sm font-semibold text-[var(--cb-text-primary)] truncate">
                        {ev.title}
                      </div>
                      <div className="cb-caption text-[var(--cb-text-secondary)] tabular-nums">
                        {ev.schedule} ·{' '}
                        {ev.ticketPrice > 0 ? `${ev.ticketPrice} Coins` : t('creator.eventFree')} ·{' '}
                        {ev.ticketsSold} {t('creator.eventTicketsSold')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeExperienceEvent(activeEventsExp.id, ev.id)}
                      aria-label={t('avatar.deleteOutfit')}
                      className="cb-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--cb-text-muted)] hover:bg-[var(--cb-subtle)] hover:text-[var(--cb-error)] cursor-pointer shrink-0"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleAddEvent}
              className="border-t border-[var(--cb-border)] pt-4 flex flex-col gap-3"
            >
              <Input
                label={t('creator.eventTitleLabel')}
                placeholder={t('creator.eventTitlePlaceholder')}
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label={t('creator.eventTimeLabel')}
                  placeholder={t('creator.eventTimePlaceholder')}
                  value={evSchedule}
                  onChange={(e) => setEvSchedule(e.target.value)}
                />
                <Input
                  type="number"
                  min={0}
                  label={t('creator.eventTicketPriceLabel')}
                  value={evTicketPrice}
                  onChange={(e) => setEvTicketPrice(Number(e.target.value))}
                />
              </div>
              <Button type="submit" variant="primary" fullWidth>
                {t('creator.eventAddBtn')}
              </Button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
