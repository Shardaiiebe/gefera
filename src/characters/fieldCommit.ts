import type { FieldIssue, FieldResult } from '@/domain/characterInput';
import { restoreOnInvalid } from './restoreOnInvalid';

export type CommitOn = 'typing' | 'blur';

export interface FieldState {
  draft: string | null;
  issue: FieldIssue | null;
}

export interface FieldRules<T> {
  commitOn: CommitOn;
  keepInvalid: boolean;
  parse: (text: string) => FieldResult<T>;
}

export interface FieldStep<T> {
  state: FieldState;
  commit: { value: T } | null;
}

export const IDLE: FieldState = { draft: null, issue: null };

export function typed<T>(text: string, { focusText, savedText }: { focusText: string; savedText: string }, rules: FieldRules<T>): FieldStep<T> {
  const result = rules.parse(text);
  if (result.ok) {
    return { state: { draft: text, issue: null }, commit: rules.commitOn === 'typing' ? { value: result.value } : null };
  }
  const state = { draft: text, issue: result.issue };
  if (rules.commitOn === 'blur' || rules.keepInvalid) {
    return { state, commit: null };
  }
  // Restores now rather than on blur: a closing or reloading page runs no blur and can't finish a write.
  const restore = restoreOnInvalid({ focusText, savedText });
  if (restore === null) {
    return { state, commit: null };
  }
  const restored = rules.parse(restore);
  return { state, commit: restored.ok ? { value: restored.value } : null };
}

export function left<T>(state: FieldState, savedText: string, rules: FieldRules<T>): FieldStep<T> {
  if (rules.commitOn === 'typing') {
    return { state: rules.keepInvalid && state.issue !== null ? state : IDLE, commit: null };
  }
  if (state.draft === null || state.draft === savedText) {
    return { state: IDLE, commit: null };
  }
  const result = rules.parse(state.draft);
  return { state: IDLE, commit: result.ok ? { value: result.value } : null };
}
