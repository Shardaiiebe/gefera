import { useTranslation } from 'react-i18next';
import type { FieldResult } from '@/domain/characterInput';
import { abilityModifier, ABILITIES, savingThrowBonusIfKnown, type Ability } from '@/rules/abilities';
import { formatBonusIfKnown, formatNumberIfKnown } from '@/rules/format';
import { DerivedLine } from './DerivedLine';
import { Section } from './Section';
import { Stat } from './Stat';
import { ValidatedField } from './ValidatedField';
import styles from './AbilitiesSection.module.scss';

export type AbilityChange<S extends number | null> =
  | { field: 'abilityScore'; ability: Ability; value: S }
  | { field: 'saveProficiency'; ability: Ability; value: boolean };

export interface AbilityRules {
  base: Record<Ability, number>;
  parts: Record<Ability, string | null>;
  scoreEdited: Record<Ability, boolean>;
  saves: Record<Ability, { bonus: number; text: string | null; tags: string[]; edited: boolean }>;
  // A plain ability check's bonus, with its parts when it is more than the modifier.
  checks: Record<Ability, { bonus: number; text: string | null }>;
  advantages: string[];
  onResetScore: (ability: Ability) => void;
  onResetSave: (ability: Ability) => void;
}

interface AbilitiesSectionProps<S extends number | null> {
  character: {
    abilityScores: Readonly<Record<Ability, S>>;
    saveProficiencies: Readonly<Record<Ability, boolean>>;
  };
  proficiencyBonus: number | null;
  editing: boolean;
  parseScore: (text: string, ability: Ability) => FieldResult<S>;
  saveChecks?: boolean;
  rules?: AbilityRules | null;
  save: (change: AbilityChange<S>) => void;
}

export function AbilitiesSection<S extends number | null>({
  character,
  proficiencyBonus,
  editing,
  parseScore,
  saveChecks = true,
  rules = null,
  save,
}: AbilitiesSectionProps<S>) {
  const { t } = useTranslation();

  return (
    <Section title={t('sheet.abilities')}>
      <div className={editing ? styles.rows : styles.grid}>
        {ABILITIES.map((ability) => {
          const score = character.abilityScores[ability];
          const proficient = character.saveProficiencies[ability];
          const abilityBonus = score === null ? null : abilityModifier(score);
          const check = rules?.checks[ability];
          const modifier = (
            <Stat
              label={t('sheet.modifier')}
              value={formatBonusIfKnown(abilityBonus)}
              roll={
                abilityBonus === null
                  ? null
                  : { kind: 'd20', roll: { kind: 'check', ability }, bonus: check?.bonus ?? abilityBonus, line: check?.text ?? null }
              }
            />
          );
          const saveRules = rules?.saves[ability];
          const shownSave = saveRules?.bonus ?? savingThrowBonusIfKnown(score, proficient, proficiencyBonus);
          const saveBonus = (
            <Stat
              label={proficient ? t('sheet.saveBonusProficient') : t('sheet.saveBonus')}
              value={formatBonusIfKnown(shownSave)}
              tags={saveRules?.tags ?? []}
              roll={shownSave === null ? null : { kind: 'd20', roll: { kind: 'save', ability }, bonus: shownSave, line: null }}
            />
          );
          const name = t(`abilities.${ability}`);
          const saveLine = saveRules !== undefined && (
            <DerivedLine
              text={saveRules.text}
              edited={saveRules.edited}
              name={t('automation.saveName', { ability: name })}
              onReset={
                editing
                  ? () => {
                      rules?.onResetSave(ability);
                    }
                  : undefined
              }
            />
          );
          const parts = rules?.parts[ability] ?? null;
          const scoreLine = rules !== null && (
            <DerivedLine
              text={
                editing && parts !== null
                  ? [parts, t('automation.parts.score', { value: formatNumberIfKnown(score) })].join(t('automation.separator'))
                  : parts
              }
              edited={rules.scoreEdited[ability]}
              name={t('automation.scoreName', { ability: name })}
              onReset={
                editing
                  ? () => {
                      rules.onResetScore(ability);
                    }
                  : undefined
              }
            />
          );

          if (!editing) {
            return (
              <div key={ability} role="group" aria-label={t(`abilities.${ability}`)} className={styles.card}>
                <span className={styles.legend} aria-hidden="true">
                  {t(`abilities.${ability}`)}
                </span>
                <Stat label={t('sheet.score')} value={formatNumberIfKnown(score)} heading="number" />
                {modifier}
                {saveBonus}
                {scoreLine}
                {saveLine}
              </div>
            );
          }
          return (
            <fieldset key={ability} className={styles.card}>
              <legend className={styles.legend}>{t(`abilities.${ability}`)}</legend>
              <div className={styles.fields}>
                <ValidatedField
                  numeric
                  commitOnBlur={rules !== null}
                  label={rules === null ? t('sheet.score') : t('automation.baseScore')}
                  savedText={rules === null ? formatNumberIfKnown(score) : String(rules.base[ability])}
                  parse={(text) => parseScore(text, ability)}
                  onValid={(value) => {
                    save({ field: 'abilityScore', ability, value });
                  }}
                />
                {modifier}
                {saveBonus}
              </div>
              {scoreLine}
              {saveChecks && (
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={proficient}
                    onChange={(event) => {
                      save({ field: 'saveProficiency', ability, value: event.target.checked });
                    }}
                  />
                  {t('sheet.saveProficiency')}
                </label>
              )}
              {saveChecks && saveLine}
            </fieldset>
          );
        })}
      </div>
      {rules?.advantages.map((line) => <DerivedLine key={line} text={line} edited={false} name={line} />)}
    </Section>
  );
}
