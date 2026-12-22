export type LastInput = 'pointer' | 'keyboard';

export interface OutsideEvent {
  type: 'click' | 'focusin';
  inside: boolean;
  lastInput: LastInput;
}

// Focus moves on a press, before the tap lands, so only keyboard focus changes clear the line.
export function dismissesRefusal({ type, inside, lastInput }: OutsideEvent): boolean {
  if (inside) {
    return false;
  }
  return type === 'click' || lastInput === 'keyboard';
}
