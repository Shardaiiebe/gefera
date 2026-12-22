import { describe, expect, it } from 'vitest';
import { applyChange } from '@/domain/applyChange';
import { CHARACTER_LIMITS } from '@/domain/character';
import { parseNumberField, parseTextField } from '@/domain/characterInput';
import { materialize } from '@/rules/materialize';
import { testLibrary, veylan, veylanItems } from '@/rules/testLibrary';
import { automatedChange } from './automatedChange';
import { IDLE, left, typed, type FieldRules, type FieldState } from './fieldCommit';

const maxHitPoints = (text: string) => parseNumberField(text, CHARACTER_LIMITS.hitPoints.max);
const onBlur: FieldRules<number> = { commitOn: 'blur', keepInvalid: false, parse: maxHitPoints };
const onTyping: FieldRules<number> = { commitOn: 'typing', keepInvalid: false, parse: maxHitPoints };
const details: FieldRules<string> = { commitOn: 'typing', keepInvalid: true, parse: (text) => parseTextField(text, 5) };

function typeAll<T>(texts: readonly string[], savedText: string, rules: FieldRules<T>): { state: FieldState; commits: T[] } {
  let state = IDLE;
  const commits: T[] = [];
  for (const text of texts) {
    const step = typed(text, { focusText: savedText, savedText }, rules);
    state = step.state;
    if (step.commit !== null) {
      commits.push(step.commit.value);
    }
  }
  return { state, commits };
}

describe('a field that commits on blur', () => {
  it('saves nothing while typing and the typed value once on leaving', () => {
    const { state, commits } = typeAll(['3', '', '3', '35'], '31', onBlur);
    expect(commits).toEqual([]);
    expect(state).toEqual({ draft: '35', issue: null });
    expect(left(state, '31', onBlur)).toEqual({ state: IDLE, commit: { value: 35 } });
  });

  it('shows the range message while typing and goes back to the saved value on leaving with an invalid value', () => {
    const { state } = typeAll(['-'], '31', onBlur);
    expect(state.issue).toEqual({ kind: 'range', min: CHARACTER_LIMITS.hitPoints.max.min, max: CHARACTER_LIMITS.hitPoints.max.max });
    expect(left(state, '31', onBlur)).toEqual({ state: IDLE, commit: null });
  });

  it('saves nothing when the text is the saved one or was never changed', () => {
    expect(left({ draft: '31', issue: null }, '31', onBlur).commit).toBeNull();
    expect(left(IDLE, '31', onBlur).commit).toBeNull();
  });

  it('keeps full hit points full when Max HP is typed over on an automated character', () => {
    const library = testLibrary();
    const context = { library, items: veylanItems(library) };
    const materialised = materialize(veylan(), library, context.items);
    const full = materialised.hitPoints.max;
    const before = { ...materialised, hitPoints: { ...materialised.hitPoints, current: full } };
    const target = full + 4;
    const { state } = typeAll([String(target).slice(0, 1), String(target)], String(full), onBlur);
    const { commit } = left(state, String(full), onBlur);
    const after = applyChange(before, automatedChange(before, { field: 'hitPoints', part: 'max', value: commit?.value ?? 0 }, context), context);
    expect(after.hitPoints).toMatchObject({ max: target, current: full });
  });
});

describe('a field that commits on typing', () => {
  it('saves every valid keystroke and restores the text from before editing on an invalid one', () => {
    const { commits } = typeAll(['3', '35'], '31', onTyping);
    expect(commits).toEqual([3, 35]);
    expect(typed('x', { focusText: '31', savedText: '35' }, onTyping).commit).toEqual({ value: 31 });
    expect(left({ draft: 'x', issue: { kind: 'range', min: 0, max: 1 } }, '31', onTyping).state).toEqual(IDLE);
  });

  it('keeps a long text over the limit in the field with its message and saves nothing until it fits', () => {
    const over = typed('abcdef', { focusText: 'ab', savedText: 'abcde' }, details);
    expect(over).toEqual({ state: { draft: 'abcdef', issue: { kind: 'tooLong', max: 5 } }, commit: null });
    expect(left(over.state, 'abcde', details)).toEqual({ state: over.state, commit: null });
    expect(typed('abcd', { focusText: 'ab', savedText: 'abcde' }, details).commit).toEqual({ value: 'abcd' });
  });
});
