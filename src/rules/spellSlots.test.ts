import { describe, expect, it } from 'vitest';
import levels from '../../scripts/srd/fixtures/levels.json';
import { CLASS_DEFAULTS } from './classDefaults';
import { casterLevel, classMaxSpellLevel, pactSlots, slotsForCasterLevel, spellSlots, type CasterClass } from './spellSlots';

const SLOT_KEYS = [
  'spell_slots_level_1',
  'spell_slots_level_2',
  'spell_slots_level_3',
  'spell_slots_level_4',
  'spell_slots_level_5',
  'spell_slots_level_6',
  'spell_slots_level_7',
  'spell_slots_level_8',
  'spell_slots_level_9',
] as const;

type SlotKey = (typeof SLOT_KEYS)[number];

// 5e-bits Levels at a2a71c4: one row per class level (subclass rows left out), the slots of each spell level.
function fixtureSlots(slug: string, level: number): number[] {
  const row = levels.find((entry) => !('subclass' in entry) && entry.class.index === slug && entry.level === level);
  if (row === undefined) {
    throw new Error(`No Levels row for ${slug} ${String(level)}.`);
  }
  const spellcasting: Partial<Record<SlotKey, number>> = 'spellcasting' in row ? row.spellcasting : {};
  return SLOT_KEYS.map((key) => spellcasting[key] ?? 0);
}

const CLASSES = Object.keys(CLASS_DEFAULTS);
const LEVELS = Array.from({ length: 20 }, (_, index) => index + 1);

const full = { factor: 'full', startsAt: 1 } as const;
const half = { factor: 'half', startsAt: 2 } as const;
const halfUp = { factor: 'halfUp', startsAt: 1 } as const;
const third = { factor: 'third', startsAt: 3 } as const;
const pact = { factor: 'pact', startsAt: 1 } as const;

describe('class slot tables against 5e-bits Levels', () => {
  it('covers the twelve SRD classes', () => {
    expect(CLASSES).toHaveLength(12);
  });

  it.each(CLASSES)('%s matches at every level', (slug) => {
    const spellcasting = CLASS_DEFAULTS[slug]?.spellcasting ?? null;
    for (const level of LEVELS) {
      const expected = fixtureSlots(slug, level);
      if (spellcasting?.factor === 'pact') {
        const { count, level: slotLevel } = pactSlots(level);
        const asTable = SLOT_KEYS.map((_, index) => (index + 1 === slotLevel ? count : 0));
        expect(asTable, `${slug} ${String(level)}`).toEqual(expected);
      } else {
        const classes: CasterClass[] = spellcasting === null ? [] : [{ spellcasting, level }];
        expect(spellSlots(classes), `${slug} ${String(level)}`).toEqual(expected);
      }
    }
  });
});

describe('slotsForCasterLevel', () => {
  it('has no slots below caster level 1', () => {
    expect(slotsForCasterLevel(0)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('reads the full caster table', () => {
    expect(slotsForCasterLevel(4)).toEqual([4, 3, 0, 0, 0, 0, 0, 0, 0]);
    expect(slotsForCasterLevel(20)).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
  });

  it('stays at the level 20 row above 20', () => {
    expect(slotsForCasterLevel(25)).toEqual(slotsForCasterLevel(20));
  });

  it('returns a copy', () => {
    const slots = slotsForCasterLevel(1);
    slots[0] = 99;
    expect(slotsForCasterLevel(1)[0]).toBe(2);
  });
});

describe('casterLevel', () => {
  it('is 0 without a spellcasting class', () => {
    expect(casterLevel([])).toBe(0);
  });

  it('is the level of a single full caster', () => {
    expect(casterLevel([{ spellcasting: full, level: 4 }])).toBe(4);
  });

  it('rounds a single half caster up', () => {
    expect(casterLevel([{ spellcasting: half, level: 5 }])).toBe(3);
  });

  it('rounds a single third caster up', () => {
    expect(casterLevel([{ spellcasting: third, level: 7 }])).toBe(3);
    expect(casterLevel([{ spellcasting: third, level: 20 }])).toBe(7);
  });

  it('ignores a class below the level its spellcasting starts', () => {
    expect(casterLevel([{ spellcasting: half, level: 1 }])).toBe(0);
    expect(casterLevel([{ spellcasting: third, level: 2 }])).toBe(0);
    expect(casterLevel([{ spellcasting: full, level: 3 }, { spellcasting: half, level: 1 }])).toBe(3);
  });

  it('adds up multiclass levels, half and third casters rounded down', () => {
    expect(
      casterLevel([
        { spellcasting: full, level: 3 },
        { spellcasting: half, level: 5 },
        { spellcasting: third, level: 8 },
      ]),
    ).toBe(3 + 2 + 2);
    expect(casterLevel([{ spellcasting: half, level: 3 }, { spellcasting: half, level: 3 }])).toBe(2);
  });

  it('rounds a halfUp caster up, alone and in a multiclass', () => {
    expect(casterLevel([{ spellcasting: halfUp, level: 1 }])).toBe(1);
    expect(casterLevel([{ spellcasting: halfUp, level: 5 }])).toBe(3);
    expect(casterLevel([{ spellcasting: halfUp, level: 3 }, { spellcasting: full, level: 1 }])).toBe(3);
    expect(casterLevel([{ spellcasting: halfUp, level: 3 }, { spellcasting: half, level: 3 }])).toBe(3);
  });

  it('leaves Pact Magic out, so one other caster uses its own table', () => {
    expect(casterLevel([{ spellcasting: pact, level: 5 }])).toBe(0);
    expect(casterLevel([{ spellcasting: half, level: 5 }, { spellcasting: pact, level: 3 }])).toBe(3);
  });
});

describe('spellSlots', () => {
  it('gives a multiclass character the combined table', () => {
    expect(spellSlots([{ spellcasting: full, level: 3 }, { spellcasting: half, level: 4 }])).toEqual(
      slotsForCasterLevel(5),
    );
  });
});

describe('pactSlots', () => {
  it('has no slots below level 1', () => {
    expect(pactSlots(0)).toEqual({ count: 0, level: 0 });
  });

  it.each([
    [1, { count: 1, level: 1 }],
    [2, { count: 2, level: 1 }],
    [3, { count: 2, level: 2 }],
    [9, { count: 2, level: 5 }],
    [11, { count: 3, level: 5 }],
    [17, { count: 4, level: 5 }],
    [20, { count: 4, level: 5 }],
  ])('warlock %i', (level, expected) => {
    expect(pactSlots(level)).toEqual(expected);
  });

  it('stays at the level 20 row above 20', () => {
    expect(pactSlots(21)).toEqual({ count: 4, level: 5 });
  });
});

describe('classMaxSpellLevel', () => {
  it('follows the class on its own: full, half and pact casters', () => {
    expect(classMaxSpellLevel({ factor: 'full', startsAt: 1 }, 3)).toBe(2);
    expect(classMaxSpellLevel({ factor: 'half', startsAt: 2 }, 5)).toBe(2);
    expect(classMaxSpellLevel({ factor: 'third', startsAt: 3 }, 3)).toBe(1);
    expect(classMaxSpellLevel({ factor: 'pact', startsAt: 1 }, 5)).toBe(3);
  });
});
