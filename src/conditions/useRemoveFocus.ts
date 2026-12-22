import { useEffect, useRef, type RefObject } from 'react';
import type { ConditionChip } from './conditionsView';

interface RemoveFocus {
  buttonRef: RefObject<HTMLButtonElement | null>;
  // Takes where focusAfterRemoval sends focus; with no chip left it goes to the Conditions button.
  removed: (next: ConditionChip | null) => void;
}

export function useRemoveFocus(chipsLeft: boolean): RemoveFocus {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusButton = useRef(false);

  // Waits for the saved conditions to come back without chips, which may be renders later on a page that saves async.
  useEffect(() => {
    if (!chipsLeft && focusButton.current) {
      focusButton.current = false;
      buttonRef.current?.focus();
    }
  }, [chipsLeft]);

  return {
    buttonRef,
    removed: (next) => {
      focusButton.current = next === null;
    },
  };
}
