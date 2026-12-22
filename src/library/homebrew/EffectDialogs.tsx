import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import { FormDialog } from '@/components/FormDialog';
import {
  editableChoiceGroups,
  effectFormFields,
  effectMoreFields,
  moreFilled,
  parseEffectForm,
  spellLevelsIn,
  type ChoiceIds,
  type EffectChoice,
  type EffectField,
  type EffectForm,
  type EffectFormIssues,
} from '@/domain/effectForm';
import type { EffectJsonContext } from '@/domain/effectJson';
import type { Effect } from '@/domain/effects';
import type { HomebrewType } from '@/domain/homebrewForm';
import type { Library } from '@/platform/storage/packs';
import type { NameLookup } from '../libraryView';
import { EffectFields, type EffectScope } from './EffectFields';
import { EffectJsonField } from './EffectJsonField';
import type { OwnNamed } from './ReferenceField';
import styles from './effects.module.scss';

function useShowModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  return dialogRef;
}

// "What does it do?": every kind, only those of `kinds` when given, in groups. It sits on the body, as it opens
// from inside the editor's form.
export function EffectKindDialog({
  kinds: only,
  onPick,
  onCancel,
}: {
  kinds?: readonly EffectChoice[];
  onPick: (kind: EffectChoice) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const dialogRef = useShowModal();
  const titleId = useId();
  const messageId = useId();
  const groupId = useId();

  return createPortal(
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} aria-describedby={messageId} {...dismissHandlers(onCancel)}>
      <h2 id={titleId} className={styles.title}>
        {t('library.homebrew.effects.chooseTitle')}
      </h2>
      <p id={messageId} className={styles.message}>
        {t('library.homebrew.effects.chooseMessage')}
      </p>
      {editableChoiceGroups(only).map(({ group, kinds }) => (
        <section key={group} className={styles.group} aria-labelledby={`${groupId}-${group}`}>
          <h3 id={`${groupId}-${group}`} className={styles.groupTitle}>
            {t(`library.homebrew.effects.groups.${group}`)}
          </h3>
          <div className={styles.kinds}>
            {kinds.map((kind) => (
              <button
                key={kind}
                type="button"
                className={styles.kind}
                onClick={() => {
                  onPick(kind);
                }}
              >
                {t(`library.homebrew.effects.kinds.${kind}`)}
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          {t('actions.cancel')}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}

interface EffectFormDialogProps {
  initial: EffectForm;
  library: Library;
  packId: string;
  slug: string;
  entryType: HomebrewType;
  scope: EffectScope;
  nameOf: NameLookup;
  own: OwnNamed;
  choiceIds: ChoiceIds;
  // The kinds the group takes, every kind when left out.
  kinds?: readonly EffectChoice[];
  // The effect as the entry holds it, only for one it has already.
  saved?: Effect;
  onSave: (effect: Effect) => void;
  // Only for an effect the entry has already.
  onDelete?: () => void;
  onCancel: () => void;
}

// One effect's form; Save only hands back an effect the pack schema takes.
export function EffectFormDialog({
  initial,
  library,
  packId,
  slug,
  entryType,
  scope,
  nameOf,
  own,
  choiceIds,
  kinds,
  saved,
  onSave,
  onDelete,
  onCancel,
}: EffectFormDialogProps) {
  const { t } = useTranslation();
  const spellLevel = useMemo(() => spellLevelsIn(library.entries), [library.entries]);
  const [form, setForm] = useState(initial);
  const [issues, setIssues] = useState<EffectFormIssues>({});
  const [refused, setRefused] = useState(false);
  const [moreOpen, setMoreOpen] = useState(() => moreFilled(initial));
  const [formKey, setFormKey] = useState(0);
  const fields = useRef(new Map<EffectField, HTMLElement>());
  const focusField = useRef<EffectField | null>(null);

  useEffect(() => {
    const field = focusField.current;
    focusField.current = null;
    if (field !== null) {
      fields.current.get(field)?.focus();
    }
  });

  function register(field: EffectField) {
    return (element: HTMLElement | null) => {
      if (element === null) {
        fields.current.delete(field);
      } else {
        fields.current.set(field, element);
      }
    };
  }

  function change(next: EffectForm, cleared: readonly EffectField[] = []) {
    setForm(next);
    setRefused(false);
    if (cleared.length > 0) {
      setIssues((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !cleared.some((gone) => gone === field))));
    }
  }

  function replace(next: EffectForm) {
    setForm(next);
    setIssues({});
    setRefused(false);
    setFormKey((key) => key + 1);
  }

  function submit() {
    const parsed = parseEffectForm(form, choiceIds, spellLevel);
    if (parsed.ok) {
      onSave(parsed.effect);
      return;
    }
    setIssues(parsed.issues);
    setRefused(parsed.refused);
    const first = effectFormFields(form).find((field) => parsed.issues[field] !== undefined);
    if (first !== undefined && effectMoreFields(form).includes(first)) {
      setMoreOpen(true);
    }
    focusField.current = first ?? null;
  }

  const jsonContext: EffectJsonContext = {
    ids: choiceIds,
    spellLevel,
    entryType,
    ...(scope.featureOwner === undefined ? {} : { featureOwner: scope.featureOwner }),
    ...(kinds === undefined ? {} : { kinds }),
    ...(scope.noSaves === undefined ? {} : { noSaves: scope.noSaves }),
  };

  return (
    <FormDialog
      title={t(`library.homebrew.effects.kinds.${form.kind}`)}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('actions.save')}
      refusal={refused ? t('library.homebrew.effects.refused') : null}
      portal
      extraAction={
        onDelete !== undefined && (
          <button type="button" className={styles.secondary} onClick={onDelete}>
            {t('actions.delete')}
          </button>
        )
      }
      onSubmit={submit}
      onCancel={onCancel}
    >
      <EffectFields
        form={form}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        entryType={entryType}
        scope={scope}
        nameOf={nameOf}
        own={own}
        moreOpen={moreOpen}
        formKey={formKey}
        last={<EffectJsonField form={form} saved={saved} context={jsonContext} onApply={replace} />}
        register={register}
        onToggleMore={() => {
          setMoreOpen((open) => !open);
        }}
        onChange={change}
      />
    </FormDialog>
  );
}
