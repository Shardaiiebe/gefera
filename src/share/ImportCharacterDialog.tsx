import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { CharacterFile } from '@/domain/characterFile';
import type { ImportPlan } from '@/domain/characterImport';
import { HOMEBREW_PACKS_MAX } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { importCharacter, type CharacterImportResult } from '@/platform/storage/characterShare';
import { importLines } from './importView';
import styles from './ImportCharacterDialog.module.scss';

interface ImportCharacterDialogProps {
  file: CharacterFile;
  plan: ImportPlan;
  campaignId: string;
  onCancel: () => void;
  onDone: (name: string) => void;
}

export function ImportCharacterDialog({ file, plan, campaignId, onCancel, onDone }: ImportCharacterDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const pending = useRef(false);
  const packLimit = t('share.import.packLimit', { max: HOMEBREW_PACKS_MAX });
  const [refusal, setRefusal] = useState<string | null>(plan.ok ? null : packLimit);

  async function run() {
    if (pending.current) {
      return;
    }
    pending.current = true;
    let result: CharacterImportResult;
    try {
      result = await importCharacter(file, campaignId);
    } catch (error) {
      report(error, 'errors.characterNotImported');
      pending.current = false;
      return;
    }
    if (!result.ok) {
      setRefusal(packLimit);
      pending.current = false;
      return;
    }
    onDone(result.character.name);
  }

  return (
    <FormDialog
      title={t('share.import.title', { name: file.character.name })}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('share.import.submit')}
      refusal={refusal}
      onSubmit={() => {
        void run();
      }}
      onCancel={onCancel}
    >
      <div className={styles.lines}>
        {importLines(plan.facts, t).map((line, index) => (
          <p key={index} className={styles.line}>
            {line}
          </p>
        ))}
      </div>
    </FormDialog>
  );
}
