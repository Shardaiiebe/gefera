import { Suspense } from 'react';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';
import { PlacesScreen } from '@/places/PlacesScreen';

export default function PlacesPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('places.loading')} busy />}>
      <PlacesScreen />
    </Suspense>
  );
}
