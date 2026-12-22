import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import { ALLY_LIMITS, type Ally, type AllyFields } from '@/domain/ally';
import {
  addAttack,
  allyFormText,
  ATTACK_FORM_FIELDS,
  attackInput,
  canAddAttack,
  changeAttack,
  firstAllyFormIssue,
  NO_ALLY_FORM_ISSUES,
  parseAllyForm,
  removeAttack,
  type AllyFormField,
  type AllyFormInput,
  type AllyFormIssues,
  type AllyFormText,
  type AttackFormField,
} from '@/domain/allyInput';
import { NAME_MAX_LENGTH } from '@/domain/name';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import styles from './AllyDialogButton.module.scss';

interface AllyDialogButtonProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  className: string | undefined;
  label?: string;
  title: string;
  submitLabel: string;
  ally: Ally | null;
  save: (fields: AllyFields) => Promise<unknown>;
  children: ReactNode;
}

type InputElement = HTMLInputElement | HTMLTextAreaElement;

export function AllyDialogButton({
  buttonRef,
  className,
  label,
  title,
  submitLabel,
  ally,
  save,
  children,
}: AllyDialogButtonProps) {
  const report = useReportError();
  const [initialText, setInitialText] = useState<AllyFormText>(() => allyFormText(ally));
  const [pending, setPending] = useState(false);
  const returnFocus = useRef(false);
  const failedText = useRef<AllyFormText | null>(null);
  const dialog = useBackToClose(() => {
    returnFocus.current = true;
  });

  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    buttonRef.current?.focus();
  });

  async function submit(fields: AllyFields, text: AllyFormText) {
    setPending(true);
    await dialog.close();
    try {
      await save(fields);
    } catch (error) {
      failedText.current = text;
      report(error);
    }
    returnFocus.current = true;
    setPending(false);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        {...(label === undefined ? {} : { 'aria-label': label })}
        disabled={pending}
        onClick={() => {
          setInitialText(failedText.current ?? allyFormText(ally));
          failedText.current = null;
          dialog.open();
        }}
      >
        {children}
      </button>
      {dialog.isOpen && (
        <AllyFormDialog
          title={title}
          submitLabel={submitLabel}
          initialText={initialText}
          onSubmit={(fields, text) => {
            void submit(fields, text);
          }}
          onCancel={() => {
            void dialog.close();
            returnFocus.current = true;
          }}
        />
      )}
    </>
  );
}

interface AllyFormDialogProps {
  title: string;
  submitLabel: string;
  initialText: AllyFormText;
  onSubmit: (fields: AllyFields, text: AllyFormText) => void;
  onCancel: () => void;
}

// Shown while mounted, starting from `initialText` each time.
export function AllyFormDialog({ title, submitLabel, initialText, onSubmit, onCancel }: AllyFormDialogProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(initialText);
  const [issues, setIssues] = useState<AllyFormIssues>(NO_ALLY_FORM_ISSUES);
  const inputRefs = useRef<Partial<Record<AllyFormInput, InputElement | null>>>({});

  function registerInput(input: AllyFormInput, element: InputElement | null) {
    inputRefs.current[input] = element;
  }

  function submit() {
    const parsed = parseAllyForm(text);
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const first = firstAllyFormIssue(text, parsed.issues);
      if (first !== null) {
        inputRefs.current[first]?.focus();
      }
      return;
    }
    onSubmit(parsed.fields, text);
  }

  return (
    <FormDialog title={title} cancelLabel={t('actions.cancel')} submitLabel={submitLabel} onSubmit={submit} onCancel={onCancel}>
      <AllyFormFields
        text={text}
        issues={issues}
        registerInput={registerInput}
        onChange={(field, value) => {
          setText((current) => ({ ...current, [field]: value }));
          setIssues((current) => ({ ...current, fields: { ...current.fields, [field]: null } }));
        }}
        onAttacksChange={setText}
        onAttackIssueClear={(key, field) => {
          setIssues((current) => {
            const row = current.attacks[key];
            return row === undefined
              ? current
              : { ...current, attacks: { ...current.attacks, [key]: { ...row, [field]: null } } };
          });
        }}
      />
    </FormDialog>
  );
}

const WHOLE_NUMBER = { inputMode: 'numeric' } as const;
// A bonus keeps the full keyboard, since a numeric one may have no minus or plus.
const BONUS = { width: 'number' } as const;

const NUMBER_FIELDS = [
  { field: 'maxHitPoints', shape: WHOLE_NUMBER },
  { field: 'armorClass', shape: WHOLE_NUMBER },
  { field: 'initiativeBonus', shape: BONUS },
] as const satisfies readonly { field: AllyFormField; shape: typeof WHOLE_NUMBER | typeof BONUS }[];

interface AllyFormFieldsProps {
  text: AllyFormText;
  issues: AllyFormIssues;
  registerInput: (input: AllyFormInput, element: InputElement | null) => void;
  onChange: (field: AllyFormField, value: string) => void;
  onAttacksChange: (change: (current: AllyFormText) => AllyFormText) => void;
  onAttackIssueClear: (key: number, field: AttackFormField) => void;
}

function AllyFormFields({
  text,
  issues,
  registerInput,
  onChange,
  onAttacksChange,
  onAttackIssueClear,
}: AllyFormFieldsProps) {
  const { t } = useTranslation();
  const limitId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const focusAdd = useRef(false);
  const full = !canAddAttack(text);

  // The focused Remove button is gone after a removal, so focus moves to Add attack.
  useEffect(() => {
    if (!focusAdd.current) {
      return;
    }
    focusAdd.current = false;
    addRef.current?.focus();
  });

  return (
    <>
      <DialogField
        label={t('allies.fields.name')}
        value={text.name}
        issue={issues.fields.name}
        maxLength={NAME_MAX_LENGTH}
        inputRef={(element) => {
          registerInput('name', element);
        }}
        onChange={(value) => {
          onChange('name', value);
        }}
      />
      <div className={styles.numbers}>
        {NUMBER_FIELDS.map(({ field, shape }) => (
          <DialogField
            key={field}
            label={t(`allies.fields.${field}`)}
            value={text[field]}
            issue={issues.fields[field]}
            {...shape}
            inputRef={(element) => {
              registerInput(field, element);
            }}
            onChange={(value) => {
              onChange(field, value);
            }}
          />
        ))}
      </div>
      <DialogField
        label={t('allies.fields.speed')}
        value={text.speed}
        issue={issues.fields.speed}
        maxLength={ALLY_LIMITS.speedMaxLength}
        inputRef={(element) => {
          registerInput('speed', element);
        }}
        onChange={(value) => {
          onChange('speed', value);
        }}
      />
      <h3 className={styles.heading}>{t('allies.attacks')}</h3>
      {text.attacks.map((row, index) => {
        const number = index + 1;
        return (
          <fieldset key={row.key} className={styles.attack}>
            <legend className={styles.legend}>{t('allies.attackRow', { number })}</legend>
            {ATTACK_FORM_FIELDS.map((field) => (
              <DialogField
                key={field}
                label={t(`allies.attackFields.${field}`)}
                value={row[field]}
                issue={issues.attacks[row.key]?.[field]}
                {...(field === 'toHit'
                  ? BONUS
                  : {
                      maxLength: field === 'name' ? ALLY_LIMITS.attackNameMaxLength : ALLY_LIMITS.damageMaxLength,
                    })}
                inputRef={(element) => {
                  registerInput(attackInput(row.key, field), element);
                }}
                onChange={(value) => {
                  onAttacksChange((current) => changeAttack(current, row.key, field, value));
                  onAttackIssueClear(row.key, field);
                }}
              />
            ))}
            <button
              type="button"
              className={styles.remove}
              aria-label={t('allies.removeAttack', { number })}
              onClick={() => {
                focusAdd.current = true;
                onAttacksChange((current) => removeAttack(current, row.key));
              }}
            >
              {t('sheet.remove')}
            </button>
          </fieldset>
        );
      })}
      <div className={styles.add}>
        <button
          ref={addRef}
          type="button"
          className={styles.addButton}
          aria-disabled={full ? true : undefined}
          aria-describedby={full ? limitId : undefined}
          onClick={() => {
            if (!full) {
              onAttacksChange(addAttack);
            }
          }}
        >
          {t('allies.addAttack')}
        </button>
        {full && (
          <p id={limitId} className={styles.limit}>
            {t('sheet.entryLimit', { max: ALLY_LIMITS.attacksMax })}
          </p>
        )}
      </div>
      <DialogField
        label={t('allies.fields.about')}
        value={text.about}
        issue={issues.fields.about}
        maxLength={ALLY_LIMITS.aboutMaxLength}
        rows={4}
        textareaRef={(element) => {
          registerInput('about', element);
        }}
        onChange={(value) => {
          onChange('about', value);
        }}
      />
    </>
  );
}
