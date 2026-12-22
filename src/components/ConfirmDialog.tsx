'use client';

import { useEffect, useId, useRef } from 'react';
import { dismissHandlers } from './dialogDismiss';
import styles from './ConfirmDialog.module.scss';

export interface DialogAction {
  label: string;
  kind: 'danger' | 'secondary' | 'main';
  onSelect: () => void;
}

interface ConfirmDialogProps {
  title: string;
  message?: string | readonly string[];
  cancelLabel: string;
  actions: readonly DialogAction[];
  onCancel: () => void;
}

// Shown while mounted and closed by unmounting, so the parent's state stays the only source of truth.
export function ConfirmDialog({ title, message, cancelLabel, actions, onCancel }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();
  const lines = message === undefined ? [] : typeof message === 'string' ? [message] : message;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={lines.length === 0 ? undefined : messageId}
      {...dismissHandlers(onCancel)}
    >
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      {lines.length > 0 && (
        <div id={messageId} className={styles.message}>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      <div className={styles.actions}>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {cancelLabel}
        </button>
        {actions.map((action) => (
          <button key={action.label} type="button" className={styles[action.kind]} onClick={action.onSelect}>
            {action.label}
          </button>
        ))}
      </div>
    </dialog>
  );
}
