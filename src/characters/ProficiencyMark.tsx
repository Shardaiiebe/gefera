import type { SkillProficiency } from '@/rules/skills';
import styles from './ProficiencyMark.module.scss';

export type MarkState = SkillProficiency | 'half';

export function ProficiencyMark({ state }: { state: MarkState }) {
  return (
    <svg className={styles.mark} viewBox="0 0 23 23" focusable="false" aria-hidden="true">
      <circle cx="15.5" cy="15.5" r="5.5" className={state === 'expertise' ? styles.filled : styles.back} />
      <circle cx="9" cy="9" r="9.2" className={styles.halo} />
      {state === 'half' && <path d="M9 2.5a6.5 6.5 0 0 0 0 13z" className={styles.ink} />}
      <circle cx="9" cy="9" r="6.5" className={state === 'proficient' || state === 'expertise' ? styles.filled : styles.line} />
    </svg>
  );
}
