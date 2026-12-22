import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { backupFileName, parseBackup, serializeBackup, type BackupRejection } from '@/domain/backup';
import { useReportError } from '@/errors/useReportError';
import { openTextFile, saveTextFile } from '@/platform/files/textFiles';
import { importBackup, readAllForBackup } from '@/platform/storage/backup';
import styles from './BackupSection.module.scss';

type Outcome =
  | { kind: 'saved' | 'downloaded' }
  | { kind: 'imported'; added: number; updated: number }
  | { kind: 'rejected'; reason: BackupRejection };

export function BackupSection() {
  const { t } = useTranslation();
  const report = useReportError();
  const headingId = useId();
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function run(action: () => Promise<Outcome | null>) {
    setPending(true);
    setOutcome(null);
    try {
      setOutcome(await action());
    } catch (error) {
      report(error);
    } finally {
      setPending(false);
    }
  }

  async function exportBackup(): Promise<Outcome | null> {
    const data = await readAllForBackup();
    const now = Date.now();
    const result = await saveTextFile(backupFileName(now), serializeBackup(data, now));
    return result === 'cancelled' ? null : { kind: result };
  }

  async function pickAndImport() {
    let text: string | null;
    try {
      text = await openTextFile();
    } catch (error) {
      report(error);
      return;
    }
    if (text !== null) {
      await run(() => importText(text));
    }
  }

  async function importText(text: string): Promise<Outcome> {
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      return { kind: 'rejected', reason: parsed.reason };
    }
    return { kind: 'imported', ...(await importBackup(parsed.backup)) };
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {t('backup.heading')}
      </h2>
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          disabled={pending}
          onClick={() => {
            void run(exportBackup);
          }}
        >
          {t('backup.export')}
        </button>
        <button
          type="button"
          className={styles.button}
          disabled={pending}
          onClick={() => {
            void pickAndImport();
          }}
        >
          {t('backup.import')}
        </button>
      </div>
      <p role="status" className={styles.status}>
        {outcome?.kind === 'saved' && t('backup.saved')}
        {outcome?.kind === 'downloaded' && t('backup.downloaded')}
        {outcome?.kind === 'imported' &&
          (outcome.added === 0 && outcome.updated === 0
            ? t('backup.importedNothing')
            : t('backup.imported', { added: outcome.added, updated: outcome.updated }))}
        {outcome?.kind === 'rejected' &&
          (outcome.reason === 'invalid' ? t('backup.invalid') : t('backup.newerVersion'))}
      </p>
    </section>
  );
}
