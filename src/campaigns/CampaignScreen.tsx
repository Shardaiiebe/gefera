'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AllySection } from '@/allies/AllySection';
import { CharacterList } from '@/characters/CharacterList';
import { DeleteButton } from '@/components/DeleteButton';
import { NotFoundView } from '@/components/NotFoundView';
import { PageHeader } from '@/components/PageHeader';
import { ScreenStatus } from '@/components/ScreenStatus';
import { useLeaveDeletedPage } from '@/hooks/useLeaveDeletedPage';
import { useLiveValue } from '@/hooks/useLiveValue';
import { CampaignPacksSection } from '@/library/CampaignPacksSection';
import { HOME_HREF } from '@/navigation/hrefs';
import { NotesSection } from '@/notes/NotesSection';
import { PartySection } from '@/party/PartySection';
import { PlacesSection } from '@/places/PlacesSection';
import {
  deleteCampaign,
  watchCampaignWithCharacters,
  type CampaignWithCharacters,
} from '@/platform/storage/campaigns';
import { LevellingSection } from './LevellingSection';
import styles from './CampaignScreen.module.scss';

export function CampaignScreen() {
  const id = useSearchParams().get('id') ?? '';
  return <CampaignContent key={id} id={id} />;
}

function CampaignContent({ id }: { id: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchCampaignWithCharacters(id));
  const live = useLiveValue(source);
  const [leaving, setLeaving] = useState<CampaignWithCharacters | null>(null);
  const leave = useLeaveDeletedPage();

  const shown = leaving ?? (live.status === 'ready' ? live.value : undefined);
  if (shown === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('campaign.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('campaign.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('campaign.missing')} homeLabel={t('actions.home')} />
    );
  }
  const { campaign, characters, drafts, allies, companions } = shown;

  async function remove(snapshot: CampaignWithCharacters) {
    setLeaving(snapshot);
    try {
      await deleteCampaign(snapshot.campaign.id);
    } catch (error) {
      setLeaving(null);
      throw error;
    }
    leave(HOME_HREF);
  }

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: HOME_HREF, label: t('campaigns.all') }}
        title={campaign.name}
        actions={
          <DeleteButton
            title={t('campaigns.deleteTitle', { name: campaign.name })}
            message={t('campaigns.deleteMessage')}
            onDelete={() => remove(shown)}
          />
        }
      />
      <CharacterList campaignId={campaign.id} characters={characters} drafts={drafts} companions={companions} />
      <AllySection campaignId={campaign.id} allies={allies} />
      <PartySection campaignId={campaign.id} />
      <PlacesSection campaignId={campaign.id} />
      <NotesSection campaignId={campaign.id} />
      <CampaignPacksSection campaign={campaign} />
      <LevellingSection campaign={campaign} />
    </main>
  );
}
