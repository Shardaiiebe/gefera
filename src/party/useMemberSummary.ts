import { useTranslation } from 'react-i18next';
import type { PartyMember } from '@/domain/party';
import { memberSummary } from './partyText';

export function useMemberSummary(member: PartyMember): string {
  const { t } = useTranslation();
  return memberSummary(member, (player) => t('party.playedBy', { player }), t('party.separator'));
}
