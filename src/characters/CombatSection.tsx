import { Fragment, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { reminderText } from '@/conditions/conditionsView';
import { DeathSaveDialog } from '@/dice/DeathSaveDialog';
import { useSheetRolls } from '@/dice/sheetRolls';
import { CHARACTER_LIMITS, type Character } from '@/domain/character';
import { parseBonusField, parseNumberField } from '@/domain/characterInput';
import { playStateOf } from '@/domain/play';
import { useDialogButton } from '@/hooks/useDialogButton';
import { initiativeBonus } from '@/rules/abilities';
import { rollDeathSave } from '@/rules/deathSaves';
import type { DerivedState } from '@/rules/derive';
import { damageInForm, endForm, healInForm } from '@/rules/form';
import { formatBonus } from '@/rules/format';
import { canApplyHitPoints, damage, heal } from '@/rules/hitPoints';
import { DeathSaves } from './DeathSaves';
import { DerivedLine } from './DerivedLine';
import { HitPointBar } from './HitPointBar';
import { HitPointAmount } from './HitPointAmount';
import { Section } from './Section';
import type { SaveChange } from './sheetTypes';
import { Stat } from './Stat';
import type { PlayAction } from './undo';
import { ValidatedField } from './ValidatedField';
import styles from './CombatSection.module.scss';

export const COMBAT_VALUES = ['maxHitPoints', 'armorClass', 'speed', 'initiative'] as const;

export type CombatValue = (typeof COMBAT_VALUES)[number];

export interface CombatRules {
  values: Record<CombatValue, { text: string | null; edited: boolean }>;
  // The form's AC and speed, shown in place of the character's.
  formNumbers: { armorClass: number; speed: number } | null;
  armorWarnings: string[];
  speeds: string[];
  senses: string[];
  defences: string[];
  advantages: string[];
  // The bonuses to every save, which a death save rolls with, and their parts as a line.
  deathSave: { bonus: number; line: string | null };
  initiative: number;
  onInitiative: (value: number) => void;
  onReset: (value: CombatValue) => void;
}

// The form the character is in: its state, the states End ends with it, and its creature with the form's maximum, null
// when the library lacks it.
export interface CombatForm {
  state: Pick<DerivedState, 'id' | 'name'>;
  states: readonly Pick<DerivedState, 'id' | 'within' | 'form'>[];
  creature: { name: string; maxHitPoints: number } | null;
}

interface CombatSectionProps {
  character: Character;
  editing: boolean;
  playValues: boolean;
  rules: CombatRules | null;
  form: CombatForm | null;
  save: SaveChange;
  saveDc: number | null;
  onSaveDc: (saveDc: number | null) => void;
}

const VALUE_LABELS = {
  maxHitPoints: 'sheet.hitPointsMax',
  armorClass: 'sheet.armorClass',
  speed: 'sheet.speed',
  initiative: 'sheet.initiative',
} as const satisfies Record<CombatValue, string>;

export function CombatSection({ character, editing, playValues, rules, form, save, saveDc, onSaveDc }: CombatSectionProps) {
  const { t } = useTranslation();
  const { hitPoints } = character;
  const [applied, setApplied] = useState('');
  const [hits, setHits] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const reminderId = useId();
  const rolls = useSheetRolls();
  const rollOpener = useRef<HTMLButtonElement | null>(null);
  // A natural 20 takes the card and its Roll away, so focus then goes to the heading.
  const deathSaveRoll = useDialogButton(() => {
    const opener = rollOpener.current;
    return opener?.isConnected === true ? opener : headingRef.current;
  });
  const initiative = rules?.initiative ?? initiativeBonus(character.abilityScores.dex);
  const pool = character.formHitPoints;
  const creature = form?.creature ?? null;
  const held = form !== null && pool !== null ? { state: form.state, states: form.states, pool } : null;
  const inForm = held !== null && creature !== null ? { ...held, creature } : null;

  function play(next: Character, action: PlayAction, status?: string): boolean {
    const saved = save({ field: 'play', value: playStateOf(next) }, action);
    setApplied(status ?? t('hitPoints.applied', { current: next.hitPoints.current, temporary: next.hitPoints.temporary }));
    return saved;
  }

  function formStatus(next: Character, max: number | null): string {
    const current = next.formHitPoints?.current ?? 0;
    const { temporary } = next.hitPoints;
    return max === null ? t('forms.appliedWithoutMax', { current, temporary }) : t('forms.applied', { current, max, temporary });
  }

  // Ending the form takes its block and End away, so focus goes to the heading.
  function end(ending: CombatForm) {
    const { id, name } = ending.state;
    if (play(endForm(character, id, ending.states), { kind: 'endState', name }, t('actionsTab.ended', { name }))) {
      headingRef.current?.focus();
    }
  }

  return (
    <Section title={t('sheet.combat')} headingRef={headingRef}>
      <div className={editing ? styles.fields : [styles.fields, styles.locked].join(' ')}>
        {form !== null && (
          <div className={styles.form}>
            {creature === null && <p className={styles.missing}>{t('forms.notInLibrary')}</p>}
            {inForm !== null && (
              <>
                <Stat label={form.state.name} value={inForm.creature.name} heading="name" />
                <Stat
                  label={t('forms.hitPoints')}
                  value={t('forms.hitPointsValue', { current: inForm.pool.current, max: inForm.creature.maxHitPoints })}
                  heading="number"
                />
              </>
            )}
            {playValues && (
              <button
                type="button"
                className={styles.end}
                onClick={() => {
                  end(form);
                }}
              >
                {t('forms.end', { name: form.state.name })}
              </button>
            )}
          </div>
        )}
        {playValues ? (
          <ValidatedField
            numeric
            label={t('sheet.hitPointsCurrent')}
            savedText={String(hitPoints.current)}
            parse={(text) => parseNumberField(text, CHARACTER_LIMITS.hitPoints.current)}
            onValid={(value) => {
              save({ field: 'hitPoints', part: 'current', value });
            }}
          />
        ) : (
          <Stat label={t('sheet.hitPointsCurrent')} value={String(hitPoints.current)} heading="number" />
        )}
        {editing ? (
          <ValidatedField
            numeric
            commitOnBlur={rules !== null}
            label={t('sheet.hitPointsMax')}
            savedText={String(hitPoints.max)}
            parse={(text) => parseNumberField(text, CHARACTER_LIMITS.hitPoints.max)}
            onValid={(value) => {
              save({ field: 'hitPoints', part: 'max', value });
            }}
          />
        ) : (
          <Stat label={t('sheet.hitPointsMax')} value={String(hitPoints.max)} heading="number" />
        )}
        {playValues ? (
          <ValidatedField
            numeric
            label={t('sheet.hitPointsTemporary')}
            savedText={String(hitPoints.temporary)}
            parse={(text) => parseNumberField(text, CHARACTER_LIMITS.hitPoints.temporary)}
            onValid={(value) => {
              save({ field: 'hitPoints', part: 'temporary', value });
            }}
          />
        ) : (
          <Stat label={t('sheet.hitPointsTemporary')} value={String(hitPoints.temporary)} heading="number" />
        )}
        <HitPointBar hitPoints={hitPoints} />
        {playValues && (
          <div className={styles.amount}>
            <HitPointAmount
              name={null}
              damageOff={held === null && !canApplyHitPoints(hitPoints, 'damage')}
              healOff={held === null ? !canApplyHitPoints(hitPoints, 'heal') : inForm === null || inForm.pool.current >= inForm.creature.maxHitPoints}
              onApply={(direction, amount) => {
                if (held === null) {
                  if (direction === 'heal') {
                    play(heal(character, amount), { kind: 'heal' });
                    return;
                  }
                  const result = damage(character, amount);
                  play(result.character, { kind: 'damage' });
                  onSaveDc(result.concentrationDc);
                  setHits((last) => last + 1);
                  return;
                }
                const max = inForm?.creature.maxHitPoints ?? null;
                if (direction === 'heal') {
                  if (max !== null) {
                    const healed = healInForm(character, amount, max);
                    play(healed, { kind: 'heal' }, formStatus(healed, max));
                  }
                  return;
                }
                const result = damageInForm(character, amount, held.state.id, held.states);
                const dropped = [
                  t('forms.ended', { name: inForm?.creature.name ?? held.state.name }),
                  ...(result.carried > 0 ? [t('forms.carried', { amount: result.carried })] : []),
                ].join(t('actionsTab.sentenceSeparator'));
                play(result.character, { kind: 'damage' }, result.ended ? dropped : formStatus(result.character, max));
                onSaveDc(result.concentrationDc);
                setHits((last) => last + 1);
              }}
            />
            <p role="status" className={styles.status}>
              {applied}
            </p>
            <div className={styles.reminder}>
              <p id={reminderId} role="status" className={styles.reminderText}>
                {/* A new node each hit, so the same DC twice is read out again. */}
                {saveDc !== null && <span key={hits}>{reminderText(saveDc, t)}</span>}
              </p>
              {saveDc !== null && (
                <button
                  type="button"
                  className={styles.dismiss}
                  aria-describedby={reminderId}
                  onClick={() => {
                    onSaveDc(null);
                    headingRef.current?.focus();
                  }}
                >
                  {t('actions.dismiss')}
                </button>
              )}
            </div>
          </div>
        )}
        {hitPoints.current === 0 && (
          <DeathSaves
            character={character}
            playValues={playValues}
            save={save}
            {...(rolls === null
              ? {}
              : {
                  onRoll: (opener: HTMLButtonElement | null) => {
                    rollOpener.current = opener;
                    deathSaveRoll.open();
                  },
                })}
          />
        )}
        {rolls !== null &&
          deathSaveRoll.portal(
            <DeathSaveDialog
              bonus={rules?.deathSave.bonus ?? 0}
              line={rules?.deathSave.line ?? null}
              advantages={rolls.advantages}
              onRolled={(entry) => {
                const result = rollDeathSave(character, entry.outcome.total, entry.outcome.natural);
                if (!result.ok || !save({ field: 'play', value: playStateOf(result.character) }, { kind: 'deathSave' })) {
                  return null;
                }
                return { roll: result.roll, saves: result.character.deathSaves };
              }}
              onClose={() => {
                void deathSaveRoll.close();
              }}
            />,
          )}
        {editing ? (
          <ValidatedField
            numeric
            commitOnBlur={rules !== null}
            label={t('sheet.armorClass')}
            savedText={String(character.armorClass)}
            parse={(text) => parseNumberField(text, CHARACTER_LIMITS.armorClass)}
            onValid={(value) => {
              save({ field: 'armorClass', value });
            }}
          />
        ) : (
          <Stat label={t('sheet.armorClass')} value={String(rules?.formNumbers?.armorClass ?? character.armorClass)} heading="number" />
        )}
        {editing ? (
          <ValidatedField
            numeric
            commitOnBlur={rules !== null}
            label={t('sheet.speed')}
            savedText={String(character.speed)}
            parse={(text) => parseNumberField(text, CHARACTER_LIMITS.speed)}
            onValid={(value) => {
              save({ field: 'speed', value });
            }}
          />
        ) : (
          <Stat label={t('sheet.speed')} value={String(rules?.formNumbers?.speed ?? character.speed)} heading="number" />
        )}
        {editing && rules !== null ? (
          <ValidatedField
            signed
            commitOnBlur
            label={t('automation.initiativeField')}
            savedText={formatBonus(rules.initiative)}
            parse={(text) => parseBonusField(text, CHARACTER_LIMITS.initiative)}
            onValid={rules.onInitiative}
          />
        ) : (
          <Stat
            label={t('sheet.initiative')}
            value={formatBonus(initiative)}
            heading="number"
            roll={{ kind: 'd20', roll: { kind: 'initiative' }, bonus: initiative, line: null }}
          />
        )}
        {rules !== null &&
          COMBAT_VALUES.map((value) => {
            const label = t(VALUE_LABELS[value]);
            const { text } = rules.values[value];
            return (
              <Fragment key={value}>
                <DerivedLine
                  text={text === null ? null : t('automation.formula', { label, text })}
                  edited={rules.values[value].edited}
                  name={label}
                  onReset={
                    editing
                      ? () => {
                          rules.onReset(value);
                        }
                      : undefined
                  }
                />
                {value === 'armorClass' &&
                  rules.armorWarnings.map((warning, index) => (
                    <DerivedLine key={`${String(index)}:${warning}`} text={warning} edited={false} name={label} />
                  ))}
              </Fragment>
            );
          })}
        {rules?.speeds.map((speed) => <DerivedLine key={speed} text={speed} edited={false} name={speed} />)}
        {rules?.senses.map((sense) => <DerivedLine key={sense} text={sense} edited={false} name={sense} />)}
        {rules?.defences.map((defence) => <DerivedLine key={defence} text={defence} edited={false} name={defence} />)}
        {rules?.advantages.map((line) => <DerivedLine key={line} text={line} edited={false} name={line} />)}
      </div>
    </Section>
  );
}
