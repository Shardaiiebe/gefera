import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { parseName } from '@/domain/name';
import { emptyPlayFields } from '@/domain/play';
import { spendLine } from './lineUse';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

const character: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  spellSlots: emptyPlayFields().spellSlots.map((slot, index) => (index === 0 ? { max: 2, used: 1 } : index === 2 ? { max: 2, used: 2 } : slot)),
  pactSlots: { count: 2, level: 3, used: 0 },
  resources: [{ id: 'ki', name: 'Ki', max: 5, used: 1, pool: true, recovery: { on: 'shortRest', amount: { kind: 'all' } }, source: null }],
};

describe('spendLine', () => {
  it('spends the costs and the slot in one change', () => {
    const result = spendLine(character, [{ id: 'ki', amount: 2 }], { kind: 'slot', level: 1 });

    expect(result).toEqual({
      ok: true,
      character: {
        ...character,
        resources: [{ ...character.resources[0], used: 3 }],
        spellSlots: character.spellSlots.map((slot, index) => (index === 0 ? { max: 2, used: 2 } : slot)),
      },
    });
  });

  it('spends a pact slot, or only the costs without a slot', () => {
    const pact = spendLine(character, [], { kind: 'pact' });
    const costs = spendLine(character, [{ id: 'ki', amount: 1 }], null);

    expect(pact.ok && pact.character.pactSlots.used).toBe(1);
    expect(costs.ok && [costs.character.resources[0]?.used, costs.character.spellSlots]).toEqual([2, character.spellSlots]);
  });

  it('spends nothing when a cost or the slot is short', () => {
    expect(spendLine(character, [{ id: 'ki', amount: 5 }], { kind: 'slot', level: 1 })).toEqual({ ok: false, reason: 'notEnough' });
    expect(spendLine(character, [{ id: 'ki', amount: 1 }], { kind: 'slot', level: 3 })).toEqual({ ok: false, reason: 'noSlotLeft' });
  });
});
