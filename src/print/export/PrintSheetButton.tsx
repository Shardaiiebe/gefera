import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character } from '@/domain/character';
import { useBackToClose } from '@/hooks/useBackToClose';
import { PrintSheetDialog } from './PrintSheetDialog';
import { printOutcomeText, type PrintOutcome } from './sheetExport';
import styles from './PrintSheetButton.module.scss';

export function PrintSheetButton({ character }: { character: Character }) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState<PrintOutcome | null>(null);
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

  async function close() {
    returnFocus.current = true;
    await dialog.close();
  }

  return (
    <div className={styles.print}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        onClick={() => {
          setOutcome(null);
          dialog.open();
        }}
      >
        {t('print.export.button')}
      </button>
      <p role="status" className={styles.status}>
        {outcome !== null && printOutcomeText(outcome, t)}
      </p>
      {dialog.isOpen && (
        <PrintSheetDialog
          character={character}
          onCancel={() => {
            void close();
          }}
          onDone={(done) => {
            setOutcome(done);
            void close();
          }}
        />
      )}
    </div>
  );
}
