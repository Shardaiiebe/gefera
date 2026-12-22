import { useEffect, useRef } from 'react';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import { useBackToClose } from '@/hooks/useBackToClose';
import { LibraryPickerDialog, type PickerNarrow } from '@/library/LibraryPickerDialog';
import styles from './DraftBuild.module.scss';

interface PickButtonProps {
  campaignId: string;
  label: string;
  title: string;
  types: readonly EntryType[];
  only?: (entry: LibraryEntry) => boolean;
  taken?: readonly string[];
  held?: (entry: LibraryEntry) => boolean;
  describedBy?: string;
  narrow?: PickerNarrow | undefined;
  onPick: (entry: LibraryEntry) => void;
}

// Opens the library picker; a pick or Cancel closes it and focus returns here.
export function PickButton({ campaignId, label, title, types, only, taken, held, describedBy, narrow, onPick }: PickButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusButton = useRef(false);
  const dialog = useBackToClose(() => {
    focusButton.current = true;
  });

  useEffect(() => {
    if (!focusButton.current) {
      return;
    }
    focusButton.current = false;
    buttonRef.current?.focus();
  });

  function close() {
    focusButton.current = true;
    void dialog.close();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-describedby={describedBy}
        onClick={() => {
          dialog.open();
        }}
      >
        {label}
      </button>
      {dialog.isOpen && (
        <LibraryPickerDialog
          campaignId={campaignId}
          title={title}
          types={types}
          filters={null}
          {...(only === undefined ? {} : { only })}
          {...(taken === undefined ? {} : { taken })}
          {...(held === undefined ? {} : { held })}
          refusal={null}
          narrow={narrow}
          onPick={(entry) => {
            onPick(entry);
            close();
          }}
          onCancel={close}
        />
      )}
    </>
  );
}
