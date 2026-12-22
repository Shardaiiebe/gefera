import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { parsePointBuyBudgetField } from '@/domain/characterInput';
import type { Draft } from '@/domain/draft';
import { ABILITY_METHODS } from '@/rules/abilityMethods';
import { methodStatusText } from './creationText';
import type { SaveDraftChange } from './draftTypes';
import styles from './DraftSections.module.scss';

interface DraftAbilityMethodSectionProps {
  draft: Pick<Draft, 'abilityMethod' | 'pointBuyBudget' | 'abilityScores'>;
  save: SaveDraftChange;
}

export function DraftAbilityMethodSection({ draft, save }: DraftAbilityMethodSectionProps) {
  const { t } = useTranslation();
  const radioName = useId();

  return (
    <Section title={t('creation.abilityMethod')}>
      <div className={styles.method}>
        <fieldset className={styles.methodChoices}>
          <legend className={styles.hidden}>{t('creation.abilityMethod')}</legend>
          {ABILITY_METHODS.map((method) => (
            <label key={method} className={styles.methodChoice}>
              <input
                type="radio"
                name={radioName}
                value={method}
                checked={draft.abilityMethod === method}
                onChange={() => {
                  save({ field: 'abilityMethod', value: method });
                }}
              />
              {t(`creation.abilityMethods.${method}`)}
            </label>
          ))}
        </fieldset>
        {draft.abilityMethod === 'pointBuy' && (
          <ValidatedField
            numeric
            label={t('creation.pointBuyBudget')}
            savedText={String(draft.pointBuyBudget)}
            parse={(text) => parsePointBuyBudgetField(text, draft.abilityScores)}
            onValid={(value) => {
              save({ field: 'pointBuyBudget', value });
            }}
          />
        )}
        <p role="status" className={styles.methodStatus}>
          {methodStatusText(draft, t)}
        </p>
      </div>
    </Section>
  );
}
