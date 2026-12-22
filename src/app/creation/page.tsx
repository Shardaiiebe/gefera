import { Suspense } from 'react';
import { ScreenStatus } from '@/components/ScreenStatus';
import { CreationScreen } from '@/creation/CreationScreen';
import { i18n } from '@/i18n/i18n';

export default function CreationPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('character.loading')} busy />}>
      <CreationScreen />
    </Suspense>
  );
}
