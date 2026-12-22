import { useEffect, useRef, type ReactNode } from 'react';
import { useBackToClose } from '@/hooks/useBackToClose';
import { DiceTray } from './DiceTray';

export function DiceButton({ className, children }: { className: string | undefined; children: ReactNode }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const tray = useBackToClose(() => {
    returnFocus.current = true;
  });

  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    buttonRef.current?.focus();
  });

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        aria-haspopup="dialog"
        onClick={() => {
          tray.open();
        }}
      >
        {children}
      </button>
      {tray.isOpen && (
        <DiceTray
          onClose={() => {
            returnFocus.current = true;
            void tray.close();
          }}
        />
      )}
    </>
  );
}
