import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { FieldIssue } from '@/domain/characterInput';
import { parseHomebrewPackName } from '@/domain/homebrewPack';
import type { Name } from '@/domain/name';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';

interface HomebrewPackDialogProps {
  title: string;
  submitLabel: string;
  name: string;
  otherNames: readonly string[];
  save: (name: Name) => Promise<unknown>;
  onSaved: (name: Name) => Promise<void>;
  onCancel: () => void;
}

export function HomebrewPackDialog({
  title,
  submitLabel,
  name,
  otherNames,
  save,
  onSaved,
  onCancel,
}: HomebrewPackDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [text, setText] = useState(name);
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const pending = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit() {
    if (pending.current) {
      return;
    }
    const parsed = parseHomebrewPackName(text, otherNames);
    if (!parsed.ok) {
      setIssue(parsed.issue);
      inputRef.current?.focus();
      return;
    }
    pending.current = true;
    try {
      await save(parsed.value);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    await onSaved(parsed.value);
  }

  return (
    <FormDialog
      title={title}
      cancelLabel={t('actions.cancel')}
      submitLabel={submitLabel}
      onSubmit={() => {
        void submit();
      }}
      onCancel={onCancel}
    >
      <DialogField
        label={t('library.homebrew.packDialog.name')}
        value={text}
        issue={issue}
        inputRef={inputRef}
        onChange={(value) => {
          setText(value);
          setIssue(undefined);
        }}
      />
    </FormDialog>
  );
}
