import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import type { LevelRow } from '@/domain/homebrewForm';
import type { LibraryEntry } from '@/domain/pack';
import { ClassLevels } from './ClassLevels';
import { EntryText } from './EntryText';
import { entrySummary, entryTitle, sourceText, type NamedPack, type NameLookup } from './libraryView';
import styles from './EntryDialog.module.scss';

// Where focus starts when the dialog comes back: one of its buttons, or a level's Add feature.
export type EntryFocus = 'edit' | 'delete' | 'copy' | { level: number };

interface EntryDialogProps {
  entry: LibraryEntry;
  packs: readonly NamedPack[];
  ruleName: string | null;
  nameOf: NameLookup;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onCopy?: () => void;
  // A homebrew class's or subclass's levels.
  levels?: { rows: readonly LevelRow[]; onAddFeature: (level: number) => void };
  focus?: EntryFocus;
}

// Shown while mounted and closed by unmounting, like ConfirmDialog. Focus starts on the title, so a long entry
// opens at its top instead of scrolling down to Close.
export function EntryDialog({
  entry,
  packs,
  ruleName,
  nameOf,
  onClose,
  onEdit,
  onDelete,
  onCopy,
  levels,
  focus,
}: EntryDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const levelButtons = useRef(new Map<number, HTMLButtonElement>());
  const titleId = useId();
  const summaryId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
      if (typeof focus === 'object') {
        levelButtons.current.get(focus.level)?.focus();
        return;
      }
      const first = focus === 'edit' ? editRef : focus === 'delete' ? deleteRef : focus === 'copy' ? copyRef : titleRef;
      first.current?.focus();
    }
  }, [focus]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={summaryId}
      {...dismissHandlers(onClose)}
    >
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className={styles.title}>
        {entryTitle(entry)}
      </h2>
      <p id={summaryId} className={styles.summary}>
        {entrySummary(entry, t, nameOf)}
      </p>
      <p className={styles.source}>{sourceText(entry, packs, t)}</p>
      {ruleName !== null && <p className={styles.source}>{t('library.optionalRule', { name: ruleName })}</p>}
      <div className={styles.body}>
        <EntryText entry={entry} nameOf={nameOf} />
        {levels !== undefined && (
          <ClassLevels
            rows={levels.rows}
            register={(level, element) => {
              if (element === null) {
                levelButtons.current.delete(level);
              } else {
                levelButtons.current.set(level, element);
              }
            }}
            onAddFeature={levels.onAddFeature}
          />
        )}
      </div>
      <div className={styles.actions}>
        {onDelete !== undefined && (
          <button ref={deleteRef} type="button" className={styles.delete} onClick={onDelete}>
            {t('actions.delete')}
          </button>
        )}
        {onCopy !== undefined && (
          <button ref={copyRef} type="button" className={styles.edit} onClick={onCopy}>
            {t('library.homebrew.copy')}
          </button>
        )}
        {onEdit !== undefined && (
          <button ref={editRef} type="button" className={styles.edit} onClick={onEdit}>
            {t('library.homebrew.edit')}
          </button>
        )}
        <button type="button" className={styles.close} onClick={onClose}>
          {t('library.close')}
        </button>
      </div>
    </dialog>
  );
}
