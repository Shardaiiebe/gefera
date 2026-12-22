import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { parseName } from '@/domain/name';
import type { DeathSaves } from '@/domain/play';
import { deathSaveRoll, deathSaveStatus, markDeathSave, markedDeathSaves, rollDeathSave } from './deathSaves';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

const down: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  hitPoints: { current: 0, max: 20, temporary: 0 },
  deathSaves: { successes: 1, failures: 1 },
};

describe('markedDeathSaves', () => {
  it.each<[string, DeathSaves, 'success' | 'failure', 1 | 2, DeathSaves]>([
    ['a success', { successes: 1, failures: 1 }, 'success', 1, { successes: 2, failures: 1 }],
    ['a failure', { successes: 1, failures: 1 }, 'failure', 1, { successes: 1, failures: 2 }],
    ['two failures from a critical hit', { successes: 0, failures: 0 }, 'failure', 2, { successes: 0, failures: 2 }],
    ['two failures capped at 3', { successes: 0, failures: 2 }, 'failure', 2, { successes: 0, failures: 3 }],
    ['a success capped at 3', { successes: 3, failures: 1 }, 'success', 1, { successes: 3, failures: 1 }],
    ['a failure while stable, which starts again', { successes: 3, failures: 2 }, 'failure', 1, { successes: 0, failures: 1 }],
    ['two failures while stable', { successes: 3, failures: 0 }, 'failure', 2, { successes: 0, failures: 2 }],
  ])('marks %s', (_label, saves, kind, count, expected) => {
    expect(markedDeathSaves(saves, kind, count)).toEqual(expected);
  });
});

describe('markDeathSave', () => {
  it('marks a save at 0 HP', () => {
    expect(markDeathSave(down, 'failure', 2)).toEqual({
      ok: true,
      character: { ...down, deathSaves: { successes: 1, failures: 3 } },
    });
  });

  it('is refused with hit points left', () => {
    const up = { ...down, hitPoints: { current: 1, max: 20, temporary: 0 }, deathSaves: { successes: 0, failures: 0 } };

    expect(markDeathSave(up, 'success', 1)).toEqual({ ok: false, reason: 'hasHitPoints' });
  });
});

describe('deathSaveRoll', () => {
  it.each<[string, number, 20 | 1 | null, string]>([
    ['"If the roll is 10 or higher, you succeed."', 10, null, 'success'],
    ['a 19 succeeds', 19, null, 'success'],
    ['"Otherwise, you fail."', 9, null, 'failure'],
    ['a 2 fails once', 2, null, 'failure'],
    ['"roll a 1 on the d20, it counts as two failures"', 1, 1, 'twoFailures'],
    ['"If you roll a 20 on the d20, you regain 1 hit point."', 20, 20, 'oneHitPoint'],
  ])('%s', (_label, total, natural, expected) => {
    expect(deathSaveRoll(total, natural)).toBe(expected);
  });
});

describe('rollDeathSave', () => {
  const dying = (successes: number, failures: number): Character => ({ ...down, deathSaves: { successes, failures } });

  it('marks one success on 10 or higher', () => {
    expect(rollDeathSave(dying(1, 1), 14, null)).toEqual({ ok: true, character: dying(2, 1), roll: 'success' });
  });

  it('marks one failure on 9 or lower', () => {
    expect(rollDeathSave(dying(1, 1), 9, null)).toEqual({ ok: true, character: dying(1, 2), roll: 'failure' });
  });

  it('marks two failures on a natural 1', () => {
    expect(rollDeathSave(dying(0, 0), 1, 1)).toEqual({ ok: true, character: dying(0, 2), roll: 'twoFailures' });
  });

  it('makes the third success stable', () => {
    const result = rollDeathSave(dying(2, 2), 10, null);
    expect(result).toEqual({ ok: true, character: dying(3, 2), roll: 'success' });
    expect(result.ok && deathSaveStatus(result.character.deathSaves)).toBe('stable');
  });

  it('makes the third failure dead, a natural 1 at two failures too', () => {
    const third = rollDeathSave(dying(2, 2), 5, null);
    expect(third).toEqual({ ok: true, character: dying(2, 3), roll: 'failure' });
    expect(third.ok && deathSaveStatus(third.character.deathSaves)).toBe('dead');
    expect(rollDeathSave(dying(0, 2), 1, 1)).toEqual({ ok: true, character: dying(0, 3), roll: 'twoFailures' });
  });

  it('brings a natural 20 back to 1 hit point with the saves reset', () => {
    expect(rollDeathSave(dying(1, 2), 20, 20)).toEqual({
      ok: true,
      character: { ...down, hitPoints: { current: 1, max: 20, temporary: 0 }, deathSaves: { successes: 0, failures: 0 } },
      roll: 'oneHitPoint',
    });
  });

  it('is refused with hit points left, when stable and when dead', () => {
    const up = { ...dying(0, 0), hitPoints: { current: 3, max: 20, temporary: 0 } };
    expect(rollDeathSave(up, 12, null)).toEqual({ ok: false, reason: 'hasHitPoints' });
    expect(rollDeathSave(dying(3, 1), 12, null)).toEqual({ ok: false, reason: 'notDying' });
    expect(rollDeathSave(dying(1, 3), 20, 20)).toEqual({ ok: false, reason: 'notDying' });
  });
});

describe('deathSaveStatus', () => {
  it.each<[DeathSaves, string]>([
    [{ successes: 0, failures: 0 }, 'dying'],
    [{ successes: 2, failures: 2 }, 'dying'],
    [{ successes: 3, failures: 2 }, 'stable'],
    [{ successes: 1, failures: 3 }, 'dead'],
    [{ successes: 3, failures: 3 }, 'dead'],
  ])('%o is %s', (saves, status) => {
    expect(deathSaveStatus(saves)).toBe(status);
  });
});
