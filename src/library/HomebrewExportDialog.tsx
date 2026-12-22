import { useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import {
  exportFormFor,
  firstExportIssue,
  homebrewPack,
  packIdFromName,
  parseExportForm,
  withoutExportIssue,
  type ExportForm,
  type ExportFormField,
  type ExportFormIssues,
} from '@/domain/homebrewExport';
import type { HomebrewPack, LibraryEntry } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { saveTextFile } from '@/platform/files/textFiles';

interface HomebrewExportDialogProps {
  pack: HomebrewPack;
  entries: readonly LibraryEntry[];
  onCancel: () => void;
  onDone: () => Promise<void>;
}

export function HomebrewExportDialog({ pack, entries, onCancel, onDone }: HomebrewExportDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [form, setForm] = useState<ExportForm>(() =>
    exportFormFor(pack.name, t('library.homebrew.exportDialog.defaultLicence')),
  );
  const [idEdited, setIdEdited] = useState(false);
  const [issues, setIssues] = useState<ExportFormIssues>({});
  const pending = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const attributionRef = useRef<HTMLInputElement>(null);
  const licenceRef = useRef<HTMLInputElement>(null);

  function changeText(field: ExportFormField, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setIssues((current) => withoutExportIssue(current, field));
  }

  async function exportPack() {
    if (pending.current) {
      return;
    }
    const parsed = parseExportForm(form);
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const first = firstExportIssue(parsed.issues);
      if (first !== undefined) {
        const refs: Record<ExportFormField, RefObject<HTMLInputElement | null>> = {
          name: nameRef,
          id: idRef,
          attribution: attributionRef,
          licence: licenceRef,
        };
        refs[first].current?.focus();
      }
      return;
    }
    pending.current = true;
    const text = JSON.stringify(homebrewPack(entries, parsed.fields, Date.now()), null, 2);
    const checked = parsePack(text);
    if (!checked.ok) {
      report(new Error(`The homebrew pack was refused: ${checked.reason}.`), 'errors.homebrewNotExported');
      pending.current = false;
      return;
    }
    let result: Awaited<ReturnType<typeof saveTextFile>>;
    try {
      result = await saveTextFile(`${parsed.fields.id}.json`, text);
    } catch (error) {
      report(error, 'errors.homebrewNotExported');
      pending.current = false;
      return;
    }
    if (result === 'cancelled') {
      pending.current = false;
      return;
    }
    await onDone();
  }

  return (
    <FormDialog
      title={t('library.homebrew.exportDialog.title', { name: pack.name })}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('library.homebrew.exportDialog.submit')}
      onSubmit={() => {
        void exportPack();
      }}
      onCancel={onCancel}
    >
      <DialogField
        label={t('library.homebrew.exportDialog.name')}
        value={form.name}
        issue={issues.name}
        inputRef={nameRef}
        onChange={(value) => {
          changeText('name', value);
          if (!idEdited) {
            changeText('id', packIdFromName(value));
          }
        }}
      />
      <DialogField
        label={t('library.homebrew.exportDialog.id')}
        value={form.id}
        issue={issues.id}
        inputRef={idRef}
        onChange={(value) => {
          setIdEdited(true);
          changeText('id', value);
        }}
      />
      <DialogField
        label={t('library.homebrew.exportDialog.attribution')}
        value={form.attribution}
        issue={issues.attribution}
        inputRef={attributionRef}
        onChange={(value) => {
          changeText('attribution', value);
        }}
      />
      <DialogField
        label={t('library.homebrew.exportDialog.licence')}
        value={form.licence}
        issue={issues.licence}
        inputRef={licenceRef}
        onChange={(value) => {
          changeText('licence', value);
        }}
      />
    </FormDialog>
  );
}
