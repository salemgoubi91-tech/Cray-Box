import { MonitorPlay } from 'lucide-react';
import { Button, Card } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

interface HomePageProps {
  onOpen3dViewport: () => void;
}

/**
 * Clean home screen with zero bundled/demo maps, fake players, or invented stats.
 */
export function HomePage({ onOpen3dViewport }: HomePageProps) {
  const { locale } = useI18n();

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-4">
        <h1 className="cb-heading-lg text-[var(--cb-text-primary)]">
          {locale === 'ar' ? 'لا توجد عوالم أو خرائط حالياً' : 'No worlds or maps available yet'}
        </h1>
        <p className="cb-body-md text-[var(--cb-text-secondary)] max-w-[46ch]">
          {locale === 'ar'
            ? 'تمت إزالة جميع الخرائط التجريبية والبيانات الوهمية. يمكنك فتح المساحة ثلاثية الأبعاد لاختبار الشخصية والحركة والكاميرا.'
            : 'All demo maps and placeholder data have been removed. Open the 3D space to test the character, movement, and camera.'}
        </p>
        <Button
          variant="primary"
          size="lg"
          onClick={onOpen3dViewport}
          startIcon={<MonitorPlay size={18} aria-hidden="true" />}
        >
          {locale === 'ar' ? 'تشغيل المساحة ثلاثية الأبعاد' : 'Launch 3D Space'}
        </Button>
      </Card>
    </div>
  );
}
