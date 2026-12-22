import { useTranslation } from 'react-i18next';
import { stageCanvas } from './diceStage';
import type { DiceThrow } from './useDiceThrow';
import styles from './DiceArea.module.scss';

function attachStage(area: HTMLDivElement | null) {
  if (area !== null) {
    const canvas = stageCanvas();
    canvas.className = styles.canvas ?? '';
    area.prepend(canvas);
    area.scrollIntoView({ block: 'nearest' });
  }
}

// Where a dialog's dice land while its result waits, in place of that result. A tap settles them. The status line
// reads the result out, so the area is hidden from screen readers.
export function DiceArea({ dice, slot }: { dice: DiceThrow; slot: string }) {
  const { t } = useTranslation();
  const { pending } = dice;
  if (pending?.slot !== slot) {
    return null;
  }
  return (
    <div ref={attachStage} className={styles.area} aria-hidden="true" onClick={dice.settle}>
      {pending.more > 0 && <p className={styles.more}>{t('dice.more', { amount: pending.more })}</p>}
    </div>
  );
}
