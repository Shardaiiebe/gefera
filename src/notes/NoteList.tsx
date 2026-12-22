import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ListSection } from '@/components/ListSection';
import type { Note } from '@/domain/note';
import { localDateText } from '@/domain/noteInput';
import { newNoteAbout, noteIsEditable, subjectName, type NoteSubjectRecords } from '@/domain/noteSubjects';
import type { LiveValue } from '@/hooks/liveValueState';
import { useBackToClose } from '@/hooks/useBackToClose';
import { NoteDialog, type FixedSubject } from './NoteDialog';
import { NoteRow } from './NoteRow';
import {
  filterNotes,
  matchesFilter,
  noteDateText,
  noteListStatus,
  noteSubjectText,
  type NoteFilter,
} from './noteView';
import styles from './NoteList.module.scss';

interface NoteListProps {
  heading?: string;
  all?: { href: string; label: string };
  campaignId: string;
  notes: LiveValue<readonly Note[]>;
  subject: FixedSubject | null;
  records: NoteSubjectRecords;
  editable: boolean;
  filter: NoteFilter;
  emptyText: string;
  filters?: ReactNode;
}

interface DialogState {
  note: Note | null;
  today: string;
}

type FocusRequest = { kind: 'add' } | { kind: 'row'; id: string } | { kind: 'top' };

function openerOf(state: DialogState): FocusRequest {
  return state.note === null ? { kind: 'add' } : { kind: 'row', id: state.note.id };
}

export function NoteList({
  heading,
  all,
  campaignId,
  notes,
  subject,
  records,
  editable,
  filter,
  emptyText,
  filters,
}: NoteListProps) {
  const { t } = useTranslation();
  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const focusRequest = useRef<FocusRequest | null>(null);
  const dialog = useBackToClose(() => {
    if (dialogState !== null) {
      focusRequest.current = openerOf(dialogState);
    }
  });
  const shown = notes.status === 'ready' ? filterNotes(notes.value, filter) : [];

  useEffect(() => {
    const request = focusRequest.current;
    if (request === null) {
      return;
    }
    focusRequest.current = null;
    const row = request.kind === 'row' ? rows.current.get(request.id) : undefined;
    (row ?? (request.kind === 'add' ? addRef.current : (headingRef.current ?? addRef.current)))?.focus();
  });

  function register(id: string, element: HTMLButtonElement | null) {
    if (element === null) {
      rows.current.delete(id);
    } else {
      rows.current.set(id, element);
    }
  }

  function open(note: Note | null) {
    setDialogState({ note, today: localDateText(Date.now()) });
    dialog.open();
  }

  async function close(focus: FocusRequest) {
    focusRequest.current = focus;
    await dialog.close();
  }

  function detail(note: Note): string {
    const date = noteDateText(note, t);
    return subject === null
      ? [noteSubjectText(note.about, subjectName(note.about, records), t), date].join(t('notes.separator'))
      : date;
  }

  return (
    <>
      <ListSection
        {...(heading === undefined ? {} : { heading, headingRef })}
        {...(all === undefined ? {} : { all })}
        create={
          <>
            {editable && (
              <button
                ref={addRef}
                type="button"
                className={styles.add}
                {...(subject === null ? {} : { 'aria-label': t('notes.addAbout', { name: subject.name }) })}
                onClick={() => {
                  open(null);
                }}
              >
                {t('notes.add')}
              </button>
            )}
            {filters}
          </>
        }
        busy={notes.status === 'loading'}
        status={noteListStatus(notes.status === 'ready' ? { status: 'ready', value: shown } : notes, emptyText, t)}
      >
        {shown.map((note) => (
          <NoteRow
            key={note.id}
            note={note}
            detail={detail(note)}
            editable={editable && noteIsEditable(note, records)}
            register={register}
            onEdit={() => {
              open(note);
            }}
          />
        ))}
      </ListSection>
      {dialog.isOpen && dialogState !== null && (
        <NoteDialog
          campaignId={campaignId}
          note={dialogState.note}
          subject={subject}
          records={records}
          newAbout={newNoteAbout(filter === 'all' ? null : filter, records, dialogState.today)}
          today={dialogState.today}
          onCancel={() => {
            void close(openerOf(dialogState));
          }}
          onSaved={(about) =>
            close(
              dialogState.note === null
                ? { kind: 'add' }
                : matchesFilter(filter, about)
                  ? { kind: 'row', id: dialogState.note.id }
                  : { kind: 'top' },
            )
          }
          onDeleted={() => close({ kind: 'top' })}
        />
      )}
    </>
  );
}
