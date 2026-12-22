import type { ReactNode } from 'react';
import styles from './WithAction.module.scss';

// A field's input with an action beside it, such as a Roll that fills it.
export function WithAction({ action, children }: { action: ReactNode; children: ReactNode }) {
  return action === undefined ? (
    children
  ) : (
    <div className={styles.control}>
      {children}
      {action}
    </div>
  );
}
