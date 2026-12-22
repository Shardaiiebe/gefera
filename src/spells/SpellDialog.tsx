import { useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { newId } from '@/domain/id';
import type { SpellEntry } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import {
  blankSpellForm,
  firstSpellIssue,
  parseSpellForm,
  SPELL_LEVEL_CHOICES,
  spellFormFrom,
  withoutSpellIssue,
  type SpellForm,
  type SpellFormIssues,
  type SpellFormTextField,
} from '@/domain/spellInput';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import { LibraryEntrySection } from '@/library/LibraryEntrySection';
import { PreparedOverDialog } from './PreparedOverDialog';
import { SpellFacts } from './SpellFacts';
import type { SpellLineSource } from './spellLineText';
import { countsForValue, type CountsForChoice } from './spellView';
import styles from './SpellDialog.module.scss';

type Confirm = { kind: 'delete' } | { kind: 'over'; spell: Spell; lines: string[] };

interface SpellDialogProps {
  spell: Spell | null;
  // A spell from the rules: the rules set its name and facts, so only Prepared and the notes are the player's.
  from: string | null;
  countsFor: readonly CountsForChoice[] | null;
  // The library spell the spell was copied from, and its numbers on a sheet filled in from the rules.
  entry: SpellEntry | null;
  source: SpellLineSource | null;
  // Why saving this spell is refused, or null.
  refusal: (spell: Spell) => string | null;
  // The lines of the classes saving this spell leaves over their maximum to prepare; empty saves without asking.
  overLines: (spell: Spell) => string[];
  onCancel: () => void;
  onSave: (spell: Spell) => Promise<void>;
  onDelete: (spell: Spell) => Promise<void>;
  onRemove: (() => Promise<void>) | null;
}

export function SpellDialog({ spell, from, countsFor, entry, source, refusal, overLines, onCancel, onSave, onDelete, onRemove }: SpellDialogProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<SpellForm>(() => (spell === null ? blankSpellForm() : spellFormFrom(spell)));
  const [issues, setIssues] = useState<SpellFormIssues>({});
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [returnFocus, setReturnFocus] = useState<RefObject<HTMLElement | null> | null>(null);
  const pending = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const preparedRef = useRef<HTMLInputElement>(null);
  const levelId = useId();
  const countsForId = useId();
  // A confirm takes its own history entry, so Back returns to the form.
  const confirmView = useBackToClose(showForm);

  function change(patch: Partial<SpellForm>) {
    setForm((current) => ({ ...current, ...patch }));
    setRefused(null);
  }

  function changeText(field: SpellFormTextField, value: string) {
    change({ [field]: value });
    setIssues((current) => withoutSpellIssue(current, field));
  }

  async function save() {
    if (pending.current) {
      return;
    }
    const parsed = parseSpellForm(form, spell ?? { id: newId(), libraryRef: null, source: null });
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const first = firstSpellIssue(parsed.issues);
      if (first !== undefined) {
        const refs: Record<SpellFormTextField, RefObject<HTMLElement | null>> = { name: nameRef, notes: notesRef };
        refs[first].current?.focus();
      }
      return;
    }
    const reason = refusal(parsed.spell);
    if (reason !== null) {
      setRefused(reason);
      return;
    }
    const lines = overLines(parsed.spell);
    if (lines.length > 0) {
      setConfirm({ kind: 'over', spell: parsed.spell, lines });
      confirmView.open();
      return;
    }
    pending.current = true;
    await onSave(parsed.spell);
  }

  async function saveOver(saved: Spell) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    await confirmView.close();
    await onSave(saved);
  }

  async function remove(target: Spell) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    await confirmView.close();
    await onDelete(target);
  }

  async function removeFromBook(remove: () => Promise<void>) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    await remove();
  }

  function showForm() {
    setReturnFocus(confirm?.kind === 'over' ? preparedRef : deleteRef);
    setConfirm(null);
  }

  if (confirm?.kind === 'over') {
    return (
      <PreparedOverDialog
        name={confirm.spell.name}
        lines={confirm.lines}
        onCancel={() => {
          showForm();
          void confirmView.close();
        }}
        onConfirm={() => {
          void saveOver(confirm.spell);
        }}
      />
    );
  }

  if (spell !== null && confirm?.kind === 'delete') {
    return (
      <ConfirmDialog
        title={t('spells.deleteTitle', { name: spell.name })}
        message={t('spells.deleteForGood')}
        cancelLabel={t('actions.cancel')}
        actions={[
          {
            label: t('actions.delete'),
            kind: 'danger',
            onSelect: () => {
              void remove(spell);
            },
          },
        ]}
        onCancel={() => {
          showForm();
          void confirmView.close();
        }}
      />
    );
  }

  return (
    <FormDialog
      title={spell === null ? t('spells.add') : t('spells.edit', { name: spell.name })}
      cancelLabel={t('actions.cancel')}
      submitLabel={spell === null ? t('actions.add') : t('actions.save')}
      refusal={refused}
      {...(returnFocus === null ? {} : { initialFocus: returnFocus })}
      extraAction={
        spell !== null &&
        (from === null ? (
          <button
            ref={deleteRef}
            type="button"
            className={styles.delete}
            onClick={() => {
              setConfirm({ kind: 'delete' });
              confirmView.open();
            }}
          >
            {t('actions.delete')}
          </button>
        ) : (
          onRemove !== null && (
            <button
              type="button"
              className={styles.delete}
              onClick={() => {
                void removeFromBook(onRemove);
              }}
            >
              {t('spells.removeFromBook')}
            </button>
          )
        ))
      }
      onSubmit={() => {
        void save();
      }}
      onCancel={onCancel}
    >
      {spell !== null && entry !== null && <SpellFacts entry={entry} source={source} />}
      {from !== null && <p className={styles.from}>{t('automation.from', { source: from })}</p>}
      {from === null && (
        <DialogField
          label={t('spells.form.name')}
          value={form.name}
          issue={issues.name}
          inputRef={nameRef}
          onChange={(value) => {
            changeText('name', value);
          }}
        />
      )}
      {from === null && (
        <div className={styles.field}>
          <label htmlFor={levelId} className={styles.label}>
            {t('spells.form.level')}
          </label>
          <select
            id={levelId}
            className={styles.select}
            value={form.level}
            onChange={(event) => {
              const level = SPELL_LEVEL_CHOICES.find((choice) => String(choice) === event.target.value);
              if (level !== undefined) {
                change({ level });
              }
            }}
          >
            {SPELL_LEVEL_CHOICES.map((level) => (
              <option key={level} value={level}>
                {level === 0 ? t('spells.form.cantrip') : t('spells.level', { level })}
              </option>
            ))}
          </select>
        </div>
      )}
      {from === null && form.level > 0 && (
        <Check
          label={t('spells.form.alwaysPrepared')}
          checked={form.alwaysPrepared}
          onChange={(alwaysPrepared) => {
            change({ alwaysPrepared });
          }}
        />
      )}
      {form.level > 0 && !form.alwaysPrepared && (
        <Check
          label={t('spells.form.prepared')}
          inputRef={preparedRef}
          checked={form.prepared}
          onChange={(prepared) => {
            change({ prepared });
          }}
        />
      )}
      {countsFor !== null && form.level > 0 && !form.alwaysPrepared && form.prepared && (
        <div className={styles.field}>
          <label htmlFor={countsForId} className={styles.label}>
            {t('spells.form.countsFor')}
          </label>
          <select
            id={countsForId}
            className={styles.select}
            value={countsForValue(form.countsFor, countsFor) ?? ''}
            onChange={(event) => {
              const choice = countsFor.find((each) => (each.value ?? '') === event.target.value);
              if (choice !== undefined) {
                change({ countsFor: choice.value });
              }
            }}
          >
            {countsFor.map((choice) => (
              <option key={choice.value ?? ''} value={choice.value ?? ''}>
                {choice.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {from === null && (
        <Check
          label={t('spells.form.concentration')}
          checked={form.concentration}
          onChange={(concentration) => {
            change({ concentration });
          }}
        />
      )}
      {from === null && (
        <Check
          label={t('spells.form.ritual')}
          checked={form.ritual}
          onChange={(ritual) => {
            change({ ritual });
          }}
        />
      )}
      <DialogField
        label={t('spells.form.notes')}
        value={form.notes}
        issue={issues.notes}
        textareaRef={notesRef}
        onChange={(value) => {
          changeText('notes', value);
        }}
      />
      {spell !== null && spell.libraryRef !== null &&<LibraryEntrySection libraryRef={spell.libraryRef} />}
    </FormDialog>
  );
}

function Check({
  label,
  inputRef,
  checked,
  onChange,
}: {
  label: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.check}>
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}
