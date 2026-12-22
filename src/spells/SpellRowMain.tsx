import type { ReactElement, ReactNode } from 'react';
import { SpellMarks } from './SpellDetailsLine';
import type { SpellMark } from './spellView';
import styles from './SpellRowMain.module.scss';

interface SpellRowMainProps {
  badge: ReactNode;
  name: string;
  openRef: (element: HTMLButtonElement | null) => void;
  openLabel?: string;
  onOpen: () => void;
  marks: readonly SpellMark[];
  children?: ReactNode;
  details: ReactElement | null;
}

export function SpellRowMain({ badge, name, openRef, openLabel, onOpen, marks, children, details }: SpellRowMainProps) {
  return (
    <div className={styles.main}>
      <span className={styles.badge}>{badge}</span>
      <div className={styles.head}>
        <span className={styles.name}>
          <button ref={openRef} type="button" className={styles.open} aria-label={openLabel} onClick={onOpen}>
            <span className={styles.nameText}>{name}</span>
          </button>
        </span>
        <SpellMarks marks={marks} />
        {children}
      </div>
      {details !== null && <div className={styles.details}>{details}</div>}
    </div>
  );
}
