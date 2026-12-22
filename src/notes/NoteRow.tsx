import { useId } from 'react';
import type { Note } from '@/domain/note';
import { noteHeading } from './noteView';
import styles from './NoteRow.module.scss';

interface NoteRowProps {
  note: Note;
  detail: string;
  editable: boolean;
  register: (id: string, element: HTMLButtonElement | null) => void;
  onEdit: () => void;
}

export function NoteRow({ note, detail, editable, register, onEdit }: NoteRowProps) {
  const detailId = useId();
  const heading = noteHeading(note);

  return (
    <li className={editable ? styles.tappable : styles.row}>
      <div className={styles.text}>
        <span className={styles.heading}>
          {editable ? (
            <button
              ref={(element) => {
                register(note.id, element);
              }}
              type="button"
              className={styles.edit}
              aria-describedby={detailId}
              onClick={onEdit}
            >
              <span className={styles.clip}>{heading}</span>
            </button>
          ) : (
            <span className={styles.clip}>{heading}</span>
          )}
        </span>
        <span id={detailId} className={styles.detail}>
          {detail}
        </span>
      </div>
    </li>
  );
}
