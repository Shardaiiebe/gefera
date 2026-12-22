import { useTranslation } from 'react-i18next';
import type { Granted } from './draftBuild';
import styles from './DraftBuild.module.scss';

// What a race, class or background gives, read-only.
export function DraftGranted({ granted }: { granted: Granted }) {
  const { t } = useTranslation();
  const names = [
    ...granted.skills.map((skill) => t(`skills.${skill}`)),
    ...granted.names,
    ...granted.senses.map(({ sense, range }) => t('creationRules.sense', { sense: t(`creationRules.senses.${sense}`), range })),
  ];

  return names.length === 0 ? null : (
    <p className={styles.muted}>{t('creationRules.grants', { list: names.join(t('creationRules.listSeparator')) })}</p>
  );
}
