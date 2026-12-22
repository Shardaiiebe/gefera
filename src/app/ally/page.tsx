import { Suspense } from 'react';
import { AllyScreen } from '@/allies/AllyScreen';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';

export default function AllyPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('allies.loading')} busy />}>
      <AllyScreen />
    </Suspense>
  );
}
