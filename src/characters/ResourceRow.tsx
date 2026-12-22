import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { FieldIssue } from '@/domain/characterInput';
import type { Resource } from '@/domain/play';
import { parseRegainForm, parseUseAmount, type RegainForm, type ResourceFields } from '@/domain/resourceInput';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import { resourceLeft } from '@/rules/resources';
import { ChoiceField } from './ChoiceField';
import { DerivedLine } from './DerivedLine';
import { FieldMessage } from './FieldMessage';
import { PlayButton } from './PlayButton';
import { initiativeBackText } from './playText';
import { ResourceDialog, SourcedResourceDialog } from './ResourceDialog';
import { ResourceLeft } from './ResourceLeft';
import styles from './ResourceRow.module.scss';

export type UseRefusal = 'notEnough' | 'invalidAmount';

export interface SourcedResource {
  from: string;
  edited: boolean;
  onMax: (max: number) => void;
  onReset: () => void;
}

interface ResourceRowProps {
  resource: Resource;
  playValues: boolean;
  editing: boolean;
  summary: string;
  sourced: SourcedResource | null;
  // A line used after a short rest spends it.
  afterShortRest: boolean;
  // What an initiative roll gives back with none left.
  initiativeBack: number | 'all' | null;
  onUse: (amount: number) => UseRefusal | null;
  onRegain: (amount: number | 'all') => void;
  onSave: (fields: ResourceFields) => void;
  onDelete: () => void;
}

export function ResourceRow({
  resource,
  playValues,
  editing,
  summary,
  sourced,
  afterShortRest,
  initiativeBack,
  onUse,
  onRegain,
  onSave,
  onDelete,
}: ResourceRowProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const regainRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<'regain' | 'edit' | null>(null);
  const [text, setText] = useState('');
  const [issue, setIssue] = useState<FieldIssue | null>(null);
  const [refusal, setRefusal] = useState<UseRefusal | null>(null);
  const regainDialog = useBackToClose(() => {
    focusAfter.current = 'regain';
  });
  const editDialog = useBackToClose(() => {
    focusAfter.current = 'edit';
  });
  const left = resourceLeft(resource);
  const { name } = resource;

  useEffect(() => {
    if (focusAfter.current === 'regain') {
      regainRef.current?.focus();
    } else if (focusAfter.current === 'edit') {
      editRef.current?.focus();
    }
    focusAfter.current = null;
  });

  function use() {
    let amount = 1;
    if (resource.pool) {
      const parsed = parseUseAmount(text, resource);
      if (!parsed.ok) {
        setIssue(parsed.issue);
        inputRef.current?.focus();
        return;
      }
      amount = parsed.value;
      setText('');
    }
    setIssue(null);
    setRefusal(onUse(amount));
  }

  async function closeRegain() {
    focusAfter.current = 'regain';
    await regainDialog.close();
  }

  async function closeEdit() {
    focusAfter.current = 'edit';
    await editDialog.close();
  }

  return (
    <li className={styles.row}>
      <div className={styles.line}>
        <span className={styles.name}>{name}</span>
        {playValues && (
          <div className={styles.actions}>
            {resource.pool && (
              <div className={styles.field}>
                <label htmlFor={inputId} className={styles.label}>
                  {t('resources.amount')}
                </label>
                <input
                  ref={inputRef}
                  id={inputId}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className={styles.input}
                  value={text}
                  aria-label={t('resources.amountLabel', { name })}
                  aria-invalid={issue !== null}
                  aria-describedby={issue === null ? undefined : errorId}
                  onChange={(event) => {
                    setText(event.target.value);
                    setIssue(null);
                    setRefusal(null);
                  }}
                />
              </div>
            )}
            <PlayButton
              className={styles.action}
              label={t('resources.useLabel', { name })}
              off={left === 0}
              onPress={use}
            >
              {t('resources.use')}
            </PlayButton>
            <PlayButton
              className={styles.action}
              label={t('resources.regainLabel', { name })}
              off={resource.used === 0}
              buttonRef={regainRef}
              onPress={() => {
                setRefusal(null);
                regainDialog.open();
              }}
            >
              {t('resources.regain')}
            </PlayButton>
            {editing && (
              <button
                ref={editRef}
                type="button"
                className={styles.action}
                aria-label={t('resources.editLabel', { name })}
                onClick={() => {
                  editDialog.open();
                }}
              >
                {t('resources.edit')}
              </button>
            )}
          </div>
        )}
      </div>
      <ResourceLeft left={left} max={resource.max} name={null} />
      {sourced !== null && (
        <DerivedLine text={t('automation.from', { source: sourced.from })} edited={sourced.edited} name={name} />
      )}
      {(editing || sourced !== null) && <p className={styles.summary}>{summary}</p>}
      {afterShortRest && <p className={styles.summary}>{t('resources.afterShortRest')}</p>}
      {initiativeBack !== null && <p className={styles.summary}>{initiativeBackText(initiativeBack, t)}</p>}
      {resource.pool && <FieldMessage id={errorId} issue={issue} />}
      <p role="status" className={styles.refusal}>
        {refusal !== null && t(`resources.refusals.${refusal}`)}
      </p>
      {regainDialog.isOpen && (
        <RegainDialog
          resource={resource}
          onCancel={() => {
            void closeRegain();
          }}
          onRegain={(amount) => {
            onRegain(amount);
            void closeRegain();
          }}
        />
      )}
      {editDialog.isOpen && sourced !== null && (
        <SourcedResourceDialog
          resource={resource}
          from={sourced.from}
          edited={sourced.edited}
          onCancel={() => {
            void closeEdit();
          }}
          onSave={(max) => {
            sourced.onMax(max);
            void closeEdit();
          }}
          onReset={() => {
            sourced.onReset();
            void closeEdit();
          }}
        />
      )}
      {editDialog.isOpen && sourced === null && (
        <ResourceDialog
          resource={resource}
          title={t('resources.editLabel', { name })}
          submitLabel={t('actions.save')}
          onCancel={() => {
            void closeEdit();
          }}
          onSave={(fields) => {
            onSave(fields);
            void closeEdit();
          }}
          onDelete={async () => {
            await editDialog.close();
            onDelete();
          }}
        />
      )}
    </li>
  );
}

export function UnlimitedRow({ name, from }: { name: string; from: string }) {
  const { t } = useTranslation();

  return (
    <li className={styles.row}>
      <div className={styles.line}>
        <span className={styles.name}>{name}</span>
      </div>
      <span className={styles.left}>{t('automation.unlimited')}</span>
      <DerivedLine text={t('automation.from', { source: from })} edited={false} name={name} />
    </li>
  );
}

type RegainChoice = 'all' | 'some';

const REGAIN_CHOICES: readonly RegainChoice[] = ['all', 'some'];

interface RegainDialogProps {
  resource: Resource;
  onCancel: () => void;
  onRegain: (amount: number | 'all') => void;
}

function RegainDialog({ resource, onCancel, onRegain }: RegainDialogProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<RegainForm>({ all: true, amount: '' });
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const amountRef = useRef<HTMLInputElement>(null);

  function submit() {
    const parsed = parseRegainForm(form, resource);
    if (!parsed.ok) {
      setIssue(parsed.issue);
      amountRef.current?.focus();
      return;
    }
    onRegain(parsed.value);
  }

  return (
    <FormDialog
      title={t('resources.regainLabel', { name: resource.name })}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('resources.regain')}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <ChoiceField
        legend={t('resources.howMuch')}
        choices={REGAIN_CHOICES}
        selected={form.all ? 'all' : 'some'}
        label={(choice) => t(choice === 'all' ? 'resources.regainAll' : 'resources.regainSome')}
        onSelect={(choice) => {
          setForm((current) => ({ ...current, all: choice === 'all' }));
          setIssue(undefined);
        }}
      />
      {!form.all && (
        <DialogField
          label={t('resources.regainAmount')}
          value={form.amount}
          issue={issue}
          inputMode="numeric"
          inputRef={amountRef}
          onChange={(amount) => {
            setForm((current) => ({ ...current, amount }));
            setIssue(undefined);
          }}
        />
      )}
    </FormDialog>
  );
}
