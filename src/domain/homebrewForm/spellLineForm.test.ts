import { describe, expect, it } from 'vitest';
import type { SpellLineRule } from '../characterInput';
import { homebrewEntryId } from '../pack';
import { SPELL_COUNT, SPELL_DAMAGE_ROLLS_MAX } from '../packSchema';
import { parseHomebrewForm } from '.';
import { blankSpellForm } from './spell';
import {
  blankDamageRoll,
  blankSpellLineForm,
  blankSteps,
  lineField,
  nextStepRow,
  parseSpellLine,
  spellDiceText,
  spellLineFields,
  spellLineFilled,
  shiftedLine,
  spellLineFormFrom,
  stepLevels,
  type DamageRollForm,
  type SpellLineForm,
  type SpellLineValues,
} from './spellLineForm';

const slots = (rows: Record<number, string>) => ({ byCharacterLevel: false, rows: Object.entries(rows).map(([level, value]) => ({ level: Number(level), value })) });
const characterLevels = (rows: Record<number, string>) => ({ ...slots(rows), byCharacterLevel: true });

function roll(patch: Partial<DamageRollForm> = {}): DamageRollForm {
  return { type: 'fire', steps: slots({ 3: '8d6' }), plusModifier: false, save: false, instead: false, another: false, ...patch };
}

function lineForm(patch: Partial<SpellLineForm> = {}): SpellLineForm {
  return { ...blankSpellLineForm(), ...patch };
}

const rule = (name: SpellLineRule) => ({ kind: 'spellLine', rule: name });

const issuesOf = (form: SpellLineForm, level: number) => {
  const result = parseSpellLine(form, level);
  return result.ok ? {} : result.issues;
};

const FIREBALL: SpellLineValues = {
  save: { ability: 'dex', success: 'half' },
  damage: { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6', 4: '9d6', 5: '10d6', 6: '11d6', 7: '12d6', 8: '13d6', 9: '14d6' } }] },
};

// Each shape a spell line can take.
const LINES: readonly { level: number; line: SpellLineValues }[] = [
  { level: 3, line: FIREBALL },
  { level: 0, line: { attack: 'ranged', damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }] } } },
  { level: 3, line: { damage: { rolls: [{ type: 'radiant or cold', atSlotLevel: { 3: '1d6', 5: '2d6', 7: '3d6', 9: '4d6' } }] } } },
  {
    level: 0,
    line: {
      attack: 'weapon',
      damage: {
        rolls: [
          { type: 'cold', atCharacterLevel: { 5: '1d6', 11: '2d6', 17: '3d6' } },
          { type: 'cold', atCharacterLevel: { 1: '0', 5: '1d4', 11: '2d4', 17: '3d4' }, plusModifier: true, another: true },
        ],
      },
    },
  },
  {
    level: 3,
    line: {
      attack: 'weapon',
      save: { ability: 'dex', success: 'half' },
      damage: {
        rolls: [
          { type: 'thunder', atSlotLevel: { 3: '3d10', 4: '4d10' }, instead: true },
          { type: 'thunder', atSlotLevel: { 3: '1d10', 4: '2d10' }, save: true },
        ],
      },
    },
  },
  { level: 1, line: { count: { noun: 'dart', atSlotLevel: { 1: 3, 2: 4 } }, damage: { rolls: [{ type: 'force', atSlotLevel: { 1: '1d4 + 1' } }] } } },
  { level: 0, line: { attack: 'ranged', count: { noun: 'beam', atCharacterLevel: { 1: 1, 5: 2, 11: 3, 17: 4 } }, damage: { rolls: [{ type: 'force', atCharacterLevel: { 1: '1d10' } }] } } },
  { level: 1, line: { heal: { kind: 'hitPoints', atSlotLevel: { 1: '1d8', 2: '2d8' }, plusModifier: true } } },
  { level: 2, line: { heal: { kind: 'maximum', atSlotLevel: { 2: '5', 3: '10' } } } },
  { level: 1, line: { save: { ability: 'wis', success: 'none' }, conditions: ['prone', 'frightened'] } },
  { level: 0, line: { save: { ability: 'con' }, damage: { rolls: [{ type: 'cold', atCharacterLevel: { 1: '1d8', 5: '2d8' } }] }, conditions: ['restrained'] } },
];

describe('spell line form', () => {
  it('round trips every line shape, sparse tables and the order of the conditions included', () => {
    for (const { level, line } of LINES) {
      expect(parseSpellLine(spellLineFormFrom(line), level)).toEqual({ ok: true, line });
    }
  });

  it('saves each of them in a spell that fits a pack, and refuses a broken one under its fields, never as a storage error', () => {
    const stamp = { id: homebrewEntryId('homebrew-mine', 'spell', 'ember'), packId: 'homebrew-mine', createdAt: 1, updatedAt: 1 };
    const spell = { ...blankSpellForm(), name: 'Ember', castingTime: '1 action', range: 'Self', duration: 'Instantaneous' };
    for (const { level, line } of LINES) {
      expect(parseHomebrewForm({ ...spell, level, line: spellLineFormFrom(line) }, stamp)).toMatchObject({ ok: true, entry: { entry: line } });
    }
    expect(parseHomebrewForm({ ...spell, level: 3, line: lineForm({ save: 'dex', success: 'half' }) }, stamp)).toEqual({
      ok: false,
      issues: { 'line.success': rule('halfNeedsDamage') },
      refusal: null,
    });
  });

  it('gives a spell without a line no line fields at all', () => {
    const result = parseSpellLine(blankSpellLineForm(), 2);
    expect(result).toEqual({ ok: true, line: {} });
    expect(result.ok && Object.keys(result.line)).toEqual([]);
    expect(spellLineFormFrom({})).toEqual(blankSpellLineForm());
  });

  it('leaves out a save success that keeps the full effect, and writes dice as the pack does', () => {
    expect(parseSpellLine(lineForm({ save: 'str', success: 'full' }), 1)).toEqual({ ok: true, line: { save: { ability: 'str' } } });
    expect(spellDiceText(' 3D4+3 ')).toBe('3d4 + 3');
    expect(spellDiceText('3d4  +  3')).toBe('3d4 + 3');
    expect(parseSpellLine(lineForm({ damage: [roll({ steps: slots({ 3: ' 8D6 ' }) })] }), 3)).toEqual({
      ok: true,
      line: { damage: { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6' } }] } },
    });
  });

  it('refuses a space inside a number or dice rather than closing it up', () => {
    for (const dice of ['1 0', '3 d 4', '8 d6', '3d4 + 1 0']) {
      expect(issuesOf(lineForm({ damage: [roll({ steps: slots({ 3: dice }) })] }), 3)).toEqual({ 'line.damage.0.0.value': rule('dice') });
    }
  });

  it('starts new rows at the level the spell starts at and adds the next level offered with the last value', () => {
    expect(blankSteps(3)).toEqual({ byCharacterLevel: false, rows: [{ level: 3, value: '' }] });
    expect(blankSteps(0)).toEqual({ byCharacterLevel: true, rows: [{ level: 1, value: '' }] });
    expect(blankDamageRoll(2).steps).toEqual(blankSteps(2));
    expect(stepLevels(blankSteps(7), 7)).toEqual([7, 8, 9]);
    expect(stepLevels(blankSteps(0), 0)).toEqual([1, 5, 11, 17]);
    expect(nextStepRow(slots({ 3: '8d6' }), 3)).toEqual({ level: 4, value: '8d6' });
    expect(nextStepRow(characterLevels({ 1: '1d10', 5: '2d10' }), 0)).toEqual({ level: 11, value: '2d10' });
    expect(nextStepRow(slots({ 9: '1d6' }), 9)).toBeNull();
    expect(nextStepRow(characterLevels({ 17: '4d10' }), 0)).toBeNull();
  });

  it('lists its fields in the order the group shows them', () => {
    const form = lineForm({ damage: [roll({ steps: slots({ 3: '8d6', 5: '9d6' }) })], count: { noun: 'ray', steps: slots({ 3: '3' }) } });
    expect(spellLineFields(form)).toEqual([
      'line.success',
      'line.damage.0.type',
      'line.damage.0.0.level',
      'line.damage.0.0.value',
      'line.damage.0.1.level',
      'line.damage.0.1.value',
      'line.damage.0.save',
      'line.damage.0.instead',
      'line.damage.0.another',
      'line.count.0.level',
      'line.count.0.value',
    ]);
  });
});

describe('a level change', () => {
  const ray = (rows: Record<number, string>) => ({ noun: 'ray' as const, steps: slots(rows) });
  const heal = (rows: Record<number, string>) => ({ kind: 'hitPoints' as const, steps: slots(rows), plusModifier: false });

  it('takes along every slot table that starts at the old level, damage, count and healing alike', () => {
    const form = lineForm({ damage: [roll({ steps: slots({ 1: '2d6', 3: '3d6' }) })], count: ray({ 1: '3', 2: '4' }), heal: heal({ 1: '1d8' }) });
    const shifted = shiftedLine(form, 1, 3);
    expect(shifted).toEqual({
      dropped: false,
      line: lineForm({ damage: [roll({ steps: slots({ 3: '2d6', 5: '3d6' }) })], count: ray({ 3: '3', 4: '4' }), heal: heal({ 3: '1d8' }) }),
    });
    expect(parseSpellLine(shifted.line, 3).ok).toBe(true);
    expect(shiftedLine(shifted.line, 3, 1).line).toEqual(form);
  });

  it('drops the rows past 9th and says so', () => {
    const shifted = shiftedLine(lineForm({ damage: [roll({ steps: slots({ 3: '8d6', 8: '13d6', 9: '14d6' }) })] }), 3, 5);
    expect(shifted).toEqual({ dropped: true, line: lineForm({ damage: [roll({ steps: slots({ 5: '8d6' }) })] }) });
  });

  it('starts every table over between cantrip and levelled spell, keeping the type and ticks of each roll', () => {
    const ticked = { type: 'radiant or necrotic', plusModifier: true, another: true };
    const cantrip = lineForm({ damage: [roll({ ...ticked, steps: characterLevels({ 1: '1d10', 5: '2d10' }) })], count: { noun: 'beam', steps: characterLevels({ 1: '1', 5: '2' }) } });
    const levelled = lineForm({ damage: [roll({ ...ticked, steps: slots({ 3: '8d6', 4: '9d6' }) })], count: ray({ 3: '3' }) });
    expect(shiftedLine(cantrip, 0, 2)).toEqual({
      dropped: false,
      line: lineForm({ damage: [roll({ ...ticked, steps: blankSteps(2) })], count: { noun: 'beam', steps: blankSteps(2) } }),
    });
    expect(shiftedLine(levelled, 3, 0)).toEqual({
      dropped: false,
      line: lineForm({ damage: [roll({ ...ticked, steps: blankSteps(0) })], count: { noun: 'ray', steps: blankSteps(0) } }),
    });
  });

  it('keeps healing on a change to cantrip for Save to refuse, as a cantrip cannot heal', () => {
    const healing = lineForm({ heal: heal({ 1: '1d8' }) });
    const toCantrip = shiftedLine(healing, 1, 0).line;
    expect(toCantrip).toEqual(healing);
    expect(issuesOf(toCantrip, 0)).toEqual({ level: { kind: 'lineLevel' } });
    expect(shiftedLine(toCantrip, 0, 2).line).toEqual(lineForm({ heal: { ...heal({}), steps: blankSteps(2) } }));
  });

  it('leaves a table that starts elsewhere for Save to refuse', () => {
    const elsewhere = lineForm({ damage: [roll({ steps: slots({ 4: '9d6' }) })] });
    expect(shiftedLine(elsewhere, 3, 5)).toEqual({ dropped: false, line: elsewhere });
    expect(issuesOf(shiftedLine(elsewhere, 3, 5).line, 5)).toEqual({ level: { kind: 'lineLevel' } });
  });
});

describe('spell line refusals', () => {
  it('refuses rows that do not fit the level on Level: below a spell, or made for a cantrip or a spell', () => {
    expect(issuesOf(lineForm({ damage: [roll({ steps: slots({ 2: '3d6', 3: '4d6' }) })] }), 3)).toEqual({ level: { kind: 'lineLevel' } });
    expect(issuesOf(lineForm({ damage: [roll()] }), 0)).toEqual({ level: { kind: 'lineLevel' } });
    expect(issuesOf(lineForm({ damage: [roll({ steps: characterLevels({ 5: '1d8' }) })] }), 5)).toEqual({ level: { kind: 'lineLevel' } });
    expect(issuesOf(lineForm({ heal: { kind: 'temporary', steps: slots({ 1: '1d4' }), plusModifier: false } }), 0)).toEqual({ level: { kind: 'lineLevel' } });
  });

  it("refuses a table that doesn't start at the spell's level, or a cantrip's count without character level 1", () => {
    expect(issuesOf(lineForm({ damage: [roll({ steps: slots({ 4: '9d6' }) })] }), 3)).toEqual({ [lineField.stepLevel('damage.0', 0)]: rule('firstStep') });
    expect(issuesOf(lineForm({ count: { noun: 'beam', steps: characterLevels({ 5: '2' }) } }), 0)).toEqual({ 'line.count.0.level': rule('firstCharacterLevel') });
    expect(issuesOf(lineForm({ heal: { kind: 'hitPoints', steps: slots({ 2: '2d8' }), plusModifier: false } }), 1)).toEqual({ 'line.heal.0.level': rule('firstStep') });
    expect(parseSpellLine(lineForm({ attack: 'weapon', damage: [roll({ steps: characterLevels({ 5: '1d8' }) })] }), 0).ok).toBe(true);
  });

  it('refuses a level twice, bad dice, a lone 0 without the modifier and a count out of range under their row', () => {
    expect(issuesOf(lineForm({ damage: [roll({ steps: { byCharacterLevel: false, rows: [{ level: 3, value: '8d6' }, { level: 3, value: '9d6' }] } })] }), 3)).toEqual({
      'line.damage.0.1.level': { kind: 'duplicate' },
    });
    expect(issuesOf(lineForm({ damage: [roll({ steps: slots({ 3: 'd6', 4: '' }) })] }), 3)).toEqual({
      'line.damage.0.0.value': rule('dice'),
      'line.damage.0.1.value': { kind: 'noText' },
    });
    expect(issuesOf(lineForm({ damage: [roll({ steps: slots({ 3: '0' }) })] }), 3)).toEqual({ 'line.damage.0.0.value': rule('modifierAlone') });
    expect(parseSpellLine(lineForm({ damage: [roll({ steps: slots({ 3: '0' }), plusModifier: true })] }), 3).ok).toBe(true);
    expect(issuesOf(lineForm({ heal: { kind: 'hitPoints', steps: slots({ 1: '0' }), plusModifier: false } }), 1)).toEqual({ 'line.heal.0.value': rule('modifierAlone') });
    expect(issuesOf(lineForm({ count: { noun: 'dart', steps: slots({ 1: String(SPELL_COUNT.max + 1) }) } }), 1)).toEqual({
      'line.count.0.value': { kind: 'range', ...SPELL_COUNT },
    });
    expect(issuesOf(lineForm({ damage: [roll({ type: ' ' })] }), 3)).toEqual({ 'line.damage.0.type': { kind: 'noText' } });
  });

  it("refuses the save's roll without both an attack and a save, under its checkbox", () => {
    expect(issuesOf(lineForm({ save: 'dex', damage: [roll({ save: true })] }), 3)).toEqual({ 'line.damage.0.save': rule('saveNeedsBoth') });
    expect(issuesOf(lineForm({ attack: 'melee', damage: [roll({ save: true })] }), 3)).toEqual({ 'line.damage.0.save': rule('saveNeedsBoth') });
    expect(parseSpellLine(lineForm({ attack: 'melee', save: 'dex', damage: [roll({ save: true })] }), 3).ok).toBe(true);
  });

  it("refuses damage instead of the weapon's without a weapon attack or on the save's roll", () => {
    expect(issuesOf(lineForm({ attack: 'ranged', damage: [roll({ instead: true })] }), 3)).toEqual({ 'line.damage.0.instead': rule('insteadNeedsWeapon') });
    expect(issuesOf(lineForm({ attack: 'weapon', save: 'dex', damage: [roll({ instead: true, save: true })] }), 3)).toEqual({ 'line.damage.0.instead': rule('insteadNotSave') });
  });

  it("refuses a second creature's roll that is also the save's or instead of the weapon's", () => {
    expect(issuesOf(lineForm({ attack: 'weapon', damage: [roll({ instead: true, another: true })] }), 3)).toEqual({ 'line.damage.0.another': rule('anotherAlone') });
    expect(issuesOf(lineForm({ attack: 'weapon', save: 'dex', damage: [roll({ save: true, another: true })] }), 3)).toEqual({ 'line.damage.0.another': rule('anotherAlone') });
  });

  it('refuses half damage on a success without a damage roll, under On a success', () => {
    expect(issuesOf(lineForm({ save: 'dex', success: 'half' }), 3)).toEqual({ 'line.success': rule('halfNeedsDamage') });
    expect(parseSpellLine(lineForm({ save: 'dex', success: 'none' }), 3).ok).toBe(true);
  });

  it('gathers the issues of every roll at once', () => {
    const rolls = Array.from({ length: SPELL_DAMAGE_ROLLS_MAX }, () => roll({ type: '' }));
    expect(Object.keys(issuesOf(lineForm({ damage: rolls }), 3))).toEqual(rolls.map((_, index) => lineField.damageType(index)));
  });
});

describe('the spell line box', () => {
  it('is filled by any part of the line, not by the success alone', () => {
    expect(spellLineFilled(lineForm())).toBe(false);
    expect(spellLineFilled(lineForm({ success: 'half' }))).toBe(false);
    expect(spellLineFilled(lineForm({ attack: 'ranged' }))).toBe(true);
    expect(spellLineFilled(lineForm({ save: 'dex' }))).toBe(true);
    expect(spellLineFilled(lineForm({ damage: [roll()] }))).toBe(true);
    expect(spellLineFilled(lineForm({ count: { noun: 'beam', steps: blankSteps(0) } }))).toBe(true);
    expect(spellLineFilled(lineForm({ conditions: ['prone'] }))).toBe(true);
    expect(spellLineFilled(lineForm({ heal: { kind: 'hitPoints', steps: blankSteps(1), plusModifier: false } }))).toBe(true);
  });

  it('holds every field it refuses, so a refusal opens it, but not Level', () => {
    const form = lineForm({
      save: 'dex',
      success: 'half',
      damage: [roll({ type: '', save: true, steps: slots({ 4: 'd6' }) })],
      count: { noun: 'beam', steps: slots({ 3: '' }) },
      heal: { kind: 'hitPoints', steps: slots({ 3: 'x' }), plusModifier: false },
    });
    const refused = Object.keys(issuesOf(form, 3));

    expect(refused.length).toBeGreaterThan(4);
    expect(refused.filter((field) => !spellLineFields(form).some((each) => each === field))).toEqual([]);
    expect(Object.keys(issuesOf(lineForm({ damage: [roll()] }), 0))).toEqual(['level']);
  });
});
