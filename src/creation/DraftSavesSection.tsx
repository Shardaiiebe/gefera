import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import type { Draft } from '@/domain/draft';
import { ABILITIES, savingThrowBonusIfKnown } from '@/rules/abilities';
import { formatBonusIfKnown } from '@/rules/format';
import type { SaveDraftChange } from './draftTypes';
import styles from './DraftSections.module.scss';

interface DraftSavesSectionProps {
  draft: Pick<Draft, 'abilityScores' | 'saveProficiencies'>;
  proficiencyBonus: number | null;
  save: SaveDraftChange;
}

export function DraftSavesSection({ draft, proficiencyBonus, save }: DraftSavesSectionProps) {
  const { t } = useTranslation();

  return (
    <Section title={t('creation.saves')}>
      <ul className={styles.saves}>
        {ABILITIES.map((ability) => {
          const proficient = draft.saveProficiencies[ability];
          const bonus = savingThrowBonusIfKnown(draft.abilityScores[ability], proficient, proficiencyBonus);
          return (
            <li key={ability} className={styles.save}>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={proficient}
                  onChange={(event) => {
                    save({ field: 'saveProficiency', ability, value: event.target.checked });
                  }}
                />
                {t(`abilities.${ability}`)}
              </label>
              <span className={styles.bonus}>{formatBonusIfKnown(bonus)}</span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
