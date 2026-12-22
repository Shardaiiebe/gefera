import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { FieldIssue } from '@/domain/characterInput';
import type { HomebrewPack, LibraryEntry } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { copyHomebrewEntry, type CopyHomebrewResult } from '@/platform/storage/packs';
import { entryTitle } from './libraryView';
import { SelectField } from './SelectField';
import styles from './HomebrewCopyDialog.module.scss';

interface HomebrewCopyDialogProps {
  entry: LibraryEntry;
  targets: readonly HomebrewPack[];
  onCancel: () => void;
  onCopied: (target: HomebrewPack) => Promise<void>;
}

export function HomebrewCopyDialog({ entry, targets, onCancel, onCopied }: HomebrewCopyDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '');
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const pending = useRef(false);
  const select = useRef<HTMLSelectElement>(null);
  const target = targets.find((pack) => pack.id === targetId) ?? targets[0];

  async function copy() {
    if (pending.current) {
      return;
    }
    if (target === undefined) {
      report(new Error('There is no other homebrew pack to copy to.'));
      return;
    }
    pending.current = true;
    let result: CopyHomebrewResult;
    try {
      result = await copyHomebrewEntry(entry.id, target.id);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    if (!result.ok) {
      setIssue({ kind: result.reason });
      select.current?.focus();
      pending.current = false;
      return;
    }
    await onCopied(target);
  }

  return (
    <FormDialog
      title={t('library.homebrew.copyDialog.title', { name: entryTitle(entry) })}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('library.homebrew.copyDialog.submit')}
      onSubmit={() => {
        void copy();
      }}
      onCancel={onCancel}
    >
      <p className={styles.message}>{t('library.homebrew.copyDialog.message')}</p>
      <SelectField
        label={t('library.homebrew.copyDialog.pack')}
        value={target?.id ?? ''}
        choices={targets.map((pack) => ({ value: pack.id, label: pack.name }))}
        issue={issue}
        selectRef={select}
        onChange={(id) => {
          setTargetId(id);
          setIssue(undefined);
        }}
      />
    </FormDialog>
  );
}
