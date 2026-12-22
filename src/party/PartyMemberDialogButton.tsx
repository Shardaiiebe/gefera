import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import { NAME_MAX_LENGTH } from '@/domain/name';
import { PARTY_LIMITS, type PartyMember, type PartyMemberFields } from '@/domain/party';
import {
  NO_PARTY_FORM_ISSUES,
  PARTY_FORM_FIELDS,
  parsePartyForm,
  partyFormText,
  type PartyFormField,
  type PartyFormIssues,
  type PartyFormText,
} from '@/domain/partyInput';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import styles from './PartyMemberDialogButton.module.scss';

interface PartyMemberDialogButtonProps {
  className: string | undefined;
  label?: string;
  title: string;
  submitLabel: string;
  member: PartyMember | null;
  save: (fields: PartyMemberFields) => Promise<unknown>;
  children: ReactNode;
}

type InputRefs = Partial<Record<PartyFormField, HTMLInputElement | null>>;

export function PartyMemberDialogButton({
  className,
  label,
  title,
  submitLabel,
  member,
  save,
  children,
}: PartyMemberDialogButtonProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [text, setText] = useState<PartyFormText>(() => partyFormText(member));
  const [issues, setIssues] = useState<PartyFormIssues>(NO_PARTY_FORM_ISSUES);
  const [pending, setPending] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRefs = useRef<InputRefs>({});
  const returnFocus = useRef(false);
  const keepFailedText = useRef(false);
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

  async function submit() {
    const parsed = parsePartyForm(text);
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const first = PARTY_FORM_FIELDS.find((field) => parsed.issues[field] !== null);
      if (first !== undefined) {
        inputRefs.current[first]?.focus();
      }
      return;
    }
    setPending(true);
    await dialog.close();
    try {
      await save(parsed.fields);
    } catch (error) {
      keepFailedText.current = true;
      report(error);
    }
    returnFocus.current = true;
    setPending(false);
  }

  function change(field: PartyFormField, value: string) {
    setText((current) => ({ ...current, [field]: value }));
    setIssues((current) => ({ ...current, [field]: null }));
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
          if (keepFailedText.current) {
            keepFailedText.current = false;
          } else {
            setText(partyFormText(member));
          }
          setIssues(NO_PARTY_FORM_ISSUES);
          dialog.open();
        }}
      >
        {children}
      </button>
      {dialog.isOpen && (
        <FormDialog
          title={title}
          cancelLabel={t('actions.cancel')}
          submitLabel={submitLabel}
          onSubmit={() => {
            void submit();
          }}
          onCancel={() => {
            void dialog.close();
            returnFocus.current = true;
          }}
        >
          <PartyMemberFormFields text={text} issues={issues} inputRefs={inputRefs} onChange={change} />
        </FormDialog>
      )}
    </>
  );
}

const TEXT_FIELDS = [
  { field: 'name', maxLength: NAME_MAX_LENGTH },
  { field: 'className', maxLength: PARTY_LIMITS.classNameMaxLength },
  { field: 'player', maxLength: PARTY_LIMITS.playerMaxLength },
] as const satisfies readonly { field: PartyFormField; maxLength: number }[];

const NUMBER_FIELDS = ['current', 'max', 'armorClass'] as const satisfies readonly PartyFormField[];

interface PartyMemberFormFieldsProps {
  text: PartyFormText;
  issues: PartyFormIssues;
  inputRefs: RefObject<InputRefs>;
  onChange: (field: PartyFormField, value: string) => void;
}

function PartyMemberFormFields({ text, issues, inputRefs, onChange }: PartyMemberFormFieldsProps) {
  const { t } = useTranslation();
  const hintId = useId();

  return (
    <>
      {TEXT_FIELDS.map(({ field, maxLength }) => (
        <DialogField
          key={field}
          label={t(`party.fields.${field}`)}
          value={text[field]}
          issue={issues[field]}
          maxLength={maxLength}
          inputRef={(element) => {
            inputRefs.current[field] = element;
          }}
          onChange={(value) => {
            onChange(field, value);
          }}
        />
      ))}
      <p id={hintId} className={styles.hint}>
        {t('party.unknownHint')}
      </p>
      <div className={styles.numbers}>
        {NUMBER_FIELDS.map((field) => (
          <DialogField
            key={field}
            label={t(`party.fields.${field}`)}
            value={text[field]}
            issue={issues[field]}
            inputMode="numeric"
            hintId={hintId}
            inputRef={(element) => {
              inputRefs.current[field] = element;
            }}
            onChange={(value) => {
              onChange(field, value);
            }}
          />
        ))}
      </div>
    </>
  );
}
