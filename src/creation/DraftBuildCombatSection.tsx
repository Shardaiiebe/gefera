import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { CHARACTER_LIMITS } from '@/domain/character';
import { parseOptionalNumberField } from '@/domain/characterInput';
import { startLevelOf } from '@/domain/draft';
import { abilityModifier } from '@/rules/abilities';
import { formatNumberIfKnown } from '@/rules/format';
import { armorClassFormula, hitPointsFormula } from './creationText';
import { draftSheet } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import styles from './DraftBuild.module.scss';

// An empty field takes the rules' value; a number entered here is kept instead, as an edited value. Above level 1 the
// level-ups add HP, so Max HP has no field.
export function DraftBuildCombatSection({ draft, build, rules, save }: BuildPartProps) {
  const { t } = useTranslation();
  const calculated = draftSheet({ ...draft, hitPoints: { max: null }, armorClass: null, speed: null }, build, rules.library);
  const constitution = abilityModifier(calculated.abilityScores.con);

  return (
    <Section title={t('sheet.combat')}>
      <div className={styles.group}>
        <p className={styles.muted}>{t('creationRules.combatHint')}</p>
        <div className={styles.fields}>
          {startLevelOf(build) === 1 ? (
            <>
              <ValidatedField
                numeric
                label={t('sheet.hitPointsMax')}
                savedText={formatNumberIfKnown(draft.hitPoints.max)}
                parse={(text) => parseOptionalNumberField(text, CHARACTER_LIMITS.hitPoints.max)}
                onValid={(value) => {
                  save({ field: 'hitPoints', part: 'max', value });
                }}
              />
              <p className={styles.muted}>
                {t('creationRules.fromRules', {
                  value: calculated.maxHitPoints.value,
                  formula: hitPointsFormula(calculated.maxHitPoints.value, calculated.maxHitPoints.parts, constitution, t),
                })}
              </p>
            </>
          ) : (
            <p className={styles.muted}>{t('creationRules.hitPointsLevelUps')}</p>
          )}
          <ValidatedField
            numeric
            label={t('sheet.armorClass')}
            savedText={formatNumberIfKnown(draft.armorClass)}
            parse={(text) => parseOptionalNumberField(text, CHARACTER_LIMITS.armorClass)}
            onValid={(value) => {
              save({ field: 'armorClass', value });
            }}
          />
          <p className={styles.muted}>
            {t('creationRules.fromRules', { value: calculated.armorClass.value, formula: armorClassFormula(calculated.armorClass.parts, t) })}
          </p>
          <ValidatedField
            numeric
            label={t('sheet.speed')}
            savedText={formatNumberIfKnown(draft.speed)}
            parse={(text) => parseOptionalNumberField(text, CHARACTER_LIMITS.speed)}
            onValid={(value) => {
              save({ field: 'speed', value });
            }}
          />
          <p className={styles.muted}>{t('creationRules.fromRulesPlain', { value: calculated.speed.value })}</p>
        </div>
      </div>
    </Section>
  );
}
