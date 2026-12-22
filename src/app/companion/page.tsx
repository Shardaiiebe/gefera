import { Suspense } from 'react';
import { CompanionScreen } from '@/companions/CompanionScreen';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';

export default function CompanionPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('companions.loading')} busy />}>
      <CompanionScreen />
    </Suspense>
  );
}
