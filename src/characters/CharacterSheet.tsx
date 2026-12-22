import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionsTab } from '@/actions/ActionsTab';
import { CompanionsSection } from '@/companions/CompanionsSection';
import type { BringUpRules } from '@/companions/useBringUp';
import { CloseGlyph, PencilIcon } from '@/components/icons/icons';
import { initiativeChange } from '@/dice/initiativeRoll';
import { SheetRollsContext } from '@/dice/sheetRolls';
import { withChoicePicks } from '@/creation/draftBuild';
import { applyChange, type ChangeContext } from '@/domain/applyChange';
import type { Campaign } from '@/domain/campaign';
import { changedAt, CHARACTER_LIMITS, type Build, type Character, type CharacterChange, type OverrideChange } from '@/domain/character';
import { parseNumberField } from '@/domain/characterInput';
import type { Companion } from '@/domain/companion';
import type { Item, ItemSwitch } from '@/domain/inventory';
import type { Library } from '@/domain/library';
import { canChangePlayValues, isAllowedWithoutContent, isChangeAllowed, sheetMode } from '@/domain/sheetLock';
import { useReportError } from '@/errors/useReportError';
import { GearLibraryContext } from '@/gear/gearLibrary';
import { madeForOffers } from '@/gear/gearView';
import { GearTab } from '@/gear/GearTab';
import { useLiveValue } from '@/hooks/useLiveValue';
import { LevelUpCard } from '@/levelup/LevelUpCard';
import { SubjectNotes } from '@/notes/SubjectNotes';
import { PrintSheetButton } from '@/print/export/PrintSheetButton';
import { ExportCharacterButton } from '@/share/ExportCharacterButton';
import {
  archiveCharacter,
  restoreCharacter,
  undoBringingUp,
  undoPlayChange,
  updateCharacter,
  writeBringingUp,
  type BringUp,
  type BringingUpResult,
} from '@/platform/storage/characters';
import { watchCompanions } from '@/platform/storage/companions';
import { undoItemSwitch } from '@/platform/storage/items';
import type { DerivedAdvantage } from '@/rules/advantages';
import { companionGrants, type CompanionGrant } from '@/rules/companionGrants';
import type { ActionLine, Sheet } from '@/rules/derive';
import { activeForm, applyForm, formMaxHitPoints, formRules, type FormView } from '@/rules/form';
import { formatBonus } from '@/rules/format';
import { NO_LAPSED_ROWS } from '@/rules/lapsedRows';
import { proficiencyBonus, totalLevel } from '@/rules/level';
import { materialize } from '@/rules/materialize';
import type { AppliedMoment } from '@/rules/rollMoments';
import { FormCard } from '@/shapes/FormCard';
import { SpellsTab } from '@/spells/SpellsTab';
import { AbilitiesSection } from './AbilitiesSection';
import { ArchiveOrDeleteButton } from './ArchiveOrDeleteButton';
import { automatedChange } from './automatedChange';
import { missingContentText, missingReferenceTexts } from './automationText';
import { BasicsSection } from './BasicsSection';
import { CharacterHeader } from './CharacterHeader';
import { ClassesSection } from './ClassesSection';
import { CombatSection, type CombatForm } from './CombatSection';
import { ConditionsSection } from './ConditionsSection';
import { FeaturesSection } from './FeaturesSection';
import { ManualToggle } from './ManualToggle';
import { ItemSwitchContext, OtherChangeContext } from './otherChange';
import { ProficienciesSection } from './ProficienciesSection';
import { ResourcesSection } from './ResourcesSection';
import { sheetRulesProps } from './sheetRulesProps';
import { useSheetRules } from './useSheetRules';
import { HitDiceAndRest } from './RestSection';
import { SheetTabs } from './SheetTabs';
import type { PlayChange, SaveOptions } from './sheetTypes';
import { SkillsSection } from './SkillsSection';
import {
  gearUndo,
  gearUndoContext,
  joinedUndo,
  offeredGearUndo,
  undoAfter,
  undoChange,
  undoLabel,
  withStateCompanions,
  type PlayAction,
  type SheetUndo,
} from './undo';
import styles from './CharacterSheet.module.scss';

const NO_ACTIONS: readonly ActionLine[] = [];
const NO_ADVANTAGES: readonly DerivedAdvantage[] = [];
const NO_COMPANIONS: readonly Companion[] = [];
const NO_GRANTS: readonly CompanionGrant[] = [];

interface CharacterSheetProps {
  initial: Character;
  campaign: Campaign;
  // The starting level creation still levels a new character up to (D12).
  levelUpTo: number | null;
  onDelete: (snapshot: { character: Character; campaign: Campaign }) => Promise<void>;
}

function combatFormOf(character: Character, sheet: Sheet, library: Library): CombatForm | null {
  const active = activeForm(sheet, library);
  if (active === null || character.formHitPoints === null) {
    return null;
  }
  const { state, entry } = active;
  return {
    state,
    states: sheet.states,
    creature: entry === null ? null : { name: entry.entry.name, maxHitPoints: formMaxHitPoints(entry.entry, state.id, character, sheet) },
  };
}

// The sheet in the form the character is in, when its creature is in the library.
function formViewOf(character: Character, sheet: Sheet, library: Library): FormView | null {
  const active = activeForm(sheet, library);
  const entry = active?.entry ?? null;
  return active === null || entry === null ? null : applyForm(sheet, entry.entry, character, formRules(active.state.id, sheet.creatureRules));
}

export function CharacterSheet({ initial, campaign, levelUpTo, onDelete }: CharacterSheetProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [character, setCharacter] = useState(initial);
  const [editRequested, setEditing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [saveDc, setSaveDc] = useState<number | null>(null);
  const [undo, setUndoState] = useState<SheetUndo | null>(null);
  const undoGeneration = useRef(0);
  const [undone, setUndone] = useState(false);
  const [conditionEnded, setConditionEnded] = useState<string | null>(null);
  const [spellEnded, setSpellEnded] = useState<string | null>(null);
  const writeFailed = useRef(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);
  const selectedTabRef = useRef<HTMLButtonElement>(null);
  const classesHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusAfter = useRef<'edit' | 'done' | 'restore' | 'tab' | null>(null);
  const barTextId = useId();
  const mode = sheetMode(character.archived, editRequested);
  const editing = mode === 'editing';
  const bonus = proficiencyBonus(totalLevel(character.classes));
  const shownUndo = mode === 'archived' ? null : undo;
  const { rules, failed: rulesFailed, adopt } = useSheetRules(character, campaign);
  const [companionsSource] = useState(() => watchCompanions(initial.id));
  const watchedCompanions = useLiveValue(companionsSource);
  const companions = watchedCompanions.status === 'ready' ? watchedCompanions.value : NO_COMPANIONS;
  const grants = useMemo(() => (rules === null ? NO_GRANTS : companionGrants(character, rules.sheet, rules.library)), [character, rules]);
  const automated = character.build !== null;
  const buildLocked = automated && (rules === null || rules.missing.length > 0);
  const referenceTexts = rules === null ? [] : missingReferenceTexts(rules.sheet.warnings, rules.storedNames, t);
  const buildEditing = editing && !buildLocked;
  // Edit mode shows the character's own numbers.
  const formView = useMemo(() => (rules === null || editing ? null : formViewOf(character, rules.sheet, rules.library)), [character, rules, editing]);
  const ruled = rules === null ? null : sheetRulesProps(rules, character, t, { override, editBuild }, formView);
  const casts = formView === null || formView.numbers.canCast;
  const form = rules === null ? null : combatFormOf(character, rules.sheet, rules.library);
  const summons: BringUpRules | null =
    rules === null || watchedCompanions.status !== 'ready'
      ? null
      : { sheet: rules.sheet, entries: rules.entries, grants, companions: watchedCompanions.value, save: saveBringingUp };
  // Item writes re-derive the stored character, so the sheet's copy follows the items it watches.
  const followed = { library: rules?.library ?? null, items: rules?.context.items ?? null };
  const [lastFollowed, setLastFollowed] = useState(followed);
  if (lastFollowed.library !== followed.library || lastFollowed.items !== followed.items) {
    setLastFollowed(followed);
    const { library, items } = followed;
    if (library !== null && items !== null) {
      setCharacter((current) => materialize(current, library, items));
    }
  }

  useEffect(() => {
    if (focusAfter.current === 'done') {
      doneRef.current?.focus();
    } else if (focusAfter.current === 'edit') {
      editRef.current?.focus();
    } else if (focusAfter.current === 'restore') {
      restoreRef.current?.focus();
    } else if (focusAfter.current === 'tab') {
      selectedTabRef.current?.focus();
    }
    focusAfter.current = null;
  });

  function allowed(change: CharacterChange): boolean {
    return isChangeAllowed(change, mode) && (!buildLocked || isAllowedWithoutContent(change));
  }

  function save(change: CharacterChange, action?: PlayAction, options?: SaveOptions): boolean {
    const mapped = automatedChange(character, change, rules?.context);
    if (!allowed(mapped)) {
      return false;
    }
    const next = withStateCompanions(undoAfter(character, mapped, action), companions);
    setUndo(options?.joinUndo === true ? joinedUndo(undo, next) : next);
    setUndone(false);
    write(mapped);
    return true;
  }

  // Shown only once written, since the companion can still be refused, and then neither is saved.
  async function saveBringingUp(change: PlayChange, action: PlayAction, bringUp: BringUp): Promise<BringingUpResult | null> {
    const mapped = automatedChange(character, change, rules?.context);
    if (rules === null || !allowed(mapped)) {
      return null;
    }
    const before = undoAfter(character, mapped, action);
    const result = await writeBringingUp(character.id, mapped, rules.library, bringUp);
    if (result.ok) {
      writeFailed.current = false;
      show(mapped, rules.context);
      setUndo(withStateCompanions(before === null || result.undo === null ? before : { ...before, companion: result.undo }, companions));
      setUndone(false);
    }
    return result;
  }

  function rollInitiative(): readonly AppliedMoment[] {
    const given = initiativeChange(character, rules?.sheet.actions ?? NO_ACTIONS, t);
    return given !== null && save(given.change, given.action) ? given.applied : [];
  }

  function override(value: OverrideChange) {
    save({ field: 'override', value });
  }

  function editBuild(change: (build: Build) => Build) {
    if (character.build !== null) {
      save({ field: 'build', value: change(character.build) });
    }
  }

  function undoLast(last: SheetUndo) {
    focusAfter.current = 'tab';
    setUndo(null);
    setUndone(true);
    if ('item' in last) {
      const context = gearUndoContext(last, rules?.context);
      show(last.before, context);
      persist(undoItemSwitch(character.id, last.item, last.before.value, last.stateCompanions, context?.library));
    } else if ('companion' in last) {
      show(last.before, rules?.context);
      persist(undoBringingUp(character.id, last.before, last.companion, last.stateCompanions, rules?.context.library));
    } else {
      const before = undoChange(last);
      show(before, rules?.context);
      persist(undoPlayChange(character.id, before, last.stateCompanions, rules?.context.library));
    }
  }

  function setUndo(next: SheetUndo | null) {
    undoGeneration.current += 1;
    setUndoState(next);
  }

  function reportItemSwitch(item: Item, flag: ItemSwitch['flag']) {
    const next = gearUndo(character, item, flag);
    const tappedAt = undoGeneration.current;
    return () => {
      const offered = offeredGearUndo(next, tappedAt, undoGeneration.current);
      setUndo(withStateCompanions(offered, companions));
      if (offered !== null) {
        setUndone(false);
      }
    };
  }

  function clearUndo() {
    setUndo(null);
  }

  function hideUndo() {
    focusAfter.current = 'tab';
    setUndo(null);
  }

  function write(change: CharacterChange, context: ChangeContext | undefined = rules?.context) {
    show(change, context);
    persist(updateCharacter(character.id, change, context?.library));
  }

  function show(change: CharacterChange, context: ChangeContext | undefined) {
    setSaveDc(null);
    setConditionEnded(null);
    setSpellEnded(null);
    setCharacter((current) => ({ ...applyChange(current, change, context), updatedAt: changedAt(change, Date.now()) }));
  }

  function persist(saved: Promise<void>) {
    saved.then(
      () => {
        writeFailed.current = false;
      },
      (error: unknown) => {
        if (!writeFailed.current) {
          writeFailed.current = true;
          report(error);
        }
      },
    );
  }

  async function archive() {
    await archiveCharacter(character.id);
    focusAfter.current = 'restore';
    setEditing(false);
    setSaveDc(null);
    setUndo(null);
    setConditionEnded(null);
    setSpellEnded(null);
    setCharacter((current) => ({ ...current, archived: true }));
  }

  async function restore() {
    await restoreCharacter(character.id);
    focusAfter.current = 'edit';
    setCharacter((current) => ({ ...current, archived: false }));
  }

  async function restoreFromBar() {
    setRestoring(true);
    try {
      await restore();
    } catch (error) {
      report(error);
      focusAfter.current = 'restore';
    }
    setRestoring(false);
  }

  return (
    <main className={shownUndo === null ? styles.main : [styles.main, styles.withUndo].join(' ')}>
      <CharacterHeader
        current={{ kind: 'character', id: character.id, name: character.name, hidden: character.archived }}
        campaign={campaign}
        actions={
          <>
            {mode === 'locked' && (
              <button
                ref={editRef}
                type="button"
                className={styles.edit}
                aria-label={t('sheet.edit')}
                onClick={() => {
                  focusAfter.current = 'done';
                  setEditing(true);
                }}
              >
                <PencilIcon />
              </button>
            )}
            <ArchiveOrDeleteButton
              look="icon"
              name={character.name}
              archived={character.archived}
              hasCompanions={companions.length > 0}
              onArchive={archive}
              onRestore={restore}
              onDelete={() => onDelete({ character, campaign })}
            />
          </>
        }
      />
      {editing && (
        <div className={styles.bar}>
          <p id={barTextId}>{t('sheet.editingBar')}</p>
          <button
            ref={doneRef}
            type="button"
            className={styles.done}
            aria-describedby={barTextId}
            onClick={() => {
              focusAfter.current = 'edit';
              setEditing(false);
            }}
          >
            {t('sheet.done')}
          </button>
        </div>
      )}
      {mode === 'archived' && (
        <div className={styles.bar}>
          <p id={barTextId}>{t('sheet.archivedBar')}</p>
          <button
            ref={restoreRef}
            type="button"
            className={styles.restore}
            aria-describedby={barTextId}
            disabled={restoring}
            onClick={() => {
              void restoreFromBar();
            }}
          >
            {t('actions.restore')}
          </button>
        </div>
      )}
      {mode !== 'archived' && rules !== null && rules.missing.length > 0 && (
        <div className={styles.bar}>
          <p>{missingContentText(rules.missing, t)}</p>
        </div>
      )}
      {mode !== 'archived' && referenceTexts.length > 0 && (
        <div className={styles.bar}>
          {referenceTexts.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      )}
      {mode !== 'archived' && rulesFailed && (
        <div className={styles.bar}>
          <p>{t('automation.loadFailed')}</p>
        </div>
      )}
      <p role="status" className={styles.hidden}>
        {undone ? t('undo.done') : ''}
      </p>
      <OtherChangeContext value={clearUndo}>
        <SheetRollsContext
          value={mode === 'locked' ? { advantages: rules?.sheet.advantages ?? NO_ADVANTAGES, onInitiative: rollInitiative, campaign, by: null } : null}
        >
          <SheetTabs
            label={t('sheet.tabs')}
            selectedTabRef={selectedTabRef}
            tabs={[
              {
                id: 'overview',
                label: t('sheet.overview'),
                panel: (
                  <div className={styles.overview}>
                    {editing && (
                      <div className={styles.toggle}>
                        <ManualToggle
                          character={character}
                          campaign={campaign}
                          onToManual={() => {
                            save({ field: 'manualToggle', value: { to: 'manual' } });
                          }}
                          onToAutomated={(toggle, context, entries) => {
                            setUndo(null);
                            adopt(context, entries);
                            write({ field: 'manualToggle', value: toggle }, context);
                          }}
                        />
                      </div>
                    )}
                    <div className={styles.column}>
                      <CombatSection
                        character={character}
                        editing={buildEditing}
                        playValues={canChangePlayValues(mode)}
                        rules={ruled?.combat ?? null}
                        form={form}
                        save={save}
                        saveDc={saveDc}
                        onSaveDc={setSaveDc}
                      />
                      {formView !== null && <FormCard form={formView} />}
                      <ConditionsSection
                        character={character}
                        playValues={canChangePlayValues(mode)}
                        save={save}
                        ended={conditionEnded}
                        onEnded={setConditionEnded}
                      />
                      <ResourcesSection
                        character={character}
                        editing={buildEditing}
                        playValues={canChangePlayValues(mode)}
                        rules={ruled?.resources ?? null}
                        save={save}
                      />
                      <HitDiceAndRest
                        character={character}
                        lapsed={ruled?.resources.lapsed ?? NO_LAPSED_ROWS.resources}
                        actions={rules?.sheet.actions ?? NO_ACTIONS}
                        hitDieMinimumFrom={rules?.sheet.hitDieMinimumFrom ?? null}
                        editing={editing && !automated}
                        playValues={canChangePlayValues(mode)}
                        save={save}
                      />
                      <CompanionsSection
                        character={character}
                        rules={rules}
                        grants={grants}
                        companions={companions}
                        playValues={canChangePlayValues(mode)}
                      />
                    </div>
                    <div className={styles.column}>
                      <AbilitiesSection
                        character={formView === null ? character : { abilityScores: formView.sheet.abilityScores, saveProficiencies: character.saveProficiencies }}
                        proficiencyBonus={bonus}
                        editing={buildEditing}
                        parseScore={(text) => parseNumberField(text, CHARACTER_LIMITS.abilityScore)}
                        rules={ruled?.abilities ?? null}
                        save={save}
                      />
                      <BasicsSection
                        character={character}
                        editing={editing}
                        buildEditable={!buildLocked}
                        rules={ruled?.basics ?? null}
                        save={save}
                      />
                      <ClassesSection
                        character={character}
                        proficiency={formatBonus(bonus)}
                        parseNumber={parseNumberField}
                        blankLevel={CHARACTER_LIMITS.classLevel.min}
                        editing={editing && !automated}
                        labels={rules?.sheet.classLabels ?? null}
                        headingRef={classesHeadingRef}
                        save={save}
                      >
                        <LevelUpCard
                          character={character}
                          campaign={campaign}
                          rules={rules}
                          mode={mode}
                          editing={buildEditing}
                          levelUpTo={levelUpTo}
                          headingRef={classesHeadingRef}
                          save={save}
                        />
                      </ClassesSection>
                    </div>
                    <div className={styles.fileActions}>
                      <PrintSheetButton character={character} />
                      <ExportCharacterButton character={character} />
                    </div>
                  </div>
                ),
              },
              {
                id: 'skills',
                label: t('sheet.skills'),
                panel: (
                  <div className={styles.skills}>
                    <SkillsSection
                      character={character}
                      proficiencyBonus={bonus}
                      editing={buildEditing}
                      rules={ruled?.skills ?? null}
                      save={save}
                    />
                    <ProficienciesSection
                      character={character}
                      abilityScores={formView === null ? character.abilityScores : formView.sheet.abilityScores}
                      proficiencyBonus={bonus}
                      editing={buildEditing}
                      rules={ruled?.proficiencies ?? null}
                      save={save}
                    />
                  </div>
                ),
              },
              {
                id: 'gear',
                label: t('sheet.gear'),
                panel: (
                  <GearLibraryContext
                    value={{ automated, library: rules?.library, madeFor: rules === null ? [] : madeForOffers(rules.sheet.states) }}
                  >
                    <ItemSwitchContext value={reportItemSwitch}>
                      <GearTab character={character} editing={buildEditing} playValues={canChangePlayValues(mode)} save={save} />
                    </ItemSwitchContext>
                  </GearLibraryContext>
                ),
              },
              ...(rules === null
                ? []
                : [
                    {
                      id: 'actions',
                      label: t('actionsTab.title'),
                      panel: (
                        <ActionsTab
                          character={character}
                          sheet={rules.sheet}
                          entries={rules.entries}
                          form={formView}
                          formMax={form?.creature?.maxHitPoints ?? null}
                          playValues={canChangePlayValues(mode)}
                          casting={
                            ruled === null || !casts
                              ? null
                              : {
                                  castLineOf: ruled.spells.castLineOf,
                                  entryOf: ruled.spells.entryOf,
                                  detailsOf: ruled.spells.detailsOf,
                                  lapsed: ruled.spells.lapsed,
                                  onEnded: setSpellEnded,
                                }
                          }
                          grants={grants}
                          companions={watchedCompanions.status}
                          summons={summons}
                          save={save}
                        />
                      ),
                    },
                  ]),
              {
                id: 'spells',
                label: t('spells.tab'),
                panel: (
                  <SpellsTab
                    character={character}
                    editing={buildEditing}
                    playValues={canChangePlayValues(mode)}
                    castOff={!casts}
                    rules={ruled?.spells ?? null}
                    rulesFailed={rulesFailed}
                    grants={grants}
                    companions={watchedCompanions.status}
                    summons={summons}
                    save={save}
                    ended={spellEnded}
                    onEnded={setSpellEnded}
                  />
                ),
              },
              ...(rules === null
                ? []
                : [
                    {
                      id: 'features',
                      label: t('sheet.features'),
                      panel: (
                        <FeaturesSection
                          features={rules.sheet.features}
                          library={rules.library}
                          picking={
                            buildEditing && character.build !== null
                              ? {
                                  sheet: rules.sheet,
                                  build: character.build,
                                  rules,
                                  campaignId: campaign.id,
                                  onPicks: (choice, picks) => {
                                    editBuild((current) => withChoicePicks(current, choice, picks));
                                  },
                                }
                              : null
                          }
                          removing={buildEditing ? (ruled?.features ?? null) : null}
                        />
                      ),
                    },
                  ]),
              {
                id: 'notes',
                label: t('sheet.notes'),
                panel: (
                  <SubjectNotes
                    campaignId={character.campaignId}
                    about={{ kind: 'character', id: character.id }}
                    name={character.name}
                    editable={canChangePlayValues(mode)}
                  />
                ),
              },
            ]}
          />
        </SheetRollsContext>
      </OtherChangeContext>
      {shownUndo !== null && (
        <div className={styles.undoBar}>
          <button
            type="button"
            className={styles.undo}
            onClick={() => {
              undoLast(shownUndo);
            }}
          >
            {undoLabel(shownUndo.action, t)}
          </button>
          <button type="button" className={styles.hideUndo} aria-label={t('undo.hide')} onClick={hideUndo}>
            <CloseGlyph />
          </button>
        </div>
      )}
    </main>
  );
}
