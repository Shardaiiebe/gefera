import { useTranslation } from 'react-i18next';
import { createPartyMember } from '@/platform/storage/party';
import { PartyMemberDialogButton } from './PartyMemberDialogButton';
import styles from './AddPartyMemberButton.module.scss';

export function AddPartyMemberButton({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();

  return (
    <PartyMemberDialogButton
      className={styles.add}
      title={t('party.add')}
      submitLabel={t('actions.add')}
      member={null}
      save={(fields) => createPartyMember(campaignId, fields)}
    >
      {t('party.add')}
    </PartyMemberDialogButton>
  );
}
