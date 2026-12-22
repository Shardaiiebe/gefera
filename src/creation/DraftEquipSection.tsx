import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { startingArms } from '@/domain/draft';
import { withEquipAtStart } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import styles from './DraftBuild.module.scss';

export function DraftEquipSection({ build, rules, saveBuild }: BuildPartProps) {
  const { t } = useTranslation();

  return (
    <Section title={t('creation.parts.equip')}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('creationRules.equipAtStart')}</legend>
        <p className={styles.muted}>{t('creationRules.equipHint')}</p>
        <div className={styles.checks}>
          {startingArms(build, rules.library).map((arm) => (
            <label key={arm.key} className={styles.check}>
              <input
                type="checkbox"
                checked={arm.equipped}
                onChange={(event) => {
                  saveBuild(withEquipAtStart(build, arm.key, event.target.checked));
                }}
              />
              {arm.quantity > 1 ? t('creationRules.quantity', { name: arm.name, amount: arm.quantity }) : arm.name}
            </label>
          ))}
        </div>
      </fieldset>
    </Section>
  );
}
