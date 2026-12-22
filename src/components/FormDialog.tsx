'use client';

import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { dismissHandlers } from './dialogDismiss';
import styles from './FormDialog.module.scss';

interface FormDialogProps {
  title: string;
  cancelLabel: string;
  submitLabel: string;
  refusal?: string | null;
  initialFocus?: RefObject<HTMLElement | null>;
  extraAction?: ReactNode;
  // On the body, for a dialog opened from inside another dialog's form (lessons, 2026-12-06).
  portal?: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children: ReactNode;
}

// Shown while mounted and closed by unmounting, like ConfirmDialog.
export function FormDialog({
  title,
  cancelLabel,
  submitLabel,
  refusal,
  initialFocus,
  extraAction,
  portal = false,
  onSubmit,
  onCancel,
  children,
}: FormDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
      initialFocus?.current?.focus();
    }
  }, [initialFocus]);

  const dialog = (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      {...dismissHandlers(onCancel)}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onSubmit();
        }}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <div className={styles.fields}>{children}</div>
        {refusal !== undefined && (
          <p role="status" className={styles.refusal}>
            {refusal}
          </p>
        )}
        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={onCancel}>
            {cancelLabel}
          </button>
          {extraAction}
          <button type="submit" className={styles.main}>
            {submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );

  return portal ? createPortal(dialog, document.body) : dialog;
}
