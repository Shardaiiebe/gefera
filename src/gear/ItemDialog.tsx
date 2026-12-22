import { useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useOtherChange } from '@/characters/otherChange';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { COINS } from '@/domain/coins';
import { isBodyArmor, type Holder, type Item } from '@/domain/inventory';
import {
  blankItemForm,
  firstIssueField,
  itemFormFrom,
  parseItemForm,
  withoutIssue,
  type ItemForm,
  type ItemFormIssues,
  type ItemFormTextField,
} from '@/domain/itemInput';
import type { Note } from '@/domain/note';
import { localDateText } from '@/domain/noteInput';
import { NO_SUBJECTS } from '@/domain/noteSubjects';
import { useReportError } from '@/errors/useReportError';
import type { LiveValue } from '@/hooks/liveValueState';
import { useBackToClose } from '@/hooks/useBackToClose';
import { useLiveValue } from '@/hooks/useLiveValue';
import { LibraryEntrySection } from '@/library/LibraryEntrySection';
import { NoteDialog } from '@/notes/NoteDialog';
import { noteHeading, noteListStatus } from '@/notes/noteView';
import { createItem, deleteItem, updateItemFields } from '@/platform/storage/items';
import { watchNotesAbout } from '@/platform/storage/notes';
import { DialogField } from './DialogField';
import { GearFields } from './GearFields';
import {
  firstGearIssueField,
  gearFormFrom,
  parseGearForm,
  withoutGearIssue,
  type GearForm,
  type GearFormIssues,
  type GearFormTextField,
} from './gearForm';
import { useGearRules } from './gearLibrary';
import { waitsForRules, type GearOwner } from './gearView';
import styles from './ItemDialog.module.scss';

interface ItemDialogProps {
  item: Item | null;
  holder: Holder;
  title: string;
  owner: Pick<GearOwner, 'kind' | 'name'>;
  contentsCount: number;
  onCancel: () => void;
  onSaved: () => Promise<void>;
  onDeleted?: () => Promise<void>;
  notes?: LiveValue<readonly Note[]>;
}

// Which control takes focus when the item form comes back: Delete, a note, or Add note (null).
type FocusBack = { kind: 'delete' } | { kind: 'note'; id: string | null };

// Keeps the item's notes loaded while a note dialog takes the item dialog's place.
export function EditItemDialog(props: Omit<ItemDialogProps, 'item' | 'notes'> & { item: Item }) {
  const { item } = props;
  const [source] = useState(() => watchNotesAbout(item.campaignId, { kind: 'item', id: item.id }));
  const notes = useLiveValue(source);
  return <ItemDialog {...props} notes={notes} />;
}

export function ItemDialog({
  item,
  holder,
  title,
  owner,
  contentsCount,
  onCancel,
  onSaved,
  onDeleted,
  notes,
}: ItemDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const otherChange = useOtherChange();
  const rules = useGearRules();
  const { library } = rules;
  const deleteWaits = item !== null && waitsForRules(item, rules, 'other');
  const [form, setForm] = useState<ItemForm>(() => (item === null ? blankItemForm() : itemFormFrom(item)));
  const [issues, setIssues] = useState<ItemFormIssues>({});
  const [gearForm, setGearForm] = useState<GearForm>(() => gearFormFrom(item?.gear ?? null));
  const [gearIssues, setGearIssues] = useState<GearFormIssues>({});
  const [madeFor, setMadeFor] = useState<string[]>(() => [...(item?.madeFor ?? [])]);
  const gearRefs = useRef(new Map<GearFormTextField, HTMLInputElement>());
  const [refusal, setRefusal] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [focusBack, setFocusBack] = useState<FocusBack | null>(null);
  const [noteDialog, setNoteDialog] = useState<{ note: Note | null; today: string } | null>(null);
  const noteReturnRef = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const coinId = useId();
  // The note view and the delete confirm take their own history entry, so Back returns to the item form.
  const noteView = useBackToClose(() => {
    showFormFromNote(noteDialog?.note?.id ?? null);
  });
  const deleteView = useBackToClose(showFormFromDelete);
  const canBeContainer = (item?.holder ?? holder).kind !== 'container';

  function change(patch: Partial<ItemForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function changeText(field: ItemFormTextField, value: string) {
    change({ [field]: value });
    setIssues((current) => withoutIssue(current, field));
  }

  async function save() {
    if (pending.current) {
      return;
    }
    const parsed = parseItemForm(form);
    const gear = parseGearForm(gearForm);
    setIssues(parsed.ok ? {} : parsed.issues);
    setGearIssues(gear.ok ? {} : gear.issues);
    if (!parsed.ok) {
      const first = firstIssueField(parsed.issues);
      if (first !== undefined) {
        const refs: Record<ItemFormTextField, RefObject<HTMLElement | null>> = {
          name: nameRef,
          quantity: quantityRef,
          weight: weightRef,
          valueAmount: valueRef,
          notes: notesRef,
        };
        refs[first].current?.focus();
      }
      return;
    }
    if (!gear.ok) {
      const first = firstGearIssueField(gear.issues);
      if (first !== undefined) {
        gearRefs.current.get(first)?.focus();
      }
      return;
    }
    pending.current = true;
    setRefusal(null);
    const keptMadeFor = isBodyArmor(gear.gear) ? madeFor : [];
    try {
      if (item === null) {
        const created = await createItem(holder, parsed.fields, null, gear.gear, keptMadeFor);
        if (!created.ok) {
          setRefusal(t(`gear.refusals.${created.reason}`));
          pending.current = false;
          return;
        }
      } else {
        const updated = await updateItemFields(item.id, parsed.fields, gear.gear, keptMadeFor, library);
        if (!updated.ok) {
          setRefusal(t(`gear.refusals.${updated.reason}`));
          pending.current = false;
          return;
        }
      }
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    otherChange();
    await onSaved();
  }

  async function remove(target: Item) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    let deleted: Awaited<ReturnType<typeof deleteItem>>;
    try {
      deleted = await deleteItem(target.id, library);
    } catch (error) {
      report(error);
      backToForm();
      return;
    }
    if (!deleted.ok) {
      setRefusal(t(`gear.refusals.${deleted.reason}`));
      backToForm();
      return;
    }
    otherChange();
    await deleteView.close();
    await onDeleted?.();
  }

  function showFormFromDelete() {
    setFocusBack({ kind: 'delete' });
    setConfirmingDelete(false);
  }

  function backFromDelete() {
    showFormFromDelete();
    void deleteView.close();
  }

  function backToForm() {
    pending.current = false;
    backFromDelete();
  }

  function showFormFromNote(id: string | null) {
    setNoteDialog(null);
    setFocusBack({ kind: 'note', id });
  }

  function backFromNote(id: string | null): Promise<void> {
    showFormFromNote(id);
    return noteView.close();
  }

  if (item !== null && noteDialog !== null) {
    const about = { kind: 'item', id: item.id } as const;
    const openedId = noteDialog.note?.id ?? null;
    return (
      <NoteDialog
        campaignId={item.campaignId}
        note={noteDialog.note}
        subject={{ about, name: item.name }}
        records={NO_SUBJECTS}
        newAbout={about}
        today={noteDialog.today}
        onCancel={() => {
          void backFromNote(openedId);
        }}
        onSaved={() => backFromNote(openedId)}
        onDeleted={() => backFromNote(null)}
      />
    );
  }

  if (item !== null && confirmingDelete) {
    return (
      <ConfirmDialog
        title={t('gear.deleteTitle', { name: item.name })}
        message={[
          ...(item.isContainer && contentsCount > 0
            ? [t(owner.kind === 'place' ? 'gear.deleteContentsAt' : 'gear.deleteContents', { name: owner.name })]
            : []),
          t('gear.deleteNotes', { name: item.name }),
          t('gear.deleteForGood'),
        ]}
        cancelLabel={t('actions.cancel')}
        actions={[
          {
            label: t('actions.delete'),
            kind: 'danger',
            onSelect: () => {
              void remove(item);
            },
          },
        ]}
        onCancel={backFromDelete}
      />
    );
  }

  return (
    <FormDialog
      title={title}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('actions.save')}
      refusal={refusal}
      {...(focusBack === null ? {} : { initialFocus: focusBack.kind === 'delete' ? deleteRef : noteReturnRef })}
      extraAction={
        item !== null && (
          <button
            ref={deleteRef}
            type="button"
            className={styles.delete}
            aria-disabled={deleteWaits ? true : undefined}
            onClick={() => {
              if (deleteWaits) {
                setRefusal(t('gear.refusals.rulesLoading'));
                return;
              }
              setConfirmingDelete(true);
              deleteView.open();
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
      <DialogField
        label={t('gear.form.name')}
        value={form.name}
        issue={issues.name}
        inputRef={nameRef}
        onChange={(value) => {
          changeText('name', value);
        }}
      />
      <div className={styles.pair}>
        <DialogField
          label={t('gear.form.quantity')}
          value={form.quantity}
          issue={issues.quantity}
          inputMode="numeric"
          inputRef={quantityRef}
          onChange={(value) => {
            changeText('quantity', value);
          }}
        />
        <DialogField
          label={t('gear.form.weight')}
          value={form.weight}
          issue={issues.weight}
          inputMode="decimal"
          inputRef={weightRef}
          onChange={(value) => {
            changeText('weight', value);
          }}
        />
      </div>
      <div className={styles.pair}>
        <DialogField
          label={t('gear.form.valueAmount')}
          value={form.valueAmount}
          issue={issues.valueAmount}
          inputMode="numeric"
          inputRef={valueRef}
          onChange={(value) => {
            changeText('valueAmount', value);
          }}
        />
        <div className={styles.coin}>
          <label htmlFor={coinId} className={styles.label}>
            {t('gear.form.valueCoin')}
          </label>
          <select
            id={coinId}
            className={styles.select}
            value={form.valueCoin}
            onChange={(event) => {
              const coin = COINS.find((candidate) => candidate === event.target.value);
              if (coin !== undefined) {
                change({ valueCoin: coin });
              }
            }}
          >
            {COINS.map((coin) => (
              <option key={coin} value={coin}>
                {t(`gear.coinNames.${coin}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <DialogField
        label={t('gear.form.description')}
        value={form.notes}
        issue={issues.notes}
        textareaRef={notesRef}
        onChange={(value) => {
          changeText('notes', value);
        }}
      />
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={form.needsAttunement}
          onChange={(event) => {
            change({ needsAttunement: event.target.checked });
          }}
        />
        {t('gear.form.needsAttunement')}
      </label>
      {canBeContainer && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={form.isContainer}
            onChange={(event) => {
              change({ isContainer: event.target.checked });
              setIssues((current) => withoutIssue(current, 'quantity'));
            }}
          />
          {t('gear.form.isContainer')}
        </label>
      )}
      {form.isContainer && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={form.contentsWeightless}
            onChange={(event) => {
              change({ contentsWeightless: event.target.checked });
            }}
          />
          {t('gear.form.contentsWeightless')}
        </label>
      )}
      {item?.isContainer === true && !form.isContainer && contentsCount > 0 && (
        <p className={styles.hint}>{t('gear.form.contentsMove', { name: owner.name })}</p>
      )}
      <GearFields
        form={gearForm}
        issues={gearIssues}
        register={(field) => (element) => {
          if (element === null) {
            gearRefs.current.delete(field);
          } else {
            gearRefs.current.set(field, element);
          }
        }}
        onChange={(next, cleared) => {
          setGearForm(next);
          if (cleared !== undefined) {
            setGearIssues((current) => withoutGearIssue(current, cleared));
          }
        }}
        madeFor={{ offers: rules.madeFor, held: madeFor, onChange: setMadeFor }}
      />
      {item !== null && item.libraryRef !== null && <LibraryEntrySection libraryRef={item.libraryRef} />}
      {item !== null && notes !== undefined && (
        <ItemNotes
          name={item.name}
          notes={notes}
          returnId={focusBack?.kind === 'note' ? focusBack.id : undefined}
          returnRef={noteReturnRef}
          onOpen={(note) => {
            setNoteDialog({ note, today: localDateText(Date.now()) });
            noteView.open();
          }}
        />
      )}
    </FormDialog>
  );
}

interface ItemNotesProps {
  name: string;
  notes: LiveValue<readonly Note[]>;
  // The note whose button, or with null the Add note button, gets returnRef.
  returnId: string | null | undefined;
  returnRef: RefObject<HTMLButtonElement | null>;
  onOpen: (note: Note | null) => void;
}

function ItemNotes({ name, notes, returnId, returnRef, onOpen }: ItemNotesProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const status = noteListStatus(notes, t('notes.empty'), t);

  return (
    <section aria-labelledby={headingId} className={styles.notes}>
      <h3 id={headingId} className={styles.notesHeading}>
        {t('notes.itemNotes', { name })}
      </h3>
      {status !== null || notes.status !== 'ready' ? (
        <p className={styles.hint}>{status}</p>
      ) : (
        <ul className={styles.noteList}>
          {notes.value.map((note) => (
            <li key={note.id}>
              <button
                ref={returnId === note.id ? returnRef : undefined}
                type="button"
                className={styles.note}
                onClick={() => {
                  onOpen(note);
                }}
              >
                <span className={styles.clip}>{noteHeading(note)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        ref={returnId === null ? returnRef : undefined}
        type="button"
        className={styles.addNote}
        aria-label={t('notes.addAbout', { name })}
        onClick={() => {
          onOpen(null);
        }}
      >
        {t('notes.add')}
      </button>
    </section>
  );
}

