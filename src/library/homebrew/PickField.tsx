import { useEffect, useId, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import type { FieldIssue } from '@/domain/characterInput';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import { useBackToClose } from '@/hooks/useBackToClose';
import type { Library } from '@/platform/storage/packs';
import { LibraryPagePickerDialog } from '../LibraryPickerDialog';
import styles from './homebrew.module.scss';

export interface PickerSpec {
  library: Library;
  title: string;
  types: readonly EntryType[];
  only?: (entry: LibraryEntry) => boolean;
}

interface PickButtonProps {
  label: string;
  describedBy?: string;
  disabled?: boolean;
  picker: PickerSpec;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  // Also given the button, so a refused pick can take focus.
  register?: (element: HTMLButtonElement | null) => void;
  onPick: (entry: LibraryEntry) => void;
}

// A button that opens the Library page's picker; a pick or Cancel closes it and focus returns here.
export function PickButton({ label, describedBy, disabled = false, picker, buttonRef, register, onPick }: PickButtonProps) {
  const ownRef = useRef<HTMLButtonElement>(null);
  const ref = buttonRef ?? ownRef;
  const focusButton = useRef(false);
  const dialog = useBackToClose(() => {
    focusButton.current = true;
  });

  useEffect(() => {
    if (register === undefined) {
      return;
    }
    register(ref.current);
    return () => {
      register(null);
    };
  });

  useEffect(() => {
    if (!focusButton.current) {
      return;
    }
    focusButton.current = false;
    ref.current?.focus();
  });

  function close() {
    focusButton.current = true;
    void dialog.close();
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={styles.button}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => {
          dialog.open();
        }}
      >
        {label}
      </button>
      {dialog.isOpen && (
        <LibraryPagePickerDialog
          library={picker.library}
          title={picker.title}
          types={picker.types}
          {...(picker.only === undefined ? {} : { only: picker.only })}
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

export function offers(picker: PickerSpec): boolean {
  return picker.library.entries.some((entry) => picker.types.includes(entry.type) && (picker.only?.(entry) ?? true));
}

interface PickFieldProps {
  label: string;
  // The picked entry's name, or null with nothing picked.
  name: string | null;
  picker: PickerSpec;
  // Shown instead of Pick while nothing is picked and there is nothing to pick.
  empty?: string;
  issue?: FieldIssue | undefined;
  register?: (element: HTMLButtonElement | null) => void;
  onPick: (entry: LibraryEntry) => void;
  onClear?: () => void;
}

export function PickField({ label, name, picker, empty, issue, register, onPick, onClear }: PickFieldProps) {
  const { t } = useTranslation();
  const labelId = useId();
  const errorId = useId();
  const pickRef = useRef<HTMLButtonElement>(null);
  const focusPick = useRef(false);

  useEffect(() => {
    if (focusPick.current) {
      focusPick.current = false;
      pickRef.current?.focus();
    }
  });

  return (
    <div className={styles.row}>
      <span id={labelId} className={styles.legend}>
        {label}
      </span>
      <div className={styles.picked}>
        <p className={styles.pickedName}>{name ?? t('library.homebrew.noneYet')}</p>
        {name === null && empty !== undefined && !offers(picker) ? (
          <p className={styles.none}>{empty}</p>
        ) : (
          <PickButton
            label={t(name === null ? 'library.homebrew.pick' : 'library.homebrew.change')}
            describedBy={issue === undefined ? labelId : `${labelId} ${errorId}`}
            picker={picker}
            buttonRef={pickRef}
            {...(register === undefined ? {} : { register })}
            onPick={onPick}
          />
        )}
        {name !== null && onClear !== undefined && (
          <button
            type="button"
            className={styles.button}
            aria-describedby={labelId}
            onClick={() => {
              focusPick.current = true;
              onClear();
            }}
          >
            {t('library.homebrew.clear')}
          </button>
        )}
      </div>
      {issue !== undefined && <FieldMessage id={errorId} issue={issue} />}
    </div>
  );
}
