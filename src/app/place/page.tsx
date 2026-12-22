import { Suspense } from 'react';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';
import { PlaceScreen } from '@/places/PlaceScreen';

export default function PlacePage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('places.place.loading')} busy />}>
      <PlaceScreen />
    </Suspense>
  );
}
