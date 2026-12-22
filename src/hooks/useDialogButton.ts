import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useBackToClose } from './useBackToClose';

export interface DialogButton {
  buttonRef: RefObject<HTMLButtonElement | null>;
  isOpen: boolean;
  open: () => void;
  close: () => Promise<void>;
  // The dialog while open, in the body so it takes nothing from the button's styles.
  portal: (dialog: ReactNode) => ReactNode;
}

// A button that opens a dialog: Back closes it, and focus then returns to the button, or to what `returnTo` gives.
export function useDialogButton(returnTo?: () => HTMLElement | null): DialogButton {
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
    (returnTo === undefined ? buttonRef.current : returnTo())?.focus();
  });

  return {
    buttonRef,
    isOpen: dialog.isOpen,
    open: dialog.open,
    close: () => {
      returnFocus.current = true;
      return dialog.close();
    },
    portal: (node) => (dialog.isOpen ? createPortal(node, document.body) : null),
  };
}
