import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { ConfirmDialog, type DialogAction } from './ConfirmDialog';

export interface ConfirmAction {
  label: string;
  kind: DialogAction['kind'];
  run: () => Promise<void>;
  // For an action that removes the button or leaves the page, so it can't be pressed again meanwhile.
  staysDisabled?: boolean;
}

interface ConfirmButtonProps {
  className: string | undefined;
  label?: string;
  disabled?: boolean;
  title: string;
  message?: string | readonly string[];
  actions: readonly ConfirmAction[];
  children: ReactNode;
}

export function ConfirmButton({
  className,
  label,
  disabled = false,
  title,
  message,
  actions,
  children,
}: ConfirmButtonProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [pending, setPending] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const dialog = useBackToClose(() => {
    returnFocus.current = true;
  });

  // The button only takes focus again once the dialog is gone and the button is enabled.
  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    buttonRef.current?.focus();
  });

  async function run(action: ConfirmAction) {
    setPending(true);
    await dialog.close();
    try {
      await action.run();
    } catch (error) {
      report(error);
      returnFocus.current = true;
      setPending(false);
      return;
    }
    if (action.staysDisabled !== true) {
      setPending(false);
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        {...(label === undefined ? {} : { 'aria-label': label })}
        disabled={disabled || pending}
        onClick={() => {
          dialog.open();
        }}
      >
        {children}
      </button>
      {dialog.isOpen && (
        <ConfirmDialog
          title={title}
          {...(message === undefined ? {} : { message })}
          cancelLabel={t('actions.cancel')}
          actions={actions.map((action) => ({
            label: action.label,
            kind: action.kind,
            onSelect: () => {
              void run(action);
            },
          }))}
          onCancel={() => {
            void dialog.close();
            returnFocus.current = true;
          }}
        />
      )}
    </>
  );
}
