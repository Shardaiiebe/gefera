import type { HitPoints } from '@/domain/character';
import { hitPointShares } from './hitPointShares';
import styles from './HitPointBar.module.scss';

// The HP fields above already say these numbers, so the bar is hidden from screen readers.
export function HitPointBar({ hitPoints }: { hitPoints: HitPoints }) {
  const { current, temporary, max } = hitPoints;
  const shares = hitPointShares(current, temporary, max);

  return (
    <div className={styles.track} aria-hidden="true">
      {shares.current > 0 && <span className={styles.current} style={{ inlineSize: `${String(shares.current)}%` }} />}
      {shares.temporary > 0 && <span className={styles.temporary} style={{ inlineSize: `${String(shares.temporary)}%` }} />}
    </div>
  );
}
