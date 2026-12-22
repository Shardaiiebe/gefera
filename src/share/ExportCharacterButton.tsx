import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character } from '@/domain/character';
import { useBackToClose } from '@/hooks/useBackToClose';
import { ExportCharacterDialog, type ExportOutcome } from './ExportCharacterDialog';
import styles from './ExportCharacterButton.module.scss';

export function ExportCharacterButton({ character }: { character: Character }) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState<ExportOutcome | null>(null);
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
    <div className={styles.export}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        onClick={() => {
          setOutcome(null);
          dialog.open();
        }}
      >
        {t('share.export.button')}
      </button>
      <p role="status" className={styles.status}>
        {outcome !== null && t(outcome === 'saved' ? 'share.export.saved' : 'share.export.downloaded')}
      </p>
      {dialog.isOpen && (
        <ExportCharacterDialog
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
