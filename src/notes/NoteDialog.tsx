import { useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import { useOtherChange } from '@/characters/otherChange';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import type { FieldIssue } from '@/domain/characterInput';
import type { Note, NoteAbout } from '@/domain/note';
import {
  firstNoteIssue,
  NOTE_KINDS,
  noteForm,
  parseNoteForm,
  type NoteForm,
  type NoteFormField,
  type NoteFormIssues,
  withoutNoteIssues,
} from '@/domain/noteInput';
import { aboutKinds, subjectChoices, withKind, type NoteSubjectRecords } from '@/domain/noteSubjects';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { createNote, deleteNote, updateNoteFields } from '@/platform/storage/notes';
import { choiceText } from './noteView';
import styles from './NoteDialog.module.scss';

export interface FixedSubject {
  about: NoteAbout;
  name: string;
}

interface NoteDialogProps {
  campaignId: string;
  note: Note | null;
  // On a thing's own page every note is about that thing, so there is nothing to choose.
  subject: FixedSubject | null;
  records: NoteSubjectRecords;
  newAbout: NoteAbout;
  today: string;
  onCancel: () => void;
  onSaved: (about: NoteAbout) => Promise<void>;
  onDeleted: () => Promise<void>;
}

export function NoteDialog({
  campaignId,
  note,
  subject,
  records,
  newAbout,
  today,
  onCancel,
  onSaved,
  onDeleted,
}: NoteDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const otherChange = useOtherChange();
  const [form, setForm] = useState<NoteForm>(() =>
    noteForm(note ?? { title: '', text: '', about: subject?.about ?? newAbout }, today),
  );
  const [issues, setIssues] = useState<NoteFormIssues>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [backFromDelete, setBackFromDelete] = useState(false);
  const pending = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLSelectElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const current = note?.about ?? null;
  const subjectKind = form.kind === 'campaign' || form.kind === 'session' ? null : form.kind;

  function change(field: Exclude<NoteFormField, 'subject'>, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setIssues((previous) => withoutNoteIssues(previous, [field]));
  }

  async function save() {
    if (pending.current) {
      return;
    }
    const parsed = parseNoteForm(form);
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const first = firstNoteIssue(parsed.issues);
      if (first !== undefined) {
        const refs: Record<NoteFormField, RefObject<HTMLElement | null>> = {
          title: titleRef,
          text: textRef,
          subject: subjectRef,
          date: dateRef,
        };
        refs[first].current?.focus();
      }
      return;
    }
    pending.current = true;
    const { title, text, about } = parsed.fields;
    try {
      if (note === null) {
        await createNote(campaignId, about, title, text);
      } else {
        await updateNoteFields(note.id, parsed.fields);
      }
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    otherChange();
    await onSaved(about);
  }

  async function remove(target: Note) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    try {
      await deleteNote(target.id);
    } catch (error) {
      report(error);
      pending.current = false;
      setBackFromDelete(true);
      setConfirmingDelete(false);
      return;
    }
    otherChange();
    await onDeleted();
  }

  if (note !== null && confirmingDelete) {
    return (
      <ConfirmDialog
        title={t('notes.deleteTitle')}
        message={t('gear.deleteForGood')}
        cancelLabel={t('actions.cancel')}
        actions={[
          {
            label: t('actions.delete'),
            kind: 'danger',
            onSelect: () => {
              void remove(note);
            },
          },
        ]}
        onCancel={() => {
          setBackFromDelete(true);
          setConfirmingDelete(false);
        }}
      />
    );
  }

  return (
    <FormDialog
      title={note === null ? t('notes.add') : t('notes.edit')}
      cancelLabel={t('actions.cancel')}
      submitLabel={note === null ? t('actions.add') : t('actions.save')}
      {...(backFromDelete ? { initialFocus: deleteRef } : {})}
      extraAction={
        note !== null && (
          <button
            ref={deleteRef}
            type="button"
            className={styles.delete}
            onClick={() => {
              setConfirmingDelete(true);
            }}
          >
            {t('actions.delete')}
          </button>
        )
      }
      onSubmit={() => {
        void save();
      }}
      onCancel={onCancel}
    >
      {subject !== null && <p className={styles.about}>{t('notes.aboutName', { name: subject.name })}</p>}
      <DialogField
        label={t('notes.form.title')}
        value={form.title}
        issue={issues.title}
        inputRef={titleRef}
        onChange={(value) => {
          change('title', value);
        }}
      />
      <DialogField
        label={t('notes.form.text')}
        value={form.text}
        issue={issues.text}
        textareaRef={textRef}
        rows={6}
        onChange={(value) => {
          change('text', value);
        }}
      />
      {subject === null && (
        <>
          <SelectField
            label={t('notes.form.about')}
            value={form.kind}
            options={aboutKinds(records, current).map((kind) => ({ value: kind, label: t(`notes.kinds.${kind}`) }))}
            issue={undefined}
            onChange={(value) => {
              const kind = NOTE_KINDS.find((candidate) => candidate === value);
              if (kind !== undefined) {
                setForm((previous) => withKind(previous, kind, records, current));
                setIssues((previous) => withoutNoteIssues(previous, ['subject', 'date']));
              }
            }}
          />
          {form.kind === 'session' && (
            <DialogField
              type="date"
              label={t('notes.form.date')}
              value={form.date}
              issue={issues.date}
              inputRef={dateRef}
              onChange={(value) => {
                change('date', value);
              }}
            />
          )}
          {subjectKind !== null && (
            <SelectField
              label={t(`notes.subjects.${subjectKind}`)}
              value={form.subjectId}
              options={subjectChoices(subjectKind, records, current).map((choice) => ({
                value: choice.id,
                label: choiceText(choice, t),
              }))}
              issue={issues.subject}
              selectRef={subjectRef}
              onChange={(value) => {
                setForm((previous) => ({ ...previous, subjectId: value }));
                setIssues((previous) => withoutNoteIssues(previous, ['subject']));
              }}
            />
          )}
        </>
      )}
    </FormDialog>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  issue: FieldIssue | undefined;
  selectRef?: RefObject<HTMLSelectElement | null>;
  onChange: (value: string) => void;
}

function SelectField({ label, value, options, issue, selectRef, onChange }: SelectFieldProps) {
  const selectId = useId();
  const errorId = useId();

  return (
    <div className={styles.field}>
      <label htmlFor={selectId} className={styles.label}>
        {label}
      </label>
      <select
        ref={selectRef}
        id={selectId}
        className={styles.select}
        value={value}
        aria-invalid={issue !== undefined}
        aria-describedby={issue === undefined ? undefined : errorId}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}
