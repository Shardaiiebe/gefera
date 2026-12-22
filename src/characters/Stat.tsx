import { Fragment } from 'react';
import { RollButton } from '@/dice/RollButton';
import type { SheetRoll } from '@/dice/sheetRolls';
import styles from './Stat.module.scss';

interface StatProps {
  label: string;
  value: string;
  heading?: 'name' | 'number';
  tags?: readonly string[];
  // The roll the value opens on a locked sheet; without one, or off the sheet, the value is text.
  roll?: SheetRoll | null;
}

export function Stat({ label, value, heading, tags = [], roll = null }: StatProps) {
  return (
    <dl className={heading ? [styles.stat, styles[heading]].join(' ') : styles.stat}>
      <div>
        <dt>{label}</dt>
        <dd>
          <RollButton text={value} request={roll} />
          {tags.map((tag) => (
            <Fragment key={tag}>
              {' '}
              <span className={styles.tag}>{tag}</span>
            </Fragment>
          ))}
        </dd>
      </div>
    </dl>
  );
}
