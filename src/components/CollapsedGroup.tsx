import { useId, useState, type ReactNode } from 'react';
import { DownArrowIcon } from './icons/icons';
import styles from './CollapsedGroup.module.scss';

export function CollapsedGroup({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <div className={styles.group}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        {label}
        <span className={styles.arrow}>
          <DownArrowIcon />
        </span>
      </button>
      <ul id={listId} className={styles.list} hidden={!open}>
        {children}
      </ul>
    </div>
  );
}
