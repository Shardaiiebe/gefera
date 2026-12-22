import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import { PencilIcon } from '@/components/icons/icons';
import { parseNameField, type FieldIssue } from '@/domain/characterInput';
import type { Place } from '@/domain/place';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import { renamePlace } from '@/platform/storage/places';

interface RenamePlaceButtonProps {
  className: string | undefined;
  place: Place;
}

export function RenamePlaceButton({ className, place }: RenamePlaceButtonProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [text, setText] = useState(place.name);
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const pending = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef(false);
  const dialog = useBackToClose(() => {
    returnFocus.current = true;
  });
  const label = t('places.rename', { name: place.name });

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

  async function save() {
    if (pending.current) {
      return;
    }
    const parsed = parseNameField(text);
    if (!parsed.ok) {
      setIssue(parsed.issue);
      inputRef.current?.focus();
      return;
    }
    pending.current = true;
    try {
      await renamePlace(place.id, parsed.value);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    pending.current = false;
    await close();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        aria-label={label}
        onClick={() => {
          setText(place.name);
          setIssue(undefined);
          dialog.open();
        }}
      >
        <PencilIcon />
      </button>
      {dialog.isOpen && (
        <FormDialog
          title={label}
          cancelLabel={t('actions.cancel')}
          submitLabel={t('actions.save')}
          onSubmit={() => {
            void save();
          }}
          onCancel={() => {
            void close();
          }}
        >
          <DialogField
            label={t('places.name')}
            value={text}
            issue={issue}
            inputRef={inputRef}
            onChange={(value) => {
              setText(value);
              setIssue(undefined);
            }}
          />
        </FormDialog>
      )}
    </>
  );
}
