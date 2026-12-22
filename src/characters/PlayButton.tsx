import type { ReactNode, Ref } from 'react';

interface PlayButtonProps {
  className: string | undefined;
  label?: string;
  off?: boolean;
  describedBy?: string;
  opensDialog?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  onPress: () => void;
  children: ReactNode;
}

// Off stays focusable, so running out does not drop focus while tapping.
export function PlayButton({
  className,
  label,
  off = false,
  describedBy,
  opensDialog = false,
  buttonRef,
  onPress,
  children,
}: PlayButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={className}
      {...(label === undefined ? {} : { 'aria-label': label })}
      {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
      aria-disabled={off ? true : undefined}
      aria-haspopup={opensDialog ? 'dialog' : undefined}
      onClick={() => {
        if (!off) {
          onPress();
        }
      }}
    >
      {children}
    </button>
  );
}
