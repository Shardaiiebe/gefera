import { useTranslation } from 'react-i18next';
import type { RolledPart, RollLabel, RollOutcome } from '@/rules/dice';
import { dieText, modifierPartText, valueGroups } from './diceView';
import type { HistoryEntry } from './rollHistory';
import { announcement, naturalText, rollCaption, splitsTotal } from './rollText';
import styles from './RollOutcomeView.module.scss';

function PartValues({ part, subtotal }: { part: RolledPart; subtotal: boolean }) {
  const { t } = useTranslation();
  const { result } = part;
  return (
    <ul className={styles.values}>
      {valueGroups(result).map((group) => (
        <li key={group.sides} className={styles.part}>
          {t('dice.valuesLabel', { die: dieText(group.sides, t) })}
          {group.dice.map((die, index) => (
            <span key={index}>
              {index > 0 ? ', ' : ' '}
              {die.kept ? (
                die.value
              ) : (
                <s className={styles.dropped}>
                  {die.value}
                  <span className={styles.hidden}> {t('dice.notCounted')}</span>
                </s>
              )}
            </span>
          ))}
        </li>
      ))}
      {result.spec.modifier !== 0 && <li className={styles.part}>{modifierPartText(result.spec.modifier, t)}</li>}
      {subtotal && part.type !== null && (
        <li className={styles.subtotal}>{t('dice.partTotal', { total: result.total, type: part.type })}</li>
      )}
    </ul>
  );
}

// The only drawing of a roll's outcome, for the tray and the sheet's roll dialogs alike.
export function RollOutcomeView({ label, outcome }: { label: RollLabel | null; outcome: RollOutcome }) {
  const { t } = useTranslation();
  const split = splitsTotal(outcome);
  const natural = naturalText(outcome, t);
  const totalLine = (
    <p className={styles.totalLine}>
      {split && <span className={styles.totalWord}>{t('dice.total')}</span>}
      <span className={styles.total}>{outcome.total}</span>
      {natural !== null && <span className={outcome.natural === 20 ? styles.natural20 : styles.natural1}>{natural}</span>}
      {outcome.critical && <span className={styles.critical}>{t('dice.critical')}</span>}
    </p>
  );
  return (
    <div className={styles.outcome}>
      <p className={styles.caption}>{rollCaption(label, outcome, t)}</p>
      {!split && totalLine}
      {outcome.parts.map((part, index) => (
        <PartValues key={index} part={part} subtotal={split} />
      ))}
      {split && totalLine}
    </div>
  );
}

const NO_LINES: readonly string[] = [];

// The hidden polite status that reads a roll out, then the lines `after` it. Kept on the page before the first roll so
// the first one is read too.
export function RollStatus({ roll, after = NO_LINES }: { roll: HistoryEntry | null; after?: readonly string[] }) {
  const { t } = useTranslation();
  return (
    <p role="status" className={styles.hidden}>
      {/* A new node each time, so the same result twice is read out again. */}
      {roll !== null && <span key={roll.id}>{[announcement(roll.label, roll.outcome, t), ...after].join(' ')}</span>}
    </p>
  );
}
