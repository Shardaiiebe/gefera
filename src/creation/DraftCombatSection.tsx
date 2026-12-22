import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { CHARACTER_LIMITS } from '@/domain/character';
import { parseOptionalNumberField } from '@/domain/characterInput';
import type { Draft } from '@/domain/draft';
import { formatNumberIfKnown } from '@/rules/format';
import type { SaveDraftChange } from './draftTypes';
import styles from './DraftSections.module.scss';

interface DraftCombatSectionProps {
  draft: Pick<Draft, 'hitPoints' | 'armorClass' | 'speed'>;
  save: SaveDraftChange;
}

export function DraftCombatSection({ draft, save }: DraftCombatSectionProps) {
  const { t } = useTranslation();

  return (
    <Section title={t('sheet.combat')}>
      <div className={styles.combat}>
        <ValidatedField
          numeric
          label={t('sheet.hitPointsMax')}
          savedText={formatNumberIfKnown(draft.hitPoints.max)}
          parse={(text) => parseOptionalNumberField(text, CHARACTER_LIMITS.hitPoints.max)}
          onValid={(value) => {
            save({ field: 'hitPoints', part: 'max', value });
          }}
        />
        <ValidatedField
          numeric
          label={t('sheet.armorClass')}
          savedText={formatNumberIfKnown(draft.armorClass)}
          parse={(text) => parseOptionalNumberField(text, CHARACTER_LIMITS.armorClass)}
          onValid={(value) => {
            save({ field: 'armorClass', value });
          }}
        />
        <ValidatedField
          numeric
          label={t('sheet.speed')}
          savedText={formatNumberIfKnown(draft.speed)}
          parse={(text) => parseOptionalNumberField(text, CHARACTER_LIMITS.speed)}
          onValid={(value) => {
            save({ field: 'speed', value });
          }}
        />
      </div>
    </Section>
  );
}
