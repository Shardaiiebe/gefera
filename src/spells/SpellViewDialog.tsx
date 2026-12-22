import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import type { SpellEntry } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { LibraryEntrySection } from '@/library/LibraryEntrySection';
import { SpellFacts } from './SpellFacts';
import type { SpellLineSource } from './spellLineText';
import { spellViewLine } from './spellView';
import styles from './SpellViewDialog.module.scss';

interface SpellViewDialogProps {
  spell: Spell;
  entry: SpellEntry | null;
  source: SpellLineSource | null;
  onClose: () => void;
}

// Shown while mounted and closed by unmounting, like EntryDialog. Focus starts on the title, so a long spell opens at
// its top instead of scrolling down to Close.
export function SpellViewDialog({ spell, entry, source, onClose }: SpellViewDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const lineId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
      titleRef.current?.focus();
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={lineId}
      {...dismissHandlers(onClose)}
    >
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className={styles.title}>
        {spell.name}
      </h2>
      <p id={lineId} className={styles.line}>
        {spellViewLine(spell.level, entry?.school ?? null, t)}
      </p>
      <div className={styles.body}>
        {entry !== null && <SpellFacts entry={entry} source={source} />}
        {spell.notes !== '' && <p className={styles.notes}>{spell.notes}</p>}
        {spell.libraryRef !== null && <LibraryEntrySection libraryRef={spell.libraryRef} />}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.close} onClick={onClose}>
          {t('library.close')}
        </button>
      </div>
    </dialog>
  );
}
