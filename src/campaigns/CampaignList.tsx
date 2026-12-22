import { useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { CreateNameForm } from '@/components/CreateNameForm';
import { ListSection } from '@/components/ListSection';
import { useLiveValue } from '@/hooks/useLiveValue';
import { createCampaign, watchCampaigns } from '@/platform/storage/campaigns';
import { CampaignRow } from './CampaignRow';

// The list has no heading of its own, so the page title takes focus after a row is deleted.
export function CampaignList({ focusAfterDelete }: { focusAfterDelete: RefObject<HTMLElement | null> }) {
  const { t } = useTranslation();
  const [source] = useState(watchCampaigns);
  const campaigns = useLiveValue(source);

  return (
    <ListSection
      create={<CreateNameForm label={t('campaigns.newLabel')} onCreate={createCampaign} />}
      busy={campaigns.status === 'loading'}
      status={
        campaigns.status === 'loading'
          ? t('campaigns.loading')
          : campaigns.status === 'failed'
            ? t('campaigns.loadFailed')
            : campaigns.value.length === 0
              ? t('campaigns.empty')
              : null
      }
    >
      {campaigns.status === 'ready' &&
        campaigns.value.map((campaign) => (
          <CampaignRow
            key={campaign.id}
            campaign={campaign}
            onDeleted={() => {
              focusAfterDelete.current?.focus();
            }}
          />
        ))}
    </ListSection>
  );
}
