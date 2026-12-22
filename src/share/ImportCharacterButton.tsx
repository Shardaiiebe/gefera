import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { parseCharacterFile, type CharacterFile } from '@/domain/characterFile';
import type { ImportPlan } from '@/domain/characterImport';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { openTextFile } from '@/platform/files/textFiles';
import { planCharacterImport } from '@/platform/storage/characterShare';
import { ImportCharacterDialog } from './ImportCharacterDialog';
import { fileRefusalText } from './importView';
import styles from './ImportCharacterButton.module.scss';

interface ImportCharacterButtonProps {
  campaignId: string;
  // The list's other buttons, shown before Import character on the same line.
  children: ReactNode;
}

export function ImportCharacterButton({ campaignId, children }: ImportCharacterButtonProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [status, setStatus] = useState('');
  const [importing, setImporting] = useState<{ file: CharacterFile; plan: ImportPlan } | null>(null);
  const picking = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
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

  async function pick() {
    setStatus('');
    let text: string | null;
    try {
      text = await openTextFile();
    } catch (error) {
      report(error, 'errors.characterNotImported');
      return;
    }
    if (text === null) {
      return;
    }
    const parsed = parseCharacterFile(text);
    if (!parsed.ok) {
      setStatus(fileRefusalText(parsed.reason, t));
      return;
    }
    let plan: ImportPlan;
    try {
      plan = await planCharacterImport(parsed.file, campaignId);
    } catch (error) {
      report(error, 'errors.characterNotImported');
      return;
    }
    setImporting({ file: parsed.file, plan });
    dialog.open();
  }

  async function close() {
    returnFocus.current = true;
    await dialog.close();
  }

  return (
    <div className={styles.import}>
      <div className={styles.buttons}>
        {children}
        <button
          ref={buttonRef}
          type="button"
          className={styles.button}
          onClick={() => {
            if (picking.current) {
              return;
            }
            picking.current = true;
            void pick().finally(() => {
              picking.current = false;
            });
          }}
        >
          {t('share.import.button')}
        </button>
      </div>
      <p role="status" className={styles.status}>
        {status}
      </p>
      {dialog.isOpen && importing !== null && (
        <ImportCharacterDialog
          file={importing.file}
          plan={importing.plan}
          campaignId={campaignId}
          onCancel={() => {
            void close();
          }}
          onDone={(name) => {
            setStatus(t('share.import.imported', { name }));
            void close();
          }}
        />
      )}
    </div>
  );
}
