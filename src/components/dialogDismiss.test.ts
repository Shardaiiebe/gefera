import { describe, expect, it, vi } from 'vitest';
import { dismissHandlers } from './dialogDismiss';

function eventOn(target: object, currentTarget: object) {
  return {
    target: target as EventTarget,
    currentTarget: currentTarget as EventTarget & HTMLDialogElement,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  };
}

describe('dismissHandlers', () => {
  const inner = {};
  const outer = {};

  it('dismisses on its own cancel, keeps the dialog open natively and stops the event', () => {
    const dismiss = vi.fn();
    const event = eventOn(outer, outer);
    dismissHandlers(dismiss).onCancel(event);
    expect(dismiss).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
  });

  it('dismisses on its own close and stops the event', () => {
    const dismiss = vi.fn();
    const event = eventOn(outer, outer);
    dismissHandlers(dismiss).onClose(event);
    expect(dismiss).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
  });

  it('ignores the cancel and close of a dialog nested in it', () => {
    const dismiss = vi.fn();
    const handlers = dismissHandlers(dismiss);
    const cancel = eventOn(inner, outer);
    handlers.onCancel(cancel);
    handlers.onClose(eventOn(inner, outer));
    expect(dismiss).not.toHaveBeenCalled();
    expect(cancel.preventDefault).not.toHaveBeenCalled();
  });
});
