'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListSection } from '@/components/ListSection';
import { NotFoundView } from '@/components/NotFoundView';
import { PageHeader } from '@/components/PageHeader';
import { ScreenStatus } from '@/components/ScreenStatus';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref } from '@/navigation/hrefs';
import { watchCampaignParty } from '@/platform/storage/party';
import { AddPartyMemberButton } from './AddPartyMemberButton';
import { PartyMemberCard } from './PartyMemberCard';
import styles from './PartyScreen.module.scss';

export function PartyScreen() {
  const campaignId = useSearchParams().get('campaign') ?? '';
  return <PartyContent key={campaignId} campaignId={campaignId} />;
}

function PartyContent({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchCampaignParty(campaignId));
  const live = useLiveValue(source);

  if (live.status !== 'ready' || live.value === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('party.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('party.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('campaign.missing')} homeLabel={t('actions.home')} />
    );
  }
  const { campaign, members } = live.value;

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: campaignHref(campaign.id), label: t('party.backTo', { name: campaign.name }) }}
        title={t('party.heading')}
        subtitle={campaign.name}
      />
      <ListSection
        create={<AddPartyMemberButton campaignId={campaign.id} />}
        busy={false}
        status={members.length === 0 ? t('party.empty') : null}
      >
        {members.map((member) => (
          <PartyMemberCard key={member.id} member={member} />
        ))}
      </ListSection>
    </main>
  );
}
