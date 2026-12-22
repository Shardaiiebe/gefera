'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { CreatureCombatCard } from '@/allies/CreatureCombatCard';
import { CharacterHeader } from '@/characters/CharacterHeader';
import { PlayButton } from '@/characters/PlayButton';
import { Section } from '@/characters/Section';
import { Stat } from '@/characters/Stat';
import { useSheetRules } from '@/characters/useSheetRules';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TrashIcon } from '@/components/icons/icons';
import { NotFoundView } from '@/components/NotFoundView';
import { ScreenStatus } from '@/components/ScreenStatus';
import { ConditionChips } from '@/conditions/ConditionChips';
import { ConditionsButton } from '@/conditions/ConditionsButton';
import { afterRemoval, focusAfterRemoval } from '@/conditions/conditionsView';
import { useRemoveFocus } from '@/conditions/useRemoveFocus';
import { AttackRollButton } from '@/dice/AttackRollButton';
import { creatureAttackRequest } from '@/dice/sheetRollText';
import { creatureRolls, SheetRollsContext } from '@/dice/sheetRolls';
import { COMPANION_LIMITS, type Companion } from '@/domain/companion';
import type { Library } from '@/domain/library';
import { libraryRefOf, type LibraryEntryOf, type LibraryRef } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { useLeaveDeletedPage } from '@/hooks/useLeaveDeletedPage';
import { useLiveValue } from '@/hooks/useLiveValue';
import { useLoaded } from '@/hooks/useLoaded';
import { CreatureActions, CreatureFacts, CreatureScores, CreatureTraits } from '@/library/CreatureBlock';
import { actionGroups, attackDamageText, speedText } from '@/library/creatureView';
import { coreProblem, creatureSummary, namedPacks, sourceText } from '@/library/libraryView';
import { characterHref } from '@/navigation/hrefs';
import {
  applyCompanionHitPoints,
  bringBackCompanion,
  changeCompanionForm,
  deleteCompanion,
  setCompanionAside,
  setCompanionConditions,
  setCompanionHitPoints,
  watchCompanion,
  watchCompanions,
  type CompanionWithOwner,
} from '@/platform/storage/companions';
import { loadLibrary } from '@/platform/storage/packs';
import { bringBackRefusal, companionGrants, termContext, type CompanionGrant } from '@/rules/companionGrants';
import { companionSheet } from '@/rules/companionSheet';
import { plainNumber } from '@/rules/creatureNumbers';
import { creatureAttackPlan } from '@/rules/creatureRolls';
import type { Sheet } from '@/rules/derive';
import { formatBonus } from '@/rules/format';
import { applyHitPoints, type HitPointDirection } from '@/rules/hitPoints';
import { AddCompanionFlow } from './AddCompanionFlow';
import {
  attacksNote,
  checkRolls,
  companionName,
  companionNumbers,
  companionReadOnly,
  companionStateName,
  companionSubtitle,
  creatureOffer,
  grantOf,
  IN_OWN_CARDS,
  nextHeld,
  oneAtATimeText,
  ruleLines,
  saveRolls,
  skillRolls,
  type Held,
} from './companionView';
import type { CreatureChoice } from './CreatureTypeForm';
import { RenameCompanionButton } from './RenameCompanionButton';
import styles from './CompanionScreen.module.scss';

const NO_COMPANIONS: readonly Companion[] = [];
const NO_GRANTS: readonly CompanionGrant[] = [];

export function CompanionScreen() {
  const id = useSearchParams().get('id') ?? '';
  return <CompanionContent key={id} id={id} />;
}

function CompanionContent({ id }: { id: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchCompanion(id));
  const live = useLiveValue(source);
  const [held, setHeld] = useState<Held<CompanionWithOwner> | null>(null);
  const leave = useLeaveDeletedPage();

  const shown = held?.shown ?? (live.status === 'ready' ? live.value : undefined);
  if (shown === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('companions.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('companions.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('companions.missing')} homeLabel={t('actions.home')} />
    );
  }

  async function remove(snapshot: CompanionWithOwner) {
    setHeld({ shown: snapshot, ended: null });
    try {
      await deleteCompanion(snapshot.companion.id);
    } catch (error) {
      setHeld(null);
      throw error;
    }
    leave(characterHref(snapshot.owner.id));
  }

  return (
    <CompanionRules
      shown={shown}
      ended={held?.ended ?? null}
      onHold={(ended) => {
        setHeld((current) => nextHeld(current, shown, ended));
      }}
      onDelete={() => remove(shown)}
    />
  );
}

interface CompanionRulesProps {
  shown: CompanionWithOwner;
  ended: string | null;
  // No argument holds the page as it is, a name marks that state ended, null lets go.
  onHold: (ended?: string | null) => void;
  onDelete: () => Promise<void>;
}

// The owner's rules come first: a companion is read with its owner's sheet.
function CompanionRules(props: CompanionRulesProps) {
  const { t } = useTranslation();
  const { owner, campaign } = props.shown;
  const { rules, failed } = useSheetRules(owner, campaign);
  const [ownSource] = useState(() => watchCompanions(owner.id));
  const own = useLiveValue(ownSource);

  if (owner.build !== null && rules === null && !failed) {
    return <ScreenStatus text={t('companions.loading')} busy />;
  }
  return (
    <CompanionView
      {...props}
      rules={rules === null ? null : { sheet: rules.sheet, library: rules.library }}
      failed={failed}
      companions={own.status === 'ready' ? own.value : NO_COMPANIONS}
    />
  );
}

interface OwnerRules {
  sheet: Sheet;
  library: Library;
}

type FocusTarget = 'rename' | 'bringBack' | 'changeForm' | 'backLink';

interface CompanionViewProps extends CompanionRulesProps {
  rules: OwnerRules | null;
  failed: boolean;
  companions: readonly Companion[];
}

function CompanionView({ shown, ended, onHold, onDelete, rules, failed, companions }: CompanionViewProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const { companion, owner, campaign } = shown;
  const [bringingBack, setBringingBack] = useState(false);
  // A refused Bring back keeps its reason until the watched companions change and say it themselves.
  const [refused, setRefused] = useState<{ reason: 'oneAtATime'; companions: readonly Companion[] } | null>(null);
  const [changed, setChanged] = useState('');
  const renameRef = useRef<HTMLButtonElement>(null);
  const bringBackRef = useRef<HTMLButtonElement>(null);
  const changeFormRef = useRef<HTMLButtonElement>(null);
  const backLinkRef = useRef<HTMLAnchorElement>(null);
  const focusAfter = useRef<FocusTarget | null>(null);
  const barTextId = useId();
  const refusalId = useId();
  const grants = useMemo(() => (rules === null ? NO_GRANTS : companionGrants(owner, rules.sheet, rules.library)), [owner, rules]);
  const grant = grantOf(companion, grants);
  const { sheet, hitPoints } = companionNumbers(companion, owner, rules?.sheet ?? null, grant);
  const name = companionName(companion);
  const notGranted = companion.grant !== null && grant === null && !failed;
  const stateName = companionStateName(companion, grant, rules?.sheet.states ?? []);
  const stateBound = companion.state !== null;
  const readOnly = companionReadOnly(companion, owner, ended, failed);
  const refusal = bringBackRefusal(companion, companions) ?? (refused?.companions === companions ? refused.reason : null);
  const ownerRules = rules === null ? undefined : { library: rules.library };

  useEffect(() => {
    const target = focusAfter.current;
    const element =
      target === 'rename'
        ? renameRef.current
        : target === 'bringBack'
          ? bringBackRef.current
          : target === 'changeForm'
            ? changeFormRef.current
            : target === 'backLink'
              ? backLinkRef.current
              : null;
    if (element !== null) {
      focusAfter.current = null;
      element.focus();
    }
  });

  async function adjust(direction: HitPointDirection, amount: number) {
    const ending = stateBound && direction === 'damage' && applyHitPoints(hitPoints, direction, amount).current === 0;
    if (ending) {
      onHold();
    }
    let result;
    try {
      result = await applyCompanionHitPoints(companion.id, direction, amount, hitPoints.max, ownerRules);
    } catch (error) {
      if (ending) {
        onHold(null);
      }
      throw error;
    }
    if (result === 'stateEnded') {
      focusAfter.current = 'backLink';
      onHold(stateName ?? name);
    } else if (ending) {
      onHold(null);
    }
  }

  async function bringBack() {
    setBringingBack(true);
    let result;
    try {
      result = await bringBackCompanion(companion.id);
    } catch (error) {
      report(error);
      setBringingBack(false);
      return;
    }
    if (!result.ok) {
      setRefused({ reason: result.reason, companions });
      setBringingBack(false);
      return;
    }
    focusAfter.current = 'rename';
    setBringingBack(false);
  }

  async function dismiss() {
    await setCompanionAside(companion.id);
    focusAfter.current = 'bringBack';
  }

  return (
    <SheetRollsContext value={readOnly ? null : creatureRolls(campaign, name)}>
      <main className={styles.main}>
        <CharacterHeader
          current={{ kind: 'companion', id: companion.id, name, role: companion.role, hidden: companion.setAside || owner.archived }}
          campaign={campaign}
          up={{ href: characterHref(owner.id), label: t('character.backTo', { name: owner.name }) }}
          subtitle={companionSubtitle(companion, owner.name, t)}
          actions={
            owner.archived || ended !== null ? undefined : companion.setAside ? (
              <ConfirmButton
                className={styles.action}
                label={t('companions.deleteLabel', { name })}
                title={t('companions.deleteTitle', { name })}
                message={[t('companions.deleteMessage', { name }), t('gear.deleteForGood')]}
                actions={[{ label: t('actions.delete'), kind: 'danger', run: onDelete, staysDisabled: true }]}
              >
                <TrashIcon />
              </ConfirmButton>
            ) : (
              <RenameCompanionButton companion={companion} className={styles.action} buttonRef={renameRef} />
            )
          }
        />
        {companion.setAside && (
          <div className={styles.bar}>
            <p id={barTextId}>{t('companions.dismissedBar')}</p>
            {!owner.archived && ended === null && (
              <PlayButton
                className={styles.barButton}
                buttonRef={bringBackRef}
                off={bringingBack || refusal !== null}
                describedBy={refusal === null ? barTextId : `${barTextId} ${refusalId}`}
                onPress={() => {
                  void bringBack();
                }}
              >
                {t('companions.bringBack')}
              </PlayButton>
            )}
            {!owner.archived && refusal !== null && (
              <p id={refusalId} className={styles.reason}>
                {oneAtATimeText(companion.role, grant, t)}
              </p>
            )}
          </div>
        )}
        {owner.archived && (
          <div className={styles.bar}>
            <p>{t('companions.archivedBar', { name: owner.name })}</p>
          </div>
        )}
        {ended !== null && (
          <div className={styles.bar}>
            <p>{t('companions.endedBar', { state: ended })}</p>
            <Link ref={backLinkRef} href={characterHref(owner.id)} className={styles.barLink}>
              {t('character.backTo', { name: owner.name })}
            </Link>
          </div>
        )}
        <Notes notGranted={notGranted} stateName={stateBound ? stateName : null} noCasting={sheet.noCasting} failed={failed} />
        <CreatureCombatCard
          hitPoints={hitPoints}
          limits={COMPANION_LIMITS.hitPoints}
          playValues={!readOnly}
          currentTypable={!stateBound}
          maxNote={sheet.hitPointFloor === null ? null : t('companions.atLeast', { value: sheet.hitPointFloor.value, source: sheet.hitPointFloor.source.name })}
          note={!stateBound && hitPoints.current === 0 ? t('companions.atZero') : null}
          armorClass={plainNumber(sheet.creature.armorClass.value)}
          speed={speedText(sheet.creature.speed, t)}
          initiative={sheet.initiative}
          onAdjust={adjust}
          onSetPart={async (part, value) => {
            await setCompanionHitPoints(companion.id, part, value, hitPoints.max, ownerRules);
          }}
        />
        <CompanionConditions companion={companion} name={name} editable={!readOnly} />
        <Section title={t('companions.abilities')}>
          <div className={styles.card}>
            <CreatureScores scores={sheet.creature.scores} checks={checkRolls(sheet, t)} />
          </div>
        </Section>
        <Section title={t('library.creature.facts.saves')}>
          <div className={styles.stats}>
            {saveRolls(sheet).map(({ ability, roll }) => (
              <Stat key={ability} label={t(`abilities.${ability}`)} value={formatBonus(roll.bonus)} heading="number" roll={roll} />
            ))}
          </div>
        </Section>
        {sheet.creature.skills.length > 0 && (
          <Section title={t('library.creature.facts.skills')}>
            <div className={styles.stats}>
              {skillRolls(sheet).map(({ skill, roll }) => (
                <Stat key={skill} label={t(`skills.${skill}`)} value={formatBonus(roll.bonus)} heading="number" roll={roll} />
              ))}
            </div>
          </Section>
        )}
        <Section title={t('companions.details')}>
          <div className={styles.card}>
            <p className={styles.summary}>{creatureSummary({ ...sheet.creature, creatureType: sheet.creatureType }, t)}</p>
            <CreatureFacts creature={sheet.creature} omit={IN_OWN_CARDS} />
          </div>
        </Section>
        <RuleLines lines={ruleLines(sheet, companion.creature.creatureType, t)} />
        {sheet.creature.traits.length > 0 && (
          <Section title={t('library.creature.traits')}>
            <div className={styles.card}>
              <CreatureTraits traits={sheet.creature.traits} />
            </div>
          </Section>
        )}
        {actionGroups(sheet.creature, t).map((group) => (
          <Section key={group.timing} title={group.heading}>
            <div className={styles.card}>
              <CreatureActions
                group={group}
                note={attacksNote(group, sheet, t)}
                attackRoll={(attack) => (
                  <AttackRollButton
                    request={creatureAttackRequest(attack.name, creatureAttackPlan(attack, attackDamageText(attack, t)), t)}
                    className={styles.attackRoll}
                  />
                )}
              />
            </div>
          </Section>
        ))}
        <Section title={t('companions.source')}>
          <SourceLine libraryRef={companion.libraryRef} />
        </Section>
        <p role="status" className={styles.hidden}>
          {changed}
        </p>
        {!readOnly && !stateBound && (
          <div className={styles.endActions}>
            {!notGranted && (
              <ChangeFormButton
                shown={shown}
                rules={rules}
                grant={grant}
                buttonRef={changeFormRef}
                onChanged={(creature) => {
                  focusAfter.current = 'changeForm';
                  setChanged(t('companions.changed', { name: creature }));
                }}
              />
            )}
            <ConfirmButton
              className={styles.endAction}
              title={t('companions.dismissTitle', { name })}
              message={t('companions.dismissMessage', { name })}
              actions={[{ label: t('companions.dismiss'), kind: 'main', run: dismiss, staysDisabled: true }]}
            >
              {t('companions.dismiss')}
            </ConfirmButton>
          </div>
        )}
      </main>
    </SheetRollsContext>
  );
}

function Notes({ notGranted, stateName, noCasting, failed }: { notGranted: boolean; stateName: string | null; noCasting: boolean; failed: boolean }) {
  const { t } = useTranslation();
  const lines = [
    ...(failed ? [t('automation.loadFailed')] : []),
    ...(notGranted ? [t('companions.notGranted')] : []),
    ...(stateName === null ? [] : [t('companions.endsWith', { state: stateName })]),
    ...(noCasting ? [t('companions.noCasting')] : []),
  ];
  return lines.length === 0 ? null : (
    <div className={styles.notes}>
      {lines.map((line) => (
        <p key={line} className={styles.note}>
          {line}
        </p>
      ))}
    </div>
  );
}

function RuleLines({ lines }: { lines: readonly string[] }) {
  const { t } = useTranslation();
  return lines.length === 0 ? null : (
    <Section title={t('companions.rulesTitle')}>
      <ul className={styles.rules}>
        {lines.map((line, index) => (
          <li key={index} className={styles.note}>
            {line}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function CompanionConditions({ companion, name, editable }: { companion: Companion; name: string; editable: boolean }) {
  const { t } = useTranslation();
  const report = useReportError();
  const { conditions, exhaustion } = companion;
  const none = conditions.length === 0 && exhaustion === 0;
  const { buttonRef, removed } = useRemoveFocus(!none);

  return (
    <Section title={t('conditions.title')}>
      <div className={styles.card}>
        {none ? (
          <p className={styles.none}>{t('conditions.none')}</p>
        ) : (
          <ConditionChips
            conditions={conditions}
            exhaustion={exhaustion}
            tap={{
              onRemove: editable
                ? (chip, removal) => {
                    removed(focusAfterRemoval(conditions, exhaustion, chip, removal));
                    const left = afterRemoval(conditions, exhaustion, chip, removal);
                    setCompanionConditions(companion.id, left.conditions, left.exhaustion).catch(report);
                  }
                : null,
            }}
          />
        )}
        {editable && (
          <div>
            <ConditionsButton
              className={styles.conditionsButton}
              name={name}
              value={{ conditions, exhaustion }}
              buttonRef={buttonRef}
              onSave={(form) => {
                setCompanionConditions(companion.id, form.conditions, form.exhaustion ?? 0).catch(report);
              }}
            />
          </div>
        )}
      </div>
    </Section>
  );
}

function SourceLine({ libraryRef }: { libraryRef: LibraryRef }) {
  const { t } = useTranslation();
  const library = useLoaded('all', loadLibrary, coreProblem);

  if (library.status !== 'ready') {
    return (
      <p className={styles.none} aria-busy={library.status === 'loading'}>
        {t(library.status === 'loading' ? 'library.entryLoading' : 'library.loadFailed')}
      </p>
    );
  }
  const entry = library.value.entries.find((candidate) => candidate.id === libraryRef.entryId);
  return <p className={styles.none}>{entry === undefined ? t('library.notInLibrary') : sourceText(entry, namedPacks(library.value), t)}</p>;
}

interface ChangeFormButtonProps {
  shown: CompanionWithOwner;
  rules: OwnerRules | null;
  grant: CompanionGrant | null;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onChanged: (name: string) => void;
}

// The same picker as Add, with what the grant allows; the new form starts at its full hit points.
function ChangeFormButton({ shown, rules, grant, buttonRef, onChanged }: ChangeFormButtonProps) {
  const { t } = useTranslation();
  const { companion, owner } = shown;
  const returnFocus = useRef(false);
  const flow = useBackToClose(() => {
    returnFocus.current = true;
  });
  const offer = creatureOffer(grant, null);

  useEffect(() => {
    if (returnFocus.current) {
      returnFocus.current = false;
      buttonRef.current?.focus();
    }
  });

  async function change(entry: LibraryEntryOf<'creature'>, choice: CreatureChoice): Promise<string | null> {
    const castLevel = choice.castLevel ?? companion.castLevel;
    const numbers = companionSheet(entry.entry, termContext(owner, rules?.sheet ?? null, grant, castLevel), grant?.rules ?? [], choice.creatureType);
    await changeCompanionForm(companion.id, entry.entry, libraryRefOf(entry), choice.creatureType, numbers.maxHitPoints, choice.castLevel ?? undefined);
    await flow.close();
    onChanged(entry.entry.name);
    return null;
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.endAction}
        aria-haspopup="dialog"
        onClick={() => {
          flow.open();
        }}
      >
        {t('companions.changeForm')}
      </button>
      {flow.isOpen && (
        <AddCompanionFlow
          campaignId={owner.campaignId}
          title={t('companions.changeForm')}
          offer={offer}
          formTitle={(name) => t('companions.changeTo', { name })}
          submitLabel={t('companions.change')}
          onPick={change}
          onCancel={() => {
            returnFocus.current = true;
            void flow.close();
          }}
        />
      )}
    </>
  );
}
