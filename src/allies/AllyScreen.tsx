'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CharacterHeader } from '@/characters/CharacterHeader';
import { Section } from '@/characters/Section';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ConditionChips } from '@/conditions/ConditionChips';
import { ConditionsButton } from '@/conditions/ConditionsButton';
import { afterRemoval, focusAfterRemoval } from '@/conditions/conditionsView';
import { useRemoveFocus } from '@/conditions/useRemoveFocus';
import { AttackRollButton } from '@/dice/AttackRollButton';
import { creatureAttackRequest } from '@/dice/sheetRollText';
import { creatureRolls, SheetRollsContext } from '@/dice/sheetRolls';
import { PencilIcon, TrashIcon } from '@/components/icons/icons';
import { NotFoundView } from '@/components/NotFoundView';
import { ScreenStatus } from '@/components/ScreenStatus';
import type { Ally } from '@/domain/ally';
import { useReportError } from '@/errors/useReportError';
import { useLeaveDeletedPage } from '@/hooks/useLeaveDeletedPage';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref } from '@/navigation/hrefs';
import {
  deleteAlly,
  editAlly,
  setAllyAside,
  setAllyConditions,
  watchAlly,
  type AllyWithCampaign,
} from '@/platform/storage/allies';
import { allyAttackPlan } from '@/rules/creatureRolls';
import { AllyDialogButton } from './AllyDialogButton';
import { AllyStats } from './AllyStats';
import { attackDetails } from './allyView';
import styles from './AllyScreen.module.scss';

export function AllyScreen() {
  const id = useSearchParams().get('id') ?? '';
  return <AllyContent key={id} id={id} />;
}

function AllyContent({ id }: { id: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchAlly(id));
  const live = useLiveValue(source);
  const [leaving, setLeaving] = useState<AllyWithCampaign | null>(null);
  const leave = useLeaveDeletedPage();

  const shown = leaving ?? (live.status === 'ready' ? live.value : undefined);
  if (shown === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('allies.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('allies.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('allies.missing')} homeLabel={t('actions.home')} />
    );
  }

  async function remove(snapshot: AllyWithCampaign) {
    setLeaving(snapshot);
    try {
      await deleteAlly(snapshot.ally.id);
    } catch (error) {
      setLeaving(null);
      throw error;
    }
    leave(campaignHref(snapshot.campaign.id));
  }

  return <AllyView shown={shown} onDelete={() => remove(shown)} />;
}

type FocusTarget = 'edit' | 'bringBack';

function AllyView({ shown, onDelete }: { shown: AllyWithCampaign; onDelete: () => Promise<void> }) {
  const { t } = useTranslation();
  const report = useReportError();
  const { ally, campaign } = shown;
  const [bringingBack, setBringingBack] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const bringBackRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<FocusTarget | null>(null);
  const barTextId = useId();

  // The target only appears once the live ally has caught up with the write.
  useEffect(() => {
    const target =
      focusAfter.current === 'edit' ? editRef.current : focusAfter.current === 'bringBack' ? bringBackRef.current : null;
    if (target !== null) {
      focusAfter.current = null;
      target.focus();
    }
  });

  async function setAside() {
    await setAllyAside(ally.id, true);
    focusAfter.current = 'bringBack';
  }

  async function bringBack() {
    setBringingBack(true);
    try {
      await setAllyAside(ally.id, false);
    } catch (error) {
      report(error);
      setBringingBack(false);
      return;
    }
    focusAfter.current = 'edit';
    setBringingBack(false);
  }

  return (
    <SheetRollsContext value={ally.setAside ? null : creatureRolls(campaign, ally.name)}>
      <main className={styles.main}>
        <CharacterHeader
          current={{ kind: 'ally', id: ally.id, name: ally.name, hidden: ally.setAside }}
          campaign={campaign}
          actions={
            ally.setAside ? (
              <ConfirmButton
                className={styles.action}
                label={t('allies.deleteLabel', { name: ally.name })}
                title={t('allies.deleteTitle', { name: ally.name })}
                message={[t('allies.deleteMessage', { name: ally.name }), t('gear.deleteForGood')]}
                actions={[{ label: t('actions.delete'), kind: 'danger', run: onDelete, staysDisabled: true }]}
              >
                <TrashIcon />
              </ConfirmButton>
            ) : (
              <AllyDialogButton
                buttonRef={editRef}
                className={styles.action}
                label={t('allies.edit', { name: ally.name })}
                title={t('allies.edit', { name: ally.name })}
                submitLabel={t('actions.save')}
                ally={ally}
                save={(fields) => editAlly(ally.id, fields)}
              >
                <PencilIcon />
              </AllyDialogButton>
            )
          }
        />
        {ally.setAside && (
          <div className={styles.bar}>
            <p id={barTextId}>{t('allies.setAsideBar')}</p>
            <button
              ref={bringBackRef}
              type="button"
              className={styles.bringBack}
              aria-describedby={barTextId}
              disabled={bringingBack}
              onClick={() => {
                void bringBack();
              }}
            >
              {t('allies.bringBack')}
            </button>
          </div>
        )}
        <AllyStats ally={ally} />
        <AllyConditions ally={ally} />
        <Attacks ally={ally} />
        <Section title={t('allies.about')}>
          {ally.about === '' ? (
            <p className={styles.empty}>{t('allies.aboutEmpty')}</p>
          ) : (
            <p className={styles.about}>{ally.about}</p>
          )}
        </Section>
        {!ally.setAside && (
          <ConfirmButton
            className={styles.done}
            title={t('allies.doneTitle', { name: ally.name })}
            message={t('allies.doneMessage', { name: ally.name })}
            actions={[{ label: t('allies.setAside'), kind: 'main', run: setAside, staysDisabled: true }]}
          >
            {t('allies.done')}
          </ConfirmButton>
        )}
      </main>
    </SheetRollsContext>
  );
}

function AllyConditions({ ally }: { ally: Ally }) {
  const { t } = useTranslation();
  const report = useReportError();
  const { conditions } = ally;
  const { buttonRef, removed } = useRemoveFocus(conditions.length > 0);

  return (
    <Section title={t('conditions.title')}>
      <div className={styles.conditions}>
        {conditions.length === 0 ? (
          <p className={styles.none}>{t('conditions.none')}</p>
        ) : (
          <ConditionChips
            conditions={conditions}
            exhaustion={0}
            tap={{
              onRemove: ally.setAside
                ? null
                : (chip, removal) => {
                    removed(focusAfterRemoval(conditions, 0, chip, removal));
                    setAllyConditions(ally.id, afterRemoval(conditions, 0, chip, removal).conditions).catch(report);
                  },
            }}
          />
        )}
        {!ally.setAside && (
          <div>
            <ConditionsButton
              className={styles.conditionsButton}
              name={ally.name}
              value={{ conditions, exhaustion: null }}
              buttonRef={buttonRef}
              onSave={(form) => {
                setAllyConditions(ally.id, form.conditions).catch(report);
              }}
            />
          </div>
        )}
      </div>
    </Section>
  );
}

function Attacks({ ally }: { ally: Ally }) {
  const { t } = useTranslation();

  return (
    <Section title={t('allies.attacks')}>
      {ally.attacks.length === 0 ? (
        <p className={styles.empty}>{t('allies.noAttacks')}</p>
      ) : (
        <ul className={styles.attacks}>
          {ally.attacks.map((attack, index) => {
            const details = attackDetails(attack, (bonus) => t('allies.toHit', { bonus }), t('allies.separator'));
            const plan = allyAttackPlan(attack);
            return (
              <li key={index} className={styles.attack}>
                <span className={styles.attackName}>{attack.name}</span>
                {plan !== null && <AttackRollButton request={creatureAttackRequest(attack.name, plan, t)} className={styles.attackRoll} />}
                {details !== '' && <span className={styles.details}>{details}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
