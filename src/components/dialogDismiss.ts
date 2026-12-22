import type { SyntheticEvent } from 'react';

type DialogEvent = Pick<SyntheticEvent<HTMLDialogElement>, 'target' | 'currentTarget' | 'preventDefault' | 'stopPropagation'>;

function ownEvent(event: DialogEvent): boolean {
  if (event.target !== event.currentTarget) {
    return false;
  }
  event.stopPropagation();
  return true;
}

// Escape and a native close call dismiss. React hands a nested dialog's cancel and close on to the dialogs around it
// in the component tree, portals included, so a dialog acts only on its own and stops them there.
export function dismissHandlers(dismiss: () => void) {
  return {
    onCancel: (event: DialogEvent) => {
      if (ownEvent(event)) {
        event.preventDefault();
        dismiss();
      }
    },
    onClose: (event: DialogEvent) => {
      if (ownEvent(event)) {
        dismiss();
      }
    },
  };
}
