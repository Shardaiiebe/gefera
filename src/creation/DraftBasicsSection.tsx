import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { CHARACTER_LIMITS } from '@/domain/character';
import { parseOptionalNameField, parseTextField } from '@/domain/characterInput';
import type { Draft } from '@/domain/draft';
import type { SaveDraftChange } from './draftTypes';
import styles from './DraftSections.module.scss';

export function DraftBasicsSection({ draft, save }: { draft: Pick<Draft, 'name' | 'race'>; save: SaveDraftChange }) {
  const { t } = useTranslation();

  return (
    <Section title={t('sheet.basics')}>
      <div className={styles.fields}>
        <ValidatedField
          label={t('sheet.name')}
          savedText={draft.name}
          parse={parseOptionalNameField}
          onValid={(value) => {
            save({ field: 'name', value });
          }}
        />
        <ValidatedField
          label={t('sheet.race')}
          savedText={draft.race}
          parse={(text) => parseTextField(text, CHARACTER_LIMITS.raceMaxLength)}
          onValid={(value) => {
            save({ field: 'race', value });
          }}
        />
      </div>
    </Section>
  );
}
