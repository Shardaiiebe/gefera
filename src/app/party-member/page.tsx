import { Suspense } from 'react';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';
import { PartyMemberScreen } from '@/party/PartyMemberScreen';

export default function PartyMemberPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('party.member.loading')} busy />}>
      <PartyMemberScreen />
    </Suspense>
  );
}
