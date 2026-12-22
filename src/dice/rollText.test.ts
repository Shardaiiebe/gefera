import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { addDie, EMPTY_ROLL, rollOutcome, setMode, type RandomDie, type RollLabel, type RollPart, type RollSpec } from '@/rules/dice';
import { announcement, historyText, naturalText, rollCaption, splitsTotal } from './rollText';

const t = i18n.t;

function build(...sides: number[]): RollSpec {
  return sides.reduce(addDie, EMPTY_ROLL);
}

function fixed(values: readonly number[]): RandomDie {
  const queue = [...values];
  return () => queue.shift() ?? 1;
}

function damage(name: string, part: Extract<RollLabel, { kind: 'damage' }>['part'] = null): RollLabel {
  return { kind: 'damage', name, copy: null, count: null, part };
}

const THREE_DARTS: RollLabel = { kind: 'damage', name: 'Magic Missile', copy: null, count: { noun: 'dart', amount: 3 }, part: null };

const plain = (spec: RollSpec): RollPart => ({ spec, type: null });
const NORMAL = { critical: false };

describe('rollCaption and historyText', () => {
  it('is the roll text, with the mode, for a tray roll', () => {
    const outcome = rollOutcome([plain({ ...setMode(build(20), 'advantage'), modifier: 2 })], fixed([3, 9]), NORMAL);
    expect(rollCaption(null, outcome, t)).toBe('1d20 + 2 · Advantage');
    expect(historyText(null, outcome, t)).toBe('1d20 + 2 · Advantage');
  });

  it('shows the doubled dice and marks a critical in the history only', () => {
    const outcome = rollOutcome([plain({ ...build(6, 6), modifier: 1 })], fixed([1, 2, 3, 4]), { critical: true });
    expect(rollCaption(null, outcome, t)).toBe('4d6 + 1');
    expect(historyText(null, outcome, t)).toBe('4d6 + 1 · Critical');
  });

  it("marks a weapon attack's critical hit in the history only, a natural 20 or one in the range", () => {
    const longsword: RollLabel = { kind: 'attack', name: 'Longsword', copy: null, critical: true };
    const nineteen = rollOutcome([plain({ ...build(20), modifier: 5 })], fixed([19]), NORMAL);
    const twenty = rollOutcome([plain({ ...build(20), modifier: 5 })], fixed([20]), NORMAL);
    expect(rollCaption(longsword, nineteen, t)).toBe('Longsword attack · 1d20 + 5');
    expect(historyText(longsword, nineteen, t)).toBe('Longsword attack · 1d20 + 5 · Critical hit');
    expect(historyText(longsword, twenty, t)).toBe('Longsword attack · 1d20 + 5 · Critical hit');
  });

  it('names what each kind of label rolled', () => {
    const d20 = rollOutcome([plain({ ...build(20), modifier: 5 })], fixed([10]), NORMAL);
    expect(historyText({ kind: 'attack', name: 'Longsword', copy: null }, d20, t)).toBe('Longsword attack · 1d20 + 5');
    expect(historyText({ kind: 'check', ability: 'str' }, d20, t)).toBe('Strength check · 1d20 + 5');
    expect(historyText({ kind: 'save', ability: 'wis' }, d20, t)).toBe('Wisdom save · 1d20 + 5');
    expect(historyText({ kind: 'skill', skill: 'sleight-of-hand' }, d20, t)).toBe('Sleight of Hand · 1d20 + 5');
    expect(historyText({ kind: 'initiative' }, d20, t)).toBe('Initiative · 1d20 + 5');
    expect(historyText({ kind: 'tool', name: "Thieves' tools" }, d20, t)).toBe("Thieves' tools check · 1d20 + 5");
    const heal = rollOutcome([plain({ ...build(8), modifier: 3 })], fixed([4]), NORMAL);
    expect(historyText({ kind: 'healing', name: 'Cure Wounds' }, heal, t)).toBe('Cure Wounds healing · 1d8 + 3');
  });

  it('adds the beam, dart or ray and the damage part', () => {
    const d20 = rollOutcome([plain({ ...build(20), modifier: 5 })], fixed([10]), NORMAL);
    const beam: RollLabel = { kind: 'attack', name: 'Eldritch Blast', copy: { noun: 'beam', index: 2 } };
    expect(historyText(beam, d20, t)).toBe('Eldritch Blast attack · Beam 2 · 1d20 + 5');
    const cold = rollOutcome([{ spec: build(6, 6), type: 'cold' }], fixed([2, 5]), NORMAL);
    expect(historyText(damage('Hail Dart', 'save'), cold, t)).toBe('Hail Dart damage · Save · 2d6');
    expect(historyText(damage('Frost Edge', 'another'), cold, t)).toBe('Frost Edge damage · Second creature · 2d6');
    const dart: RollLabel = { kind: 'damage', name: 'Magic Missile', copy: { noun: 'dart', index: 3 }, count: null, part: null };
    expect(historyText(dart, cold, t)).toBe('Magic Missile damage · Dart 3 · 2d6');
  });

  it('counts the darts of one roll and shows one dart, its bonus to one dart apart', () => {
    const force: RollPart = { spec: { ...build(4), modifier: 1 }, type: 'force' };
    const bonus: RollPart = { spec: { ...EMPTY_ROLL, modifier: 3 }, type: 'force' };
    const outcome = rollOutcome([force, force, force, bonus], fixed([3, 3, 3]), NORMAL);
    expect(historyText(THREE_DARTS, outcome, t)).toBe('Magic Missile damage · 3 darts · 1d4 + 1');
    expect(announcement(THREE_DARTS, outcome, t)).toBe(
      'Magic Missile damage · 3 darts. Rolled 1d4 + 1. Total 15. d4: 3. 4 force. d4: 3. 4 force. d4: 3. 4 force. 3 force.',
    );
  });

  it('marks a critical damage roll', () => {
    const longsword = damage('Longsword');
    const outcome = rollOutcome([{ spec: { ...build(8), modifier: 3 }, type: 'slashing' }], fixed([5, 6]), {
      critical: true,
    });
    expect(rollCaption(longsword, outcome, t)).toBe('Longsword damage · 2d8 + 3');
    expect(historyText(longsword, outcome, t)).toBe('Longsword damage · 2d8 + 3 · Critical');
  });

  it("puts a companion's or an ally's name first", () => {
    const d20 = rollOutcome([plain({ ...build(20), modifier: 6 })], fixed([20]), NORMAL);
    const bite: RollLabel = { kind: 'attack', name: 'Bite', copy: null, critical: true, by: 'Wolf' };
    expect(rollCaption(bite, d20, t)).toBe('Wolf · Bite attack · 1d20 + 6');
    expect(historyText(bite, d20, t)).toBe('Wolf · Bite attack · 1d20 + 6 · Critical hit');
    expect(historyText({ kind: 'save', ability: 'dex', by: 'Shadow' }, d20, t)).toBe('Shadow · Dexterity save · 1d20 + 6');
    expect(announcement({ kind: 'initiative', by: 'Wolf' }, d20, t)).toBe('Wolf · Initiative. Rolled 1d20 + 6. Total 26. d20: 20. Natural 20.');
  });
});

describe('splitsTotal', () => {
  it('splits only with several damage types', () => {
    const typed = (type: string): RollPart => ({ spec: build(6), type });
    expect(splitsTotal(rollOutcome([typed('bludgeoning'), typed('cold')], fixed([]), NORMAL))).toBe(true);
    expect(splitsTotal(rollOutcome([typed('bludgeoning')], fixed([]), NORMAL))).toBe(false);
    expect(splitsTotal(rollOutcome([plain(build(6)), plain(build(8))], fixed([]), NORMAL))).toBe(false);
  });
});

describe('naturalText', () => {
  it('marks a natural 20 or 1', () => {
    expect(naturalText(rollOutcome([plain(build(20))], fixed([20]), NORMAL), t)).toBe('Natural 20');
    expect(naturalText(rollOutcome([plain(build(20))], fixed([1]), NORMAL), t)).toBe('Natural 1');
    expect(naturalText(rollOutcome([plain(build(20))], fixed([7]), NORMAL), t)).toBeNull();
  });
});

describe('announcement', () => {
  it('reads out the roll, the total and each die', () => {
    const outcome = rollOutcome([plain({ ...build(6, 6, 8), modifier: 2 })], fixed([3, 5, 2]), NORMAL);
    expect(announcement(null, outcome, t)).toBe('Rolled 2d6 + 1d8 + 2. Total 12. d6: 3, 5. d8: 2.');
  });

  it('says which d20 does not count and marks a natural 20', () => {
    const outcome = rollOutcome([plain({ ...setMode(build(20), 'advantage'), modifier: 1 })], fixed([9, 20]), NORMAL);
    expect(announcement(null, outcome, t)).toBe(
      'Rolled 1d20 + 1 with advantage. Total 21. d20: 9 not counted, 20. Natural 20.',
    );
  });

  it('names disadvantage and a natural 1', () => {
    const outcome = rollOutcome([plain(setMode(build(20), 'disadvantage'))], fixed([1, 4]), NORMAL);
    expect(announcement(null, outcome, t)).toBe('Rolled 1d20 with disadvantage. Total 1. d20: 1, 4 not counted. Natural 1.');
  });

  it('says a critical', () => {
    const outcome = rollOutcome([plain(build(6))], fixed([2, 5]), { critical: true });
    expect(announcement(null, outcome, t)).toBe('Rolled 2d6. Critical. Total 7. d6: 2, 5.');
  });

  it('names the label and each damage type with its subtotal', () => {
    const outcome = rollOutcome(
      [
        { spec: { ...build(8), modifier: 3 }, type: 'bludgeoning' },
        { spec: build(6, 6), type: 'cold' },
      ],
      fixed([6, 5, 4]),
      NORMAL,
    );
    expect(announcement(damage('Frost Brand'), outcome, t)).toBe(
      'Frost Brand damage. Rolled 1d8 + 3 + 2d6. Total 18. d8: 6. 9 bludgeoning. d6: 5, 4. 9 cold.',
    );
  });
});

describe('the other rolls', () => {
  it('names a death save, hit dice, hit points and a regain roll', () => {
    const d20 = rollOutcome([plain(build(20))], fixed([12]), NORMAL);
    expect(historyText({ kind: 'deathSave' }, d20, t)).toBe('Death save · 1d20');
    const hitDice = rollOutcome([plain({ ...build(8, 8), modifier: 4 })], fixed([5, 3]), NORMAL);
    expect(historyText({ kind: 'hitDice' }, hitDice, t)).toBe('Hit dice · 2d8 + 4');
    expect(historyText({ kind: 'deathSave' }, rollOutcome([plain({ ...build(20), modifier: 3 })], fixed([8]), NORMAL), t)).toBe('Death save · 1d20 + 3');
    expect(historyText({ kind: 'hitPoints' }, rollOutcome([plain(build(10))], fixed([7]), NORMAL), t)).toBe('Hit points · 1d10');
    const d4 = rollOutcome([plain({ dice: [{ sides: 4, count: 1 }], modifier: 0, mode: 'none' })], fixed([2]), NORMAL);
    expect(historyText({ kind: 'regain', name: 'Spark Gamble' }, d4, t)).toBe('Spark Gamble · 1d4');
  });

  it('shows and reads out the hit dice a feat raised to its minimum', () => {
    // Constitution +3: the 1 gives 4, raised to 6, and the 5 gives 8.
    const rolled = rollOutcome([plain({ ...build(8, 8), modifier: 6 })], fixed([1, 5]), NORMAL);
    const raised = { ...rolled, total: 14 };
    const label = { kind: 'hitDice', minimum: { name: 'Hardy', value: 6, raised: 1 } } as const;
    expect(historyText(label, raised, t)).toBe('Hit dice · 2d8 + 6 · Hardy minimum 6 on 1 die');
    expect(announcement(label, raised, t)).toBe('Hit dice. Rolled 2d8 + 6. Total 14. d8: 1, 5. Hardy minimum 6 on 1 die.');
  });

  it('shows and reads out the multiplier of starting gold', () => {
    const rolled = rollOutcome([plain(build(4, 4, 4, 4, 4))], fixed([3, 2, 4, 1, 2]), NORMAL);
    const gold = { ...rolled, total: 120 };
    expect(historyText({ kind: 'startingGold', times: 10 }, gold, t)).toBe('Starting gold · 5d4 × 10');
    expect(historyText({ kind: 'startingGold', times: 1 }, rolled, t)).toBe('Starting gold · 5d4');
    expect(announcement({ kind: 'startingGold', times: 10 }, gold, t)).toBe(
      'Starting gold. Rolled 5d4 times 10. Total 120. d4: 3, 2, 4, 1, 2.',
    );
  });
});
