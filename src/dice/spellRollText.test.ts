import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { rollOutcome, type RollPart } from '@/rules/dice';
import type { SpellLineAt } from '@/rules/spellLine';
import { copiesOutcome, copiesParts, type SpellCopies } from '@/rules/spellRolls';
import { bonusToOneText, copiesLines, saveText, sectionLines, sectionTitle, typedRollLine, unrolledText } from './spellRollText';

const t = i18n.t;

const part = (count: number, sides: number, modifier: number, type: string | null): RollPart => ({
  spec: { dice: count === 0 ? [] : [{ sides, count }], modifier, mode: 'none' },
  type,
});

const darts: SpellCopies = {
  noun: 'dart',
  amount: 3,
  roll: { label: { kind: 'damage', name: 'Magic Missile', copy: null, count: { noun: 'dart', amount: 3 }, part: null }, parts: [part(1, 4, 1, 'force')] },
  half: false,
};

describe('sectionTitle', () => {
  it('names each section, the hit of a spell on a weapon hit as that', () => {
    expect(sectionTitle({ kind: 'hit' }, false, t)).toBe('Damage');
    expect(sectionTitle({ kind: 'hit' }, true, t)).toBe('On a weapon hit');
    expect(sectionTitle({ kind: 'instead' }, true, t)).toBe('Instead of weapon damage');
    expect(sectionTitle({ kind: 'another' }, true, t)).toBe('Second creature');
    expect(sectionTitle({ kind: 'save' }, false, t)).toBe('Save damage');
    expect(sectionTitle({ kind: 'heal' }, false, t)).toBe('Healing');
  });
});

describe('saveText', () => {
  it('reads as the Cast dialog does', () => {
    expect(saveText({ dc: 15, ability: 'dex', half: true }, t)).toBe('DC 15 DEX · half on save');
    expect(saveText({ dc: 13, ability: 'dex', half: false }, t)).toBe('DC 13 DEX');
  });
});

describe('unrolledText', () => {
  const line: SpellLineAt = {
    attack: null,
    count: null,
    hitDamage: [],
    insteadDamage: [],
    anotherDamage: [{ dice: null, modifier: 4, type: 'fire' }],
    save: null,
    saveDamage: [{ dice: '1d3', modifier: 2, type: 'fire' }],
    bonusToOne: 0,
    conditions: [],
    heal: { kind: 'hitPoints', dice: '1d3', modifier: 1 },
    ignoresResistance: null,
  };

  it('reads as the spell line: damage without dice, or with a die the app does not roll', () => {
    expect(unrolledText({ kind: 'another' }, line, t)).toBe('4 fire');
    expect(unrolledText({ kind: 'save' }, line, t)).toBe('1d3 + 2 fire');
    expect(unrolledText({ kind: 'heal' }, line, t)).toBe('1d3 + 1 hit points');
  });
});

describe('sectionLines', () => {
  const outcome = rollOutcome([part(8, 6, 0, 'fire')], () => 3, { critical: false });

  it('adds half the damage, rounded down, when a save halves it', () => {
    expect(sectionLines({ kind: 'save', half: true }, null, { ...outcome, total: 29 }, t)).toEqual(['Half 14']);
    expect(sectionLines({ kind: 'save', half: false }, null, outcome, t)).toEqual([]);
  });

  it('words healing as hit points or temporary hit points', () => {
    const healed = { ...outcome, total: 11 };
    expect(sectionLines({ kind: 'heal', half: false }, { kind: 'hitPoints', dice: '1d8', modifier: 3 }, healed, t)).toEqual(['11 hit points']);
    expect(sectionLines({ kind: 'heal', half: false }, { kind: 'temporary', dice: '1d4', modifier: 4 }, { ...outcome, total: 9 }, t)).toEqual([
      '9 temporary hit points',
    ]);
  });
});

describe('copiesLines', () => {
  it('shows what darts sharing one roll deal, then the bonus to one dart', () => {
    const outcome = copiesOutcome(rollOutcome(copiesParts(darts, false, 3), () => 3, { critical: false }), darts, false, 3);
    expect(outcome.total).toBe(15);
    expect(copiesLines(darts, false, { bonus: 3, noun: 'dart' }, outcome, t)).toEqual(['3 darts · 4 each · 12 total', '+3 to one dart']);
    expect(copiesLines(darts, false, null, outcome, t)).toEqual(['3 darts · 4 each · 12 total']);
  });

  it('leaves the shared line out when each dart rolls, and halves the total on a save', () => {
    const outcome = rollOutcome(copiesParts(darts, true, 0), () => 3, { critical: false });
    expect(copiesLines(darts, true, null, outcome, t)).toEqual([]);
    expect(copiesLines({ ...darts, half: true }, true, null, outcome, t)).toEqual(['Half 6']);
  });
});

describe('bonusToOneText', () => {
  it('names the beam, dart or ray', () => {
    expect(bonusToOneText({ bonus: 3, noun: 'beam' }, t)).toBe('+3 to one beam');
  });
});

describe('typedRollLine', () => {
  it('shows the typed roll and the modifier added to it', () => {
    expect(typedRollLine(3, 4, t)).toBe('Your roll 3 · Modifier +4');
    expect(typedRollLine(5, 0, t)).toBe('Your roll 5');
  });
});
