import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { rolledLine } from './otherRollText';
import type { HistoryEntry } from './rollHistory';
import { RollStatus } from './RollOutcomeView';
import styles from './FillRoll.module.scss';

interface FillRollProps {
  // The accessible name, holding the visible "Roll": "Roll d8 hit dice".
  name: string;
  // Rolls and fills the field, or returns null when there is nothing to roll yet.
  onRoll: () => HistoryEntry | null;
  // Read out after the roll: "HP regained 19."
  after?: string;
}

// A Roll beside a field. The roll goes to the history and fills the field, which stays editable; what was rolled shows
// under it and is read out.
export function FillRoll({ name, onRoll, after }: FillRollProps) {
  const { t } = useTranslation();
  const [shown, setShown] = useState<HistoryEntry | null>(null);

  return (
    <>
      <button
        type="button"
        className={styles.roll}
        aria-label={name}
        onClick={() => {
          const entry = onRoll();
          if (entry !== null) {
            setShown(entry);
          }
        }}
      >
        {t('dice.roll')}
      </button>
      {shown !== null && <p className={styles.line}>{rolledLine(shown.label, shown.outcome, t)}</p>}
      <RollStatus roll={shown} after={after === undefined ? [] : [after]} />
    </>
  );
}
