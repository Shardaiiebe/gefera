import { Suspense } from 'react';
import { CampaignScreen } from '@/campaigns/CampaignScreen';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';

export default function CampaignPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('campaign.loading')} busy />}>
      <CampaignScreen />
    </Suspense>
  );
}
