'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmButton } from '@/components/ConfirmButton';
import { PencilIcon, TrashIcon } from '@/components/icons/icons';
import { NotFoundView } from '@/components/NotFoundView';
import { PageHeader } from '@/components/PageHeader';
import { ScreenStatus } from '@/components/ScreenStatus';
import { ConditionChips } from '@/conditions/ConditionChips';
import { ConditionsButton } from '@/conditions/ConditionsButton';
import { afterRemoval, focusAfterRemoval } from '@/conditions/conditionsView';
import { useRemoveFocus } from '@/conditions/useRemoveFocus';
import type { PartyMember } from '@/domain/party';
import { useReportError } from '@/errors/useReportError';
import { useLeaveDeletedPage } from '@/hooks/useLeaveDeletedPage';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref } from '@/navigation/hrefs';
import { SubjectNotes } from '@/notes/SubjectNotes';
import {
  deletePartyMember,
  editPartyMember,
  setPartyMemberConditions,
  watchPartyMember,
  type PartyMemberWithCampaign,
} from '@/platform/storage/party';
import { PartyMemberDialogButton } from './PartyMemberDialogButton';
import { PartyStats } from './PartyStats';
import { useMemberSummary } from './useMemberSummary';
import styles from './PartyMemberScreen.module.scss';

export function PartyMemberScreen() {
  const id = useSearchParams().get('id') ?? '';
  return <PartyMemberContent key={id} id={id} />;
}

function PartyMemberContent({ id }: { id: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchPartyMember(id));
  const live = useLiveValue(source);
  const [leaving, setLeaving] = useState<PartyMemberWithCampaign | null>(null);
  const leave = useLeaveDeletedPage();

  const shown = leaving ?? (live.status === 'ready' ? live.value : undefined);
  if (shown === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('party.member.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('party.member.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('party.member.missing')} homeLabel={t('actions.home')} />
    );
  }

  async function remove(snapshot: PartyMemberWithCampaign) {
    setLeaving(snapshot);
    try {
      await deletePartyMember(snapshot.member.id);
    } catch (error) {
      setLeaving(null);
      throw error;
    }
    leave(campaignHref(snapshot.campaign.id));
  }

  return <PartyMemberView shown={shown} onDelete={() => remove(shown)} />;
}

function PartyMemberView({ shown, onDelete }: { shown: PartyMemberWithCampaign; onDelete: () => Promise<void> }) {
  const { t } = useTranslation();
  const { member, campaign } = shown;
  const summary = useMemberSummary(member);

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: campaignHref(campaign.id), label: t('party.backTo', { name: campaign.name }) }}
        title={member.name}
        {...(summary === '' ? {} : { subtitle: summary })}
        actions={
          <>
            <PartyMemberDialogButton
              className={styles.action}
              label={t('party.edit', { name: member.name })}
              title={t('party.edit', { name: member.name })}
              submitLabel={t('actions.save')}
              member={member}
              save={(fields) => editPartyMember(member.id, fields)}
            >
              <PencilIcon />
            </PartyMemberDialogButton>
            <ConfirmButton
              className={styles.action}
              label={t('party.deleteLabel', { name: member.name })}
              title={t('party.deleteTitle', { name: member.name })}
              message={t('party.deleteMessage', { name: member.name })}
              actions={[{ label: t('actions.delete'), kind: 'danger', run: onDelete, staysDisabled: true }]}
            >
              <TrashIcon />
            </ConfirmButton>
          </>
        }
      />
      <div className={styles.stats}>
        <PartyStats member={member} />
        <MemberConditions member={member} />
      </div>
      <SubjectNotes
        campaignId={campaign.id}
        about={{ kind: 'partyMember', id: member.id }}
        name={member.name}
        editable
      />
    </main>
  );
}

function MemberConditions({ member }: { member: PartyMember }) {
  const { t } = useTranslation();
  const report = useReportError();
  const { conditions } = member;
  const { buttonRef, removed } = useRemoveFocus(conditions.length > 0);

  return (
    <div className={styles.conditions}>
      {conditions.length === 0 ? (
        <p className={styles.none}>{t('conditions.none')}</p>
      ) : (
        <ConditionChips
          conditions={conditions}
          exhaustion={0}
          tap={{
            onRemove: (chip, removal) => {
              removed(focusAfterRemoval(conditions, 0, chip, removal));
              setPartyMemberConditions(member.id, afterRemoval(conditions, 0, chip, removal).conditions).catch(report);
            },
          }}
        />
      )}
      <div>
        <ConditionsButton
          className={styles.conditionsButton}
          name={member.name}
          value={{ conditions, exhaustion: null }}
          buttonRef={buttonRef}
          onSave={(form) => {
            setPartyMemberConditions(member.id, form.conditions).catch(report);
          }}
        />
      </div>
    </div>
  );
}
