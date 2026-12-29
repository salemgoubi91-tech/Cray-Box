import { Card } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { isSearchQueryUnsafe } from '../state/platformCatalogStore';

interface DiscoveryPageProps {
  searchQuery: string;
}

/**
 * Clean discovery view with zero bundled/demo maps, fake players, fake communities, or fake market items.
 */
export function DiscoveryPage({ searchQuery }: DiscoveryPageProps) {
  const { locale, t } = useI18n();
  const trimmedQuery = searchQuery.trim();
  const queryBlocked = isSearchQueryUnsafe(trimmedQuery);

  return (
    <div className="flex flex-col gap-6">
      <div className="text-start">
        <h1 className="cb-heading-lg text-[var(--cb-text-primary)]">{t('discovery.title')}</h1>
        <p className="cb-body-sm text-[var(--cb-text-secondary)] mt-1">
          {t('discovery.subtitle')}
        </p>
      </div>

      {queryBlocked ? (
        <Card className="p-6 text-start border-[var(--cb-error)]/40">
          <p className="cb-body-md text-[var(--cb-error)]">{t('shell.searchBlocked')}</p>
        </Card>
      ) : (
        <Card className="p-8 text-center">
          <p className="cb-body-md text-[var(--cb-text-secondary)]">
            {locale === 'ar'
              ? 'لا توجد عوالم أو نتائج متاحة حالياً.'
              : 'No worlds or results are currently available.'}
          </p>
        </Card>
      )}
    </div>
  );
}
