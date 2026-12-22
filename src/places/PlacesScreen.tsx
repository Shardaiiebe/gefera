'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CreateNameForm } from '@/components/CreateNameForm';
import { ListSection } from '@/components/ListSection';
import { NotFoundView } from '@/components/NotFoundView';
import { PageHeader } from '@/components/PageHeader';
import { ScreenStatus } from '@/components/ScreenStatus';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref } from '@/navigation/hrefs';
import { createPlace, watchCampaignPlaces } from '@/platform/storage/places';
import { PlaceRow } from './PlaceRow';
import { placeListStatus } from './placeText';
import styles from './PlacesScreen.module.scss';

export function PlacesScreen() {
  const campaignId = useSearchParams().get('campaign') ?? '';
  return <PlacesContent key={campaignId} campaignId={campaignId} />;
}

function PlacesContent({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchCampaignPlaces(campaignId));
  const live = useLiveValue(source);

  if (live.status !== 'ready' || live.value === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('places.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('places.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('campaign.missing')} homeLabel={t('actions.home')} />
    );
  }
  const { campaign, places } = live.value;

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: campaignHref(campaign.id), label: t('places.backTo', { name: campaign.name }) }}
        title={t('places.heading')}
        subtitle={campaign.name}
      />
      <ListSection
        create={<CreateNameForm label={t('places.newLabel')} onCreate={(name) => createPlace(campaign.id, name)} />}
        busy={false}
        status={placeListStatus({ status: 'ready', value: places }, t)}
      >
        {places.map((place) => (
          <PlaceRow key={place.id} place={place} />
        ))}
      </ListSection>
    </main>
  );
}
