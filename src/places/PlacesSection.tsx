import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CreateNameForm } from '@/components/CreateNameForm';
import { ListSection } from '@/components/ListSection';
import { useLiveValue } from '@/hooks/useLiveValue';
import { placesHref } from '@/navigation/hrefs';
import { createPlace, watchPlaces } from '@/platform/storage/places';
import { PlaceRow } from './PlaceRow';
import { placeListStatus } from './placeText';

export function PlacesSection({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchPlaces(campaignId));
  const places = useLiveValue(source);
  const hasPlaces = places.status === 'ready' && places.value.length > 0;

  return (
    <ListSection
      heading={t('places.heading')}
      {...(hasPlaces ? { all: { href: placesHref(campaignId), label: t('places.all') } } : {})}
      create={<CreateNameForm label={t('places.newLabel')} onCreate={(name) => createPlace(campaignId, name)} />}
      busy={places.status === 'loading'}
      status={placeListStatus(places, t)}
    >
      {places.status === 'ready' && places.value.map((place) => <PlaceRow key={place.id} place={place} />)}
    </ListSection>
  );
}
