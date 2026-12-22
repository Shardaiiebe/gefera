import { useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { parseNumberField, type FieldIssue } from '@/domain/characterInput';
import { PLAY_LIMITS, type Resource } from '@/domain/play';
import {
  blankResourceForm,
  firstResourceIssue,
  parseResourceForm,
  resourceFormFrom,
  withoutResourceIssue,
  type ResourceFields,
  type ResourceForm,
  type ResourceFormIssues,
  type ResourceFormTextField,
} from '@/domain/resourceInput';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import { RecoveryFields } from './RecoveryFields';
import styles from './ResourceDialog.module.scss';

interface ResourceDialogProps {
  resource: Resource | null;
  title: string;
  submitLabel: string;
  onCancel: () => void;
  onSave: (fields: ResourceFields) => void;
  onDelete?: () => Promise<void>;
}

export function ResourceDialog({ resource, title, submitLabel, onCancel, onSave, onDelete }: ResourceDialogProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<ResourceForm>(() =>
    resource === null ? blankResourceForm() : resourceFormFrom(resource),
  );
  const [issues, setIssues] = useState<ResourceFormIssues>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [backFromDelete, setBackFromDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const maxRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const shortRestRef = useRef<HTMLInputElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  // The delete confirm takes its own history entry, so Back returns to the form.
  const deleteView = useBackToClose(showForm);

  function change(patch: Partial<ResourceForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function changeText(field: ResourceFormTextField, value: string) {
    change({ [field]: value });
    setIssues((current) => withoutResourceIssue(current, field));
  }

  function submit() {
    const parsed = parseResourceForm(form);
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const first = firstResourceIssue(parsed.issues);
      if (first !== undefined) {
        const refs: Record<ResourceFormTextField, RefObject<HTMLInputElement | null>> = {
          name: nameRef,
          max: maxRef,
          amount: amountRef,
          shortRestAmount: shortRestRef,
        };
        refs[first].current?.focus();
      }
      return;
    }
    onSave(parsed.fields);
  }

  function showForm() {
    setBackFromDelete(true);
    setConfirmingDelete(false);
  }

  if (resource !== null && onDelete !== undefined && confirmingDelete) {
    return (
      <ConfirmDialog
        title={t('resources.deleteTitle', { name: resource.name })}
        message={t('resources.deleteForGood')}
        cancelLabel={t('actions.cancel')}
        actions={[
          {
            label: t('actions.delete'),
            kind: 'danger',
            onSelect: () => {
              void deleteView.close().then(onDelete);
            },
          },
        ]}
        onCancel={() => {
          showForm();
          void deleteView.close();
        }}
      />
    );
  }

  return (
    <FormDialog
      title={title}
      cancelLabel={t('actions.cancel')}
      submitLabel={submitLabel}
      {...(backFromDelete ? { initialFocus: deleteRef } : {})}
      extraAction={
        resource !== null &&
        onDelete !== undefined && (
          <button
            ref={deleteRef}
            type="button"
            className={styles.delete}
            onClick={() => {
              setConfirmingDelete(true);
              deleteView.open();
            }}
          >
            {t('actions.delete')}
          </button>
        )
      }
      onSubmit={submit}
      onCancel={onCancel}
    >
      <DialogField
        label={t('resources.form.name')}
        value={form.name}
        issue={issues.name}
        inputRef={nameRef}
        onChange={(value) => {
          changeText('name', value);
        }}
      />
      <DialogField
        label={t('resources.form.max')}
        value={form.max}
        issue={issues.max}
        inputMode="numeric"
        inputRef={maxRef}
        onChange={(value) => {
          changeText('max', value);
        }}
      />
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={form.pool}
          onChange={(event) => {
            change({ pool: event.target.checked });
          }}
        />
        {t('resources.form.pool')}
      </label>
      <RecoveryFields
        legend={t('resources.form.comesBack')}
        form={form}
        issues={issues}
        amountRef={amountRef}
        shortRestRef={shortRestRef}
        onChange={change}
        onChangeText={changeText}
      />
    </FormDialog>
  );
}

interface SourcedResourceDialogProps {
  resource: Resource;
  from: string;
  edited: boolean;
  onCancel: () => void;
  onSave: (max: number) => void;
  onReset: () => void;
}

// A resource from the rules: only its maximum can be overridden, and Reset goes back to the calculated one.
export function SourcedResourceDialog({ resource, from, edited, onCancel, onSave, onReset }: SourcedResourceDialogProps) {
  const { t } = useTranslation();
  const [max, setMax] = useState(String(resource.max));
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const maxRef = useRef<HTMLInputElement>(null);

  function submit() {
    const parsed = parseNumberField(max, PLAY_LIMITS.resourceMax);
    if (!parsed.ok) {
      setIssue(parsed.issue);
      maxRef.current?.focus();
      return;
    }
    onSave(parsed.value);
  }

  return (
    <FormDialog
      title={t('resources.editLabel', { name: resource.name })}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('actions.save')}
      extraAction={
        edited && (
          <button type="button" className={styles.reset} onClick={onReset}>
            {t('automation.reset')}
          </button>
        )
      }
      onSubmit={submit}
      onCancel={onCancel}
    >
      <p className={styles.from}>{t('automation.from', { source: from })}</p>
      <DialogField
        label={t('resources.form.max')}
        value={max}
        issue={issue}
        inputMode="numeric"
        inputRef={maxRef}
        onChange={(value) => {
          setMax(value);
          setIssue(undefined);
        }}
      />
    </FormDialog>
  );
}
