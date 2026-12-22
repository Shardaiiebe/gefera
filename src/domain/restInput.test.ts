import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from './character';
import { parseName } from './name';
import { emptyPlayFields, type Resource } from './play';
import {
  firstRestIssue,
  noRestValues,
  parseRestForm,
  restFieldRange,
  restFields,
  restResult,
  withoutRestIssue,
} from './restInput';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

const recharge: Resource = {
  id: 'wand',
  name: 'Wand',
  max: 7,
  used: 4,
  pool: true,
  source: null,
  recovery: { on: 'dawn', amount: { kind: 'entered' } },
};

const rolledOnShortRest: Resource = {
  id: 'song',
  name: 'Song',
  max: 5,
  used: 2,
  pool: false,
  source: null,
  recovery: { on: 'shortRest', amount: { kind: 'entered' } },
};

const channel: Resource = {
  id: 'channel',
  name: 'Channel Divinity',
  max: 1,
  used: 1,
  pool: false,
  source: null,
  recovery: { on: 'shortRest', amount: { kind: 'all' } },
};

const veylan: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  hitPoints: { current: 10, max: 31, temporary: 0 },
  hitDice: { ...emptyPlayFields().hitDice, d8: { max: 4, used: 1 }, d10: { max: 1, used: 1 } },
  resources: [recharge, rolledOnShortRest, channel],
};

describe('restFields', () => {
  it('asks a short rest for each die in use, the HP regained and rolled short-rest amounts', () => {
    expect(restFields(veylan, 'shortRest', new Set())).toEqual([
      { key: 'hitDie:d8', kind: 'hitDie', die: 'd8', left: 3 },
      { key: 'hitDie:d10', kind: 'hitDie', die: 'd10', left: 0 },
      { key: 'hitPoints', kind: 'hitPoints' },
      { key: 'resource:song', kind: 'resource', resource: rolledOnShortRest },
    ]);
  });

  it('asks a long rest and dawn only for rolled amounts', () => {
    expect(restFields(veylan, 'longRest', new Set())).toEqual([
      { key: 'resource:wand', kind: 'resource', resource: recharge },
      { key: 'resource:song', kind: 'resource', resource: rolledOnShortRest },
    ]);
    expect(restFields(veylan, 'dawn', new Set())).toEqual([{ key: 'resource:wand', kind: 'resource', resource: recharge }]);
    expect(restFields({ ...veylan, resources: [channel] }, 'longRest', new Set())).toEqual([]);
  });

  it('leaves out the hidden resources of picks whose requirement fails', () => {
    expect(restFields(veylan, 'longRest', new Set(['song']))).toEqual([{ key: 'resource:wand', kind: 'resource', resource: recharge }]);
  });
});

describe('restFieldRange', () => {
  it('limits dice to what is left, HP to 999 and amounts to what is spent', () => {
    expect(restFieldRange({ key: 'hitDie:d8', kind: 'hitDie', die: 'd8', left: 3 })).toEqual({ min: 0, max: 3 });
    expect(restFieldRange({ key: 'hitPoints', kind: 'hitPoints' })).toEqual({ min: 0, max: 999 });
    expect(restFieldRange({ key: 'resource:wand', kind: 'resource', resource: recharge })).toEqual({
      min: 0,
      max: 4,
    });
  });
});

describe('parseRestForm', () => {
  const fields = restFields(veylan, 'shortRest', new Set());

  it('reads every field, empty as 0', () => {
    expect(parseRestForm(fields, { 'hitDie:d8': '2', hitPoints: ' 13 ', 'resource:song': '' })).toEqual({
      ok: true,
      values: { hitDiceSpent: { d6: 0, d8: 2, d10: 0, d12: 0 }, hitPointsRegained: 13, entered: { song: 0 } },
    });
  });

  it('reports each invalid field', () => {
    expect(parseRestForm(fields, { 'hitDie:d8': '4', 'hitDie:d10': '1', hitPoints: 'x' })).toEqual({
      ok: false,
      issues: {
        'hitDie:d8': { kind: 'range', min: 0, max: 3 },
        'hitDie:d10': { kind: 'range', min: 0, max: 0 },
        hitPoints: { kind: 'range', min: 0, max: 999 },
      },
    });
  });

  it('refuses an amount above what is spent', () => {
    expect(parseRestForm(fields, { 'resource:song': '3' })).toEqual({
      ok: false,
      issues: { 'resource:song': { kind: 'range', min: 0, max: 2 } },
    });
  });

  it('refuses HP regained without a hit die spent', () => {
    expect(parseRestForm(fields, { hitPoints: '5' })).toEqual({
      ok: false,
      issues: { hitPoints: { kind: 'noHitDiceSpent' } },
    });
    expect(parseRestForm([{ key: 'hitPoints', kind: 'hitPoints' }], { hitPoints: '5' })).toEqual({
      ok: false,
      issues: { hitPoints: { kind: 'noHitDiceSpent' } },
    });
    expect(parseRestForm(fields, { 'hitDie:d8': '0', hitPoints: '0' })).toEqual({
      ok: true,
      values: { ...noRestValues(), entered: { song: 0 } },
    });
  });

  it('leaves the HP alone while a hit die field is invalid', () => {
    expect(parseRestForm(fields, { 'hitDie:d8': 'x', hitPoints: '5' })).toEqual({
      ok: false,
      issues: { 'hitDie:d8': { kind: 'range', min: 0, max: 3 } },
    });
  });

  it('finds the first invalid field in dialog order and drops one issue', () => {
    const issues = { hitPoints: { kind: 'empty' }, 'hitDie:d10': { kind: 'empty' } } as const;

    expect(firstRestIssue(fields, issues)).toBe('hitDie:d10');
    expect(firstRestIssue(fields, {})).toBeUndefined();
    expect(withoutRestIssue(issues, 'hitPoints')).toEqual({ 'hitDie:d10': { kind: 'empty' } });
  });
});

describe('restResult', () => {
  it('takes a short rest with the values', () => {
    const values = { ...noRestValues(), hitDiceSpent: { d6: 0, d8: 2, d10: 0, d12: 0 }, hitPointsRegained: 9 };
    const result = restResult(veylan, 'shortRest', values);

    expect(result.ok && result.character.hitPoints.current).toBe(19);
    expect(result.ok && result.character.hitDice.d8.used).toBe(3);
  });

  it('refuses a short rest spending more dice than are left', () => {
    const values = { ...noRestValues(), hitDiceSpent: { d6: 0, d8: 0, d10: 1, d12: 0 } };

    expect(restResult(veylan, 'shortRest', values)).toEqual({ ok: false, reason: 'notEnoughHitDice' });
  });

  it('refuses a long rest at 0 HP', () => {
    const down = { ...veylan, hitPoints: { ...veylan.hitPoints, current: 0 } };

    expect(restResult(down, 'longRest', noRestValues())).toEqual({ ok: false, reason: 'noHitPoints' });
  });

  it('brings dawn resources back by the amount entered', () => {
    const result = restResult(veylan, 'dawn', { ...noRestValues(), entered: { wand: 3 } });

    expect(result.ok && result.character.resources[0]?.used).toBe(1);
  });
});
