import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { LevelMilestone, LevelRow } from '@/domain/homebrewForm';
import styles from './ClassLevels.module.scss';

interface ClassLevelsProps {
  rows: readonly LevelRow[];
  register: (level: number, element: HTMLButtonElement | null) => void;
  onAddFeature: (level: number) => void;
}

// A homebrew class's or subclass's levels on its entry dialog, each with what it brings and Add feature.
export function ClassLevels({ rows, register, onAddFeature }: ClassLevelsProps) {
  const { t } = useTranslation();
  const headingId = useId();

  function milestoneText(milestone: LevelMilestone): string {
    switch (milestone.kind) {
      case 'subclass':
        return t('library.homebrew.levels.subclass', { title: milestone.title });
      case 'improvement':
        return t('library.homebrew.levels.improvement');
      case 'spellcasting':
        return t('library.homebrew.levels.spellcasting');
    }
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.heading}>
        {t('library.homebrew.levels.heading')}
      </h3>
      <ol className={styles.levels}>
        {rows.map(({ level, features, milestones }) => (
          <li key={level} className={styles.level}>
            <p className={styles.number}>{t('library.homebrew.levels.level', { level })}</p>
            {features.length + milestones.length > 0 && (
              <ul className={styles.lines}>
                {milestones.map((milestone) => (
                  <li key={milestone.kind} className={styles.milestone}>
                    {milestoneText(milestone)}
                  </li>
                ))}
                {features.map((feature) => (
                  <li key={feature.id}>{feature.entry.name}</li>
                ))}
              </ul>
            )}
            <button
              ref={(element) => {
                register(level, element);
              }}
              type="button"
              className={styles.add}
              aria-label={t('library.homebrew.levels.addFeatureLabel', { level })}
              onClick={() => {
                onAddFeature(level);
              }}
            >
              {t('library.homebrew.levels.addFeature')}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
