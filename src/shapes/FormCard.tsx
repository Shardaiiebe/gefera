import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { CreatureFacts, CreatureTraits } from '@/library/CreatureBlock';
import type { CreatureFactKey } from '@/library/creatureView';
import { creatureSummary } from '@/library/libraryView';
import type { FormView } from '@/rules/form';
import styles from './FormCard.module.scss';

// Shown elsewhere on the sheet, by the summary, or kept by the character in a form.
const SHOWN_ELSEWHERE: readonly CreatureFactKey[] = [
  'alignment',
  'armorClass',
  'hitPoints',
  'speed',
  'saves',
  'skills',
  'senses',
  'challenge',
  'proficiencyBonus',
];

// The creature of the form the character is in: its summary, the facts the sheet doesn't show and its traits.
export function FormCard({ form }: { form: Pick<FormView, 'name' | 'numbers'> }) {
  const { t } = useTranslation();
  const { creature, creatureType } = form.numbers;

  return (
    <Section title={t('forms.card', { name: form.name })}>
      <div className={styles.card}>
        <p className={styles.summary}>{creatureSummary({ ...creature, creatureType }, t)}</p>
        <CreatureFacts creature={creature} omit={SHOWN_ELSEWHERE} />
        <CreatureTraits traits={creature.traits} />
      </div>
    </Section>
  );
}
