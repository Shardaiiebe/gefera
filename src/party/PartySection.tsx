import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListSection } from '@/components/ListSection';
import { useLiveValue } from '@/hooks/useLiveValue';
import { partyHref } from '@/navigation/hrefs';
import { watchParty } from '@/platform/storage/party';
import { AddPartyMemberButton } from './AddPartyMemberButton';
import { PartyMemberCard } from './PartyMemberCard';

export function PartySection({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchParty(campaignId));
  const party = useLiveValue(source);
  const hasMembers = party.status === 'ready' && party.value.length > 0;

  return (
    <ListSection
      heading={t('party.heading')}
      {...(hasMembers ? { all: { href: partyHref(campaignId), label: t('party.all') } } : {})}
      create={<AddPartyMemberButton campaignId={campaignId} />}
      busy={party.status === 'loading'}
      status={
        party.status === 'loading'
          ? t('party.loading')
          : party.status === 'failed'
            ? t('party.loadFailed')
            : party.value.length === 0
              ? t('party.empty')
              : null
      }
    >
      {party.status === 'ready' && party.value.map((member) => <PartyMemberCard key={member.id} member={member} />)}
    </ListSection>
  );
}
