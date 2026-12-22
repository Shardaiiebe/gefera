import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { Character } from '@/domain/character';
import { parseCharacterFile, serializeCharacterFile } from '@/domain/characterFile';
import { characterShareData } from '@/domain/characterShare';
import { useReportError } from '@/errors/useReportError';
import { useLoaded } from '@/hooks/useLoaded';
import { coreProblem } from '@/library/libraryView';
import type { SaveResult } from '@/platform/files/download';
import { saveTextFile } from '@/platform/files/textFiles';
import { readCharacterForShare } from '@/platform/storage/characterShare';
import { sheetFileName } from '@/print/export/sheetExport';
import styles from './ExportCharacterDialog.module.scss';

export type ExportOutcome = Exclude<SaveResult, 'cancelled'>;

interface ExportCharacterDialogProps {
  character: Character;
  onCancel: () => void;
  onDone: (outcome: ExportOutcome) => void;
}

export function ExportCharacterDialog({ character, onCancel, onDone }: ExportCharacterDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const loaded = useLoaded(character.id, () => readCharacterForShare(character.id), coreProblem);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pending = useRef(false);
  const hintId = useId();
  const value = loaded.status === 'ready' && loaded.value.coreFailure === null ? loaded.value : null;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setMounted(true);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  async function exportCharacter() {
    if (pending.current || value === null) {
      return;
    }
    pending.current = true;
    let text: string;
    try {
      text = serializeCharacterFile(characterShareData(value, includeNotes), Date.now());
    } catch (error) {
      report(error, 'errors.characterNotExported');
      pending.current = false;
      return;
    }
    const checked = parseCharacterFile(text);
    if (!checked.ok) {
      report(new Error(`The character file was refused: ${checked.reason}.`), 'errors.characterNotExported');
      pending.current = false;
      return;
    }
    let result: SaveResult;
    try {
      result = await saveTextFile(sheetFileName(value.character.name, t('share.export.fileName'), 'json'), text);
    } catch (error) {
      report(error, 'errors.characterNotExported');
      pending.current = false;
      return;
    }
    if (result === 'cancelled') {
      pending.current = false;
      return;
    }
    onDone(result);
  }

  const status = !mounted
    ? ''
    : loaded.status === 'loading'
      ? t('share.export.loading')
      : value === null
        ? t('share.export.loadFailed')
        : '';
  const noteCount = value?.notes.length ?? 0;

  return (
    <FormDialog
      title={t('share.export.title', { name: character.name })}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('share.export.submit')}
      onSubmit={() => {
        void exportCharacter();
      }}
      onCancel={onCancel}
    >
      {noteCount > 0 && (
        <div>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={includeNotes}
              aria-describedby={hintId}
              onChange={(event) => {
                setIncludeNotes(event.target.checked);
              }}
            />
            {t('share.export.includeNotes')}
          </label>
          <p id={hintId} className={styles.hint}>
            {t('share.export.noteCount', { count: noteCount, name: character.name })}
          </p>
        </div>
      )}
      <p role="status" className={styles.status}>
        {status}
      </p>
    </FormDialog>
  );
}
