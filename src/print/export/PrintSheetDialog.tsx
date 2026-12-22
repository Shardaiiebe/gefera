import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { Character } from '@/domain/character';
import { useReportError } from '@/errors/useReportError';
import { useLoaded } from '@/hooks/useLoaded';
import { coreProblem } from '@/library/libraryView';
import type { SaveResult } from '@/platform/files/download';
import { savePdfFile } from '@/platform/files/pdfFiles';
import { canPrintPdf, printPdf, type PrintResult } from '@/platform/files/pdfPrint';
import type { SheetPdf } from '../pdf/pdfRender';
import { buildPrintDocument } from '../printDocument';
import type { PrintPageId } from '../sheetModel';
import { loadSheet } from './loadSheet';
import {
  pageChoices,
  printJobName,
  sheetActions,
  sheetFailureKey,
  sheetFileName,
  sheetNotices,
  sheetOutcome,
  sheetPrintInput,
  type PrintOutcome,
  type SheetAction,
} from './sheetExport';
import styles from './PrintSheetDialog.module.scss';

interface PrintSheetDialogProps {
  character: Character;
  onCancel: () => void;
  onDone: (outcome: PrintOutcome) => void;
}

export function PrintSheetDialog({ character, onCancel, onDone }: PrintSheetDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const loaded = useLoaded(character.id, () => loadSheet(character), ({ library }) => coreProblem(library));
  const [picks, setPicks] = useState<PrintPageId[] | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [{ main, extra, hint }] = useState(() => sheetActions(canPrintPdf()));
  const pending = useRef(false);
  const open = useRef(true);
  const value = loaded.status === 'ready' ? loaded.value : null;

  useEffect(() => {
    open.current = true;
    const frame = requestAnimationFrame(() => {
      setMounted(true);
    });
    return () => {
      open.current = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  const prepared = useMemo(() => {
    if (value === null) {
      return null;
    }
    const input = sheetPrintInput(character, value.library.campaign, value, t);
    return { input, choices: pageChoices(input), notices: sheetNotices(input, value.library.packs) };
  }, [character, value, t]);
  const picked = picks ?? prepared?.choices.picked ?? [];

  function finish() {
    pending.current = false;
    setBusy(false);
  }

  async function makePdf(action: SheetAction) {
    if (pending.current || prepared === null) {
      return;
    }
    if (picked.length === 0) {
      setRefusal(t('print.export.noPages'));
      return;
    }
    pending.current = true;
    setBusy(true);
    setRefusal(null);
    let pdf: SheetPdf;
    try {
      const { makeSheetPdf } = await import('../pdf/sheetPdf');
      pdf = await makeSheetPdf(buildPrintDocument(prepared.input, { pages: picked }), prepared.notices);
    } catch (error) {
      report(error, 'errors.sheetNotMade');
      finish();
      return;
    }
    if (!open.current) {
      return;
    }
    const fileName = sheetFileName(character.name, t('print.export.fileName'), 'pdf');
    let result: SaveResult | PrintResult;
    try {
      result =
        action === 'save'
          ? await savePdfFile(fileName, pdf.bytes)
          : await printPdf(printJobName(character.name, fileName), fileName, pdf.bytes);
    } catch (error) {
      report(error, sheetFailureKey(action, error));
      finish();
      return;
    }
    const outcome = sheetOutcome(result, pdf);
    if (outcome === null) {
      finish();
      return;
    }
    onDone(outcome);
  }

  const status = !mounted
    ? ''
    : busy
      ? t('print.export.making')
      : loaded.status === 'loading'
        ? t('print.export.loading')
        : loaded.status === 'failed'
          ? t('print.export.loadFailed')
          : '';

  return (
    <FormDialog
      title={t('print.export.title')}
      cancelLabel={t('actions.cancel')}
      submitLabel={t(main.label)}
      refusal={refusal}
      extraAction={
        extra !== null && (
          <button
            type="button"
            className={styles.extra}
            onClick={() => {
              void makePdf(extra.action);
            }}
          >
            {t(extra.label)}
          </button>
        )
      }
      onSubmit={() => {
        void makePdf(main.action);
      }}
      onCancel={onCancel}
    >
      {prepared !== null && (
        <>
          <fieldset className={styles.choices} disabled={busy}>
            <legend className={styles.legend}>{t('print.export.pages')}</legend>
            <div className={styles.grid}>
              {prepared.choices.offered.map((page) => (
                <label key={page} className={styles.check}>
                  <input
                    type="checkbox"
                    checked={picked.includes(page)}
                    onChange={(event) => {
                      const on = event.target.checked;
                      setRefusal(null);
                      setPicks(on ? [...picked, page] : picked.filter((candidate) => candidate !== page));
                    }}
                  />
                  {t(`print.pages.${page}`)}
                </label>
              ))}
            </div>
          </fieldset>
          {hint && <p className={styles.hint}>{t('print.export.hint')}</p>}
        </>
      )}
      <p role="status" className={styles.status}>
        {status}
      </p>
    </FormDialog>
  );
}
