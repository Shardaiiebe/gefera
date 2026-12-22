import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { parseMethodScoreField } from '@/domain/characterInput';
import { SelectField } from '@/library/SelectField';
import { ABILITIES, abilityModifier, type Ability } from '@/rules/abilities';
import type { AbilityPart } from '@/rules/derive';
import { formatBonus, formatNumberIfKnown } from '@/rules/format';
import { bonusPartText } from './creationText';
import { bonusHome, bonusMoveRefused, racialIds, withBonusTarget } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import styles from './DraftBuild.module.scss';

// The six fields hold the base scores; the bonuses show under the score they land on, a racial one with where it goes.
export function DraftBuildAbilitiesSection({ draft, build, sheet, rules, save, saveBuild }: BuildPartProps) {
  const { t } = useTranslation();
  const [refused, setRefused] = useState<string | null>(null);
  const choices = ABILITIES.map((ability) => ({ value: ability, label: t(`abilities.${ability}`) }));

  function move(part: AbilityPart, target: string) {
    const ability = ABILITIES.find((each) => each === target);
    const home = bonusHome(rules.library, part.key);
    if (ability === undefined || home === null) {
      return;
    }
    if (bonusMoveRefused(sheet, racialIds(build, rules.library), part.key, ability)) {
      setRefused(part.key);
      return;
    }
    setRefused(null);
    saveBuild(withBonusTarget(build, part.key, ability, home));
  }

  return (
    <Section title={t('sheet.abilities')}>
      <div className={styles.scores}>
        {ABILITIES.map((ability: Ability) => {
          const base = draft.abilityScores[ability];
          const score = sheet.abilityScores[ability];
          return (
            <div key={ability} className={styles.group}>
              <ValidatedField
                numeric
                label={t(`abilities.${ability}`)}
                savedText={formatNumberIfKnown(base)}
                parse={(text) => parseMethodScoreField(text, draft, draft.abilityScores, ability)}
                onValid={(value) => {
                  save({ field: 'abilityScore', ability, value });
                }}
              />
              {sheet.abilityBreakdown[ability].parts.map((part, index) =>
                part.movable ? (
                  <div key={`${part.key}:${String(index)}`}>
                    <SelectField
                      label={t('creationRules.bonusGoesTo', { bonus: bonusPartText(part) })}
                      value={ability}
                      choices={choices}
                      onChange={(target) => {
                        move(part, target);
                      }}
                    />
                    <p role="status" className={styles.refusal}>
                      {refused === part.key ? t('creationRules.bonusRefused') : ''}
                    </p>
                  </div>
                ) : (
                  <p key={`${part.key}:${String(index)}`} className={styles.muted}>
                    {bonusPartText(part)}
                  </p>
                ),
              )}
              {base !== null && (
                <p className={styles.total}>{t('creationRules.total', { score, modifier: formatBonus(abilityModifier(score)) })}</p>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}
