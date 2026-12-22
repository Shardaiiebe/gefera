import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import { PencilIcon } from '@/components/icons/icons';
import type { FieldIssue } from '@/domain/characterInput';
import type { Companion } from '@/domain/companion';
import { NAME_MAX_LENGTH, parseName } from '@/domain/name';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import { renameCompanion } from '@/platform/storage/companions';
import { companionName } from './companionView';
import styles from './RenameCompanionButton.module.scss';

interface RenameCompanionButtonProps {
  companion: Companion;
  className: string | undefined;
  buttonRef: RefObject<HTMLButtonElement | null>;
}

// An empty name takes the nickname away, so the creature's own name shows.
export function RenameCompanionButton({ companion, className, buttonRef }: RenameCompanionButtonProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [issue, setIssue] = useState<FieldIssue | null>(null);
  const [pending, setPending] = useState(false);
  const returnFocus = useRef(false);
  const failedText = useRef<string | null>(null);
  const dialog = useBackToClose(() => {
    returnFocus.current = true;
  });
  const name = companionName(companion);

  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    buttonRef.current?.focus();
  });

  async function save() {
    let nickname = null;
    if (text.trim() !== '') {
      const parsed = parseName(text);
      if (!parsed.ok) {
        setIssue(parsed.reason === 'empty' ? { kind: 'empty' } : { kind: 'tooLong', max: NAME_MAX_LENGTH });
        inputRef.current?.focus();
        return;
      }
      nickname = parsed.name;
    }
    setPending(true);
    await dialog.close();
    try {
      await renameCompanion(companion.id, nickname);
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
        aria-label={t('companions.rename', { name })}
        disabled={pending}
        onClick={() => {
          setText(failedText.current ?? companion.nickname ?? '');
          failedText.current = null;
          setIssue(null);
          dialog.open();
        }}
      >
        <PencilIcon />
      </button>
      {dialog.isOpen && (
        <FormDialog
          title={t('companions.rename', { name })}
          cancelLabel={t('actions.cancel')}
          submitLabel={t('actions.save')}
          initialFocus={inputRef}
          onSubmit={() => {
            void save();
          }}
          onCancel={() => {
            returnFocus.current = true;
            void dialog.close();
          }}
        >
          <DialogField
            label={t('companions.nameField')}
            value={text}
            issue={issue}
            maxLength={NAME_MAX_LENGTH}
            hintId={hintId}
            inputRef={inputRef}
            onChange={(value) => {
              setText(value);
              setIssue(null);
            }}
          />
          <p id={hintId} className={styles.hint}>
            {t('companions.nameHint', { name: companion.creature.name })}
          </p>
        </FormDialog>
      )}
    </>
  );
}
